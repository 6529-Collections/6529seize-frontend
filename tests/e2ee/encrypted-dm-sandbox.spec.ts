import {
  expectNativeNavigation,
  sampleNativeNavigation,
} from "../support/nativePhoneNavigation";
import {
  dropEncryptedAttachment,
  checkEncryptedImageActions,
} from "../support/e2ee/attachmentMedia";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import { ApiNotificationCause } from "../../generated/models/ApiNotificationCause";
import type { ApiNotificationsResponseV2 } from "../../generated/models/ApiNotificationsResponseV2";
import { ApiProfileClassification } from "../../generated/models/ApiProfileClassification";
import { expect, test } from "../testHelpers";
import { expectUrlState } from "../support/urlState";
import {
  closeE2eeUsers,
  e2eeSandboxControls,
  E2EE_SYNC_TIMEOUT_MS,
  E2EE_UI_TIMEOUT_MS,
  type E2eeUserSession,
  openE2eeUser,
  resetE2eeSandbox,
} from "../support/e2ee/e2eeSandboxSession";
import {
  closeChatInfo,
  completeEnrollment,
  composer,
  conversationListRow,
  enroll,
  enrollButton,
  enrollmentHeading,
  INBOX_ROUTE,
  expectEnrollmentCard,
  expectMessage,
  gotoPath,
  messageRow,
  openChatInfo,
  openComposerActions,
  openConversationFromList,
  openMessageActions,
  sendMessage,
  startChat,
} from "../support/e2ee/e2eeUi";
import {
  e2eeExactMessages,
  NO_BACKUP_WARNING_APP,
} from "../support/e2ee/e2eeCopy";

import {
  installSurfaceSimulation,
  isMobileWebProject,
} from "../support/surfaceSimulation";
import {
  gifFixtureBytes,
  GIPHY_FIXTURE_URL,
  installGiphyFixture,
  openGifPicker,
} from "../support/e2ee/giphyFixture";
import { checkEncryptedPoll } from "../support/e2ee/polls";
import {
  dragPinnedChat,
  encryptedInbox,
  expectPinBeforeTimestamp,
  expectPinBelowTimestamp,
  pinEncryptedChat,
} from "../support/e2ee/pinLayout";

/** A valid 1x1 RGBA PNG (raster images are the only inline type). */
const PIXEL_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const PROFILE_WAVE_ID = "00000000-0000-4000-8000-000000000529";

/** Decorate existing sandbox identities without changing encrypted traffic. */
async function decorateProfiles(context: BrowserContext) {
  await context.route(/\/api\/identities\/[^/]+$/u, async (route) => {
    const response = await route.fetch();
    const profile = await response.json();
    await route.fulfill({
      response,
      json: {
        ...profile,
        level: profile.handle === "bob" ? 82 : 51,
        profile_wave_id: profile.handle === "bob" ? PROFILE_WAVE_ID : null,
      },
    });
  });
}

async function dragEncryptedMessage(
  page: Page,
  target: Locator,
  distance: number
) {
  await target.scrollIntoViewIfNeeded();
  await target.click({ trial: true });
  const box = await target.boundingBox();
  if (!box) throw new Error("Encrypted gesture target must be visible");
  const x = Math.max(
    50,
    Math.min(300, box.x + box.width * (distance > 0 ? 0.35 : 0.65))
  );
  const y = box.y + box.height / 2;
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  for (let step = 1; step <= 8; step++) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + (distance * step) / 8, y }],
    });
  }
  return async () => {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await client.detach();
  };
}

async function tapEncryptedBackAndExpectSlide(page: Page) {
  const back = page.getByRole("link", { name: "Back to messages" });
  await expect(back).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: /^(Back|Go back)$/u })
  ).toHaveCount(0);
  const retainedInbox = page
    .getByRole("main", { includeHidden: true })
    .locator('xpath=ancestor::*[@data-phone-navigation-screen="messages"]');
  if (await retainedInbox.count()) {
    const underlay = await retainedInbox.elementHandle();
    if (!underlay) throw new Error("Missing retained encrypted inbox");
    const frames = sampleNativeNavigation(page, INBOX_ROUTE, false);
    await back.tap();
    expectNativeNavigation(await frames);
    await expect(page).toHaveURL(new RegExp(`${INBOX_ROUTE}$`, "u"));
    expect(await underlay.evaluate((element) => element.isConnected)).toBe(
      true
    );
    await underlay.dispose();
    return;
  }
  await page.evaluate(() => {
    const root = document.documentElement;
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(update);
      const entering =
        root.dataset["waveNavigationTransition"] === "conversation-entry";
      if (
        root.dataset["waveNavigationTransition"] === "chevron-back" ||
        entering
      ) {
        const marker = entering
          ? "testEncryptedEntrySlide"
          : "testEncryptedBackSlide";
        void transition.ready.then(
          () => {
            root.dataset[marker] = "ready";
          },
          () => {
            root.dataset[marker] = "skipped";
          }
        );
      }
      return transition;
    };
  });
  await back.tap();
  await expect(page).toHaveURL(new RegExp(`${INBOX_ROUTE}$`, "u"));
  await expect(page.locator("html")).toHaveAttribute(
    "data-test-encrypted-back-slide",
    "ready"
  );
}

async function expectPhoneChatHeader(page: Page, title: string) {
  const topBar = page
    .getByRole("heading", { level: 1, name: title, exact: true })
    .locator("xpath=ancestor::header");
  await expect(topBar).toBeVisible();
  await expect(
    topBar.getByRole("button", { name: "Search this chat" })
  ).toBeVisible();
  await expect(
    page.getByText("Messages", { exact: true }).filter({ visible: true })
  ).toHaveCount(0);
  return topBar;
}

function expectEnrollmentOnly(alice: E2eeUserSession, bob: E2eeUserSession) {
  expect(alice.signatureCount()).toBe(1);
  expect(bob.signatureCount()).toBe(1);
}

async function checkMessageAction(page: Page, text: string) {
  const button = messageRow(page, text).getByRole("button", {
    name: "Message actions",
    exact: true,
  });
  await button.scrollIntoViewIfNeeded();
  const edges = await button.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const bounds = element.closest("[data-e2ee-row]")?.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    return {
      inside:
        !!bounds &&
        box.top >= bounds.top &&
        box.bottom <= bounds.bottom &&
        box.left >= bounds.left &&
        box.right <= bounds.right,
      left: element.contains(document.elementFromPoint(box.left + 2, middle)),
      right: element.contains(document.elementFromPoint(box.right - 2, middle)),
      bottom: element.contains(
        document.elementFromPoint(box.left + box.width / 2, box.bottom - 2)
      ),
    };
  });
  expect(edges).toEqual({
    inside: true,
    left: true,
    right: true,
    bottom: true,
  });

  await button.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS("opacity", "1");
}

async function checkWrappedLink(page: Page, url: string) {
  const link = messageRow(page, url).getByRole("link", {
    name: url,
    exact: true,
  });
  await link.scrollIntoViewIfNeeded();
  const hits = await link.evaluate((element) => {
    // Standalone Markdown links are inline blocks. Measure each line of text.
    const range = document.createRange();
    range.selectNodeContents(element);
    return Array.from(range.getClientRects(), (line) => {
      const middle = line.top + line.height / 2;
      const inset = Math.min(2, line.width / 2);
      return (
        element.contains(
          document.elementFromPoint(line.left + inset, middle)
        ) &&
        element.contains(document.elementFromPoint(line.right - inset, middle))
      );
    });
  });
  expect(hits.length).toBeGreaterThan(1);
  expect(hits).not.toContain(false);
}

/**
 * Encrypted 1:1 chat in two real browsers (D109 stories 1, 4, 8, 9, 10, 11).
 * Engine rules are covered in Jest (__tests__/lib/e2ee); this proves the
 * browser path: WASM + IndexedDB + the real UI against the delivery service.
 */
test.describe("Encrypted DMs @medium @local-only @e2ee", () => {
  test.describe.configure({ timeout: 300_000 });
  test.skip(
    process.env["PLAYWRIGHT_E2EE_SANDBOX"] !== "1" ||
      process.env["PLAYWRIGHT_ENV"] !== "local",
    "Encrypted messages sandbox requires the local E2EE mock API runner."
  );

  let sessions: E2eeUserSession[] = [];

  test.afterEach(async () => {
    const open = sessions;
    sessions = [];
    await closeE2eeUsers(open);
  });

  test("pinned chat rows reorder by drag and keep their order after reload", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    const carol = await openE2eeUser(browser, testInfo, baseURL, users.carol);
    sessions = [alice, bob, carol];
    await Promise.all(sessions.map((session) => enroll(session)));
    const { page } = alice;
    const mobile = isMobileWebProject(testInfo.project.name);
    const groupTitle = "Pinned group";
    await startChat(alice, ["bob"], { kind: "dm" });
    await startChat(alice, ["bob", "carol"], {
      kind: "group",
      name: groupTitle,
    });
    await startChat(alice, ["carol"], { kind: "dm" });
    await page.bringToFront();
    await gotoPath(page, INBOX_ROUTE);
    const inbox = encryptedInbox(page);
    const links = inbox.getByRole("link");
    const bobLink = conversationListRow(page, "bob");
    const groupLink = conversationListRow(page, groupTitle);
    const carolLink = conversationListRow(page, "carol");
    const original = [/bob/u, /Pinned group/u, /carol/u];
    const reordered = [/Pinned group/u, /bob/u, /carol/u];
    await pinEncryptedChat(inbox, "bob");
    await pinEncryptedChat(inbox, groupTitle);
    await expect(links).toHaveText(original);
    await expect(carolLink).not.toHaveAttribute("aria-keyshortcuts", "Space");
    await expect(groupLink).toHaveAttribute("aria-keyshortcuts", "Space");
    if (!mobile) {
      await expect(
        inbox.getByRole("button", { name: `Pin ${groupTitle} to top` })
      ).toBeFocused();
    }
    const source = mobile ? groupLink : bobLink;
    const restingWidth = await source.evaluate(
      (link) => link.getBoundingClientRect().width
    );
    const expectLift = () =>
      expect
        .poll(() =>
          source.evaluate((link) => link.getBoundingClientRect().width)
        )
        .toBeCloseTo(restingWidth * 1.02, 0);

    if (mobile) {
      await dragPinnedChat(page, groupLink, bobLink, true, expectLift);
    } else {
      const moveGroupUp = async () => {
        await groupLink.focus();
        await page.keyboard.press("Space");
        await expect(
          page.getByText("Position 2.", { exact: true })
        ).toHaveCount(1);
        // The keyboard sensor attaches its listener after pickup.
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve())
              )
            )
        );
        await page.keyboard.press("ArrowUp");
        await expect(
          page.getByText("Position 1.", { exact: true })
        ).toHaveCount(1);
      };
      await moveGroupUp();
      await page.keyboard.press("Escape");
      await expect(
        page.getByText("Reordering canceled.", { exact: true })
      ).toHaveCount(1);
      await expect(groupLink).toBeFocused();
      await expect(links).toHaveText(original);
      await moveGroupUp();
      await page.keyboard.press("Space");
      await expect(links).toHaveText(reordered);
      await dragPinnedChat(page, bobLink, groupLink, false, expectLift);
    }
    const expected = mobile ? reordered : original;
    await expect(links).toHaveText(expected);
    await expect
      .poll(() => source.evaluate((link) => link.getBoundingClientRect().width))
      .toBeCloseTo(restingWidth, 0);
    await expect(page).toHaveURL(new RegExp(`${INBOX_ROUTE}$`, "u"));
    await page.reload();
    await expect(links).toHaveText(expected, {
      timeout: E2EE_UI_TIMEOUT_MS,
    });
    await inbox.screenshot({
      path: testInfo.outputPath("pinned-encrypted-chats.png"),
    });

    if (mobile) return;
    const pane = page.getByRole("region", { name: "Messages", exact: true });
    const list = await inbox.elementHandle();
    if (!list) throw new Error("Missing Messages inbox");
    const plus = pane.getByRole("button", { name: "New message" });
    const panel = page
      .getByRole("region", { name: "Messages", exact: true })
      .locator("..");
    const detail = page.getByRole("region", {
      name: /^(Encrypted messages|New message)$/u,
    });
    const expectFullInbox = async () => {
      const fullWidth = await panel.evaluate(
        (node) => node.parentElement?.clientWidth ?? 0
      );
      expect(fullWidth).toBeGreaterThan(320);
      await expect(pane).toHaveCSS("width", `${fullWidth}px`);
      await expect(panel).toHaveCSS("transition-duration", "0s");
      await expect(detail).toBeHidden();
      await expect(
        page.getByText("Select a Conversation", { exact: true })
      ).toHaveCount(0);
    };
    const expectSplitInbox = async () => {
      await expect(pane).toHaveCSS("width", "320px");
      await expect(panel).toHaveCSS("transition-duration", "0s");
      await expect(detail).toBeVisible();
      await expect(detail).toHaveCSS("transition-property", "opacity");
      await expect(detail).toHaveCSS("transition-duration", "0.16s");
    };
    await expectFullInbox();
    const nestedInbox = await page.evaluateHandle(() => {
      const selector =
        '[data-messages-detail] [data-messages-skeleton="inbox"], [data-messages-detail] [data-testid="stream-route-loading-shell"]';
      let duplicate = false;
      const observer = new MutationObserver(() => {
        if (document.querySelector(selector)) duplicate = true;
      });
      observer.observe(document.body, { childList: true, subtree: true });
      return () => {
        observer.disconnect();
        return duplicate;
      };
    });
    await bobLink.click();
    await expect(bobLink).toHaveAttribute("aria-current", "page");
    await expect(bobLink).toHaveAccessibleDescription(/Back to messages/);
    const selectedRow = inbox.getByRole("link", { name: /bob/u }).locator("..");
    await expect(selectedRow).toHaveCSS("outline-style", "solid");
    await expectSplitInbox();
    await expect(composer(page)).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    await expect(
      page.getByRole("link", { name: "Back to messages" })
    ).toHaveCount(0);
    await groupLink.click();
    await expect(groupLink).toHaveAttribute("aria-current", "page");
    await expect(inbox).toHaveCount(1);
    await expect(groupLink).toBeInViewport();
    await expectSplitInbox();
    expect(await nestedInbox.evaluate((finish) => finish())).toBe(false);
    await nestedInbox.dispose();
    await page.goBack();
    await expect(page).toHaveURL(/\/messages$/u);
    await expectFullInbox();
    await groupLink.click();
    await expect(groupLink).toHaveAttribute("aria-current", "page");
    await groupLink.click();
    await expect(page).toHaveURL(/\/messages$/u);
    // Closing returns to the inbox entry, leaving the chat reachable by Forward.
    await page.goForward();
    await expect(groupLink).toHaveAttribute("aria-current", "page");
    await page.goBack();
    await expect(page).toHaveURL(/\/messages$/u);
    await bobLink.click();
    await expect(bobLink).toHaveAttribute("aria-current", "page");
    await bobLink.press("Escape");
    await expect(page).toHaveURL(/\/messages$/u);
    await expectFullInbox();
    await plus.click();
    await expect(
      detail.getByRole("heading", { name: "New message" })
    ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    await expectSplitInbox();
    await detail.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page).toHaveURL(/\/messages$/u);
    await expectFullInbox();
    expect(await list.evaluate((element) => element.isConnected)).toBe(true);
    await list.dispose();

    // Resizing desktop web does not install the touch-screen header.
    await page.setViewportSize({ width: 700, height: 900 });
    await expectFullInbox();
    await expect(
      pane.getByRole("button", { name: "New message" })
    ).toBeVisible();
  });

  test("both participants can create and vote in encrypted DM polls", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions = [alice, bob];
    await enroll(alice);
    await enroll(bob);
    await startChat(alice, ["bob"], { kind: "dm" });
    await openConversationFromList(bob.page, "alice");

    const singlePoll = "Which drink do you prefer?";
    const multiPoll = "Which drinks work for you?";
    await checkEncryptedPoll(alice.page, bob.page, "bob", singlePoll, false);
    await checkEncryptedPoll(bob.page, alice.page, "alice", multiPoll, true);
    const scan = await e2eeSandboxControls.plaintextScan(baseURL, [
      singlePoll,
      multiPoll,
    ]);
    expect(scan.scannedBytes).toBeGreaterThan(0);
    expect(scan.found).toEqual([]);
  });

  test("a public GIF selection is sent privately as an encrypted attachment", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions = [alice, bob];
    await installGiphyFixture(alice.page);
    const recipientGiphyRequests: string[] = [];
    bob.page.on("request", (request) => {
      if (new URL(request.url()).hostname.endsWith(".giphy.com"))
        recipientGiphyRequests.push(request.url());
    });
    await enroll(alice);
    await enroll(bob);
    await startChat(alice, ["bob"]);
    const selected = await openGifPicker(alice.page);
    await alice.page.screenshot({
      path: testInfo.outputPath("gif-picker.png"),
    });
    await selected.click();
    await expect(
      alice.page.getByRole("list", { name: "Attachments" })
    ).toContainText("giphy.gif");
    const caption = "A GIF sent through the encrypted attachment pipeline";
    await sendMessage(alice.page, caption);
    await openConversationFromList(bob.page, "alice");
    await expectMessage(bob.page, caption);
    const received = messageRow(bob.page, caption).getByRole("img", {
      name: "Image: giphy.gif",
      exact: true,
    });
    await expect(received).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    await expect(received).toHaveAttribute("src", /^blob:/u);
    await bob.page.screenshot({
      path: testInfo.outputPath("encrypted-gif.png"),
    });
    expect(recipientGiphyRequests).toEqual([]);
    const scan = await e2eeSandboxControls.plaintextScan(baseURL, [
      caption,
      GIPHY_FIXTURE_URL,
      gifFixtureBytes().toString("base64"),
    ]);
    expect(scan.scannedBytes).toBeGreaterThan(0);
    expect(scan.found).toEqual([]);
  });

  test("a saved encryption device recovers a rejected session and enables both permissions", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    sessions.push(alice);
    await expectEnrollmentCard(alice.page);
    // Start with encryption-only setup, retaining a pending typed-data key
    // like a browser that saved it before its sign-in became invalid.
    await alice.page.route(
      "**/api/auth/session-nonce?*",
      (route) => route.fulfill({ status: 503, json: { error: "Unavailable" } }),
      { times: 1 }
    );
    await enrollButton(alice.page).click();
    await alice.page
      .getByRole("button", { name: "Turn on encrypted DMs", exact: true })
      .click();
    await e2eeSandboxControls.addFault(baseURL, {
      method: "POST",
      path: "^e2ee/devices$",
      status: 401,
    });
    const before = alice.signatureCount();
    await enrollButton(alice.page).click();
    await expect(
      alice.page.getByRole("heading", { name: "Sign in again to continue" })
    ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    expect(alice.signatureCount()).toBe(before + 1);
    await e2eeSandboxControls.clearFaults(baseURL);
    await alice.page
      .getByRole("button", { name: "Sign in again", exact: true })
      .click();
    await alice.page
      .getByRole("button", { name: "Sign to enable both", exact: true })
      .click();
    await expect(
      alice.page.getByRole("heading", {
        name: "No encrypted chats yet",
        exact: true,
      })
    ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    // One approval for encryption, one for posts. Resuming the encryption
    // key after the posts signature does not request a third signature.
    expect(alice.signatureCount()).toBe(before + 2);
    await alice.page.screenshot({
      path: testInfo.outputPath("encrypted-setup-recovered.png"),
    });
  });

  test("iPhone enrollment shows progress and the inbox waits for a successful first sync", async ({
    baseURL,
    browser,
  }, testInfo) => {
    test.skip(
      // NOSONAR -- This shared spec runs the iPhone setup regression in its mobile project.
      testInfo.project.name !== "web-mobile-chromium",
      "The test uses a simulated iPhone bridge and the mobile viewport."
    );
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    sessions.push(alice);
    const { page, context } = alice;
    await installSurfaceSimulation(context, "capacitor-ios-sim", baseURL);
    await page.setViewportSize({ width: 412, height: 840 });
    await context.route("https://rpc.walletconnect.org/**", (route) =>
      route.fulfill({ status: 400, json: { error: "Fixture RPC unavailable" } })
    );
    await gotoPath(page, "/messages");
    const setup = page.getByRole("region", {
      name: e2eeExactMessages(
        "e2ee.deviceStatus.enableBoth",
        "e2ee.deviceStatus.enableEncryption"
      ),
    });
    await expect(
      setup.getByText(NO_BACKUP_WARNING_APP, { exact: true })
    ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    const title = enrollmentHeading(page);
    await expect(title).toHaveCSS("font-size", "22px");
    await expect(title).toHaveCSS("line-height", "28px");

    await page.setViewportSize({ width: 320, height: 560 });
    const body = setup.getByRole("heading", { level: 2 }).locator("..");
    const sign = enrollButton(page);
    await expect(sign).toBeEnabled({ timeout: E2EE_UI_TIMEOUT_MS });
    await expect
      .poll(() =>
        body.evaluate((node) => node.scrollHeight > node.clientHeight)
      )
      .toBe(true);
    const dock = page.getByRole("navigation", { name: "Primary navigation" });
    await expect(dock).toBeVisible();
    await expect
      .poll(async () => {
        const [action, navigation] = await Promise.all([
          sign.boundingBox(),
          dock.boundingBox(),
        ]);
        return action && navigation && action.y + action.height <= navigation.y;
      })
      .toBe(true);
    const beforeScroll = await sign.boundingBox();
    expect(beforeScroll?.x).toBe(16);
    expect(beforeScroll?.width).toBe(288);
    await body.evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    await expect
      .poll(() => body.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0);
    await expect
      .poll(async () => (await sign.boundingBox())?.y)
      .toBe(beforeScroll?.y);
    await page.setViewportSize({ width: 412, height: 840 });

    const keyPackages = Promise.withResolvers<void>();
    const firstInbox = Promise.withResolvers<void>();
    await page.route("**/api/e2ee/devices/*/key-packages", async (route) => {
      await keyPackages.promise;
      await route.continue();
    });
    await page.route(
      "**/api/e2ee/devices/*/welcomes",
      async (route) => {
        await firstInbox.promise;
        await route.fulfill({ status: 503, json: { error: "Unavailable" } });
      },
      { times: 1 }
    );
    const empty = page.getByRole("heading", {
      name: "No encrypted chats yet",
      exact: true,
    });
    const before = alice.signatureCount();
    try {
      await enrollButton(page).click();
      await expect(
        page.getByText("Finishing encrypted message setup…", { exact: true })
      ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
      expect(alice.signatureCount()).toBe(before + 1);
      keyPackages.resolve();

      await expect(
        page
          .getByRole("region", { name: "Messages", exact: true })
          .locator('[data-messages-scroll] [data-messages-skeleton="rows"]')
      ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
      await expect(
        page.getByRole("status").filter({ hasText: "Loading encrypted chats…" })
      ).toHaveClass(/tw-sr-only/);
      await expect(empty).toHaveCount(0);
      await page.screenshot({
        path: testInfo.outputPath("encrypted-inbox-loading.png"),
      });

      firstInbox.resolve();
      await expect(
        page.getByRole("heading", { name: "Couldn’t load encrypted chats." })
      ).toBeVisible();
      await expect(
        page
          .getByRole("status")
          .filter({ hasText: "Couldn’t load encrypted chats." })
      ).toHaveCount(1);
      await expect(empty).toHaveCount(0);
      await page
        .getByRole("button", { name: "Try again", exact: true })
        .click();
      await expect(empty).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
      await expect(
        page
          .getByRole("region", { name: "Messages", exact: true })
          .getByRole("link", { name: "New message", exact: true })
      ).toHaveAttribute("href", "/messages/new");
    } finally {
      keyPackages.resolve();
      firstInbox.resolve();
    }
  });

  test("iPhone shows a late encrypted invitation without reporting an empty inbox", async ({
    baseURL,
    browser,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "The test uses a simulated iPhone bridge and the mobile viewport."
    );
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions.push(alice, bob);
    await enroll(alice);
    await enroll(bob);
    const dm = await startChat(alice, ["bob"], { kind: "dm" });
    const allowInvitation = Promise.withResolvers<void>();

    try {
      for (const { context } of [alice, bob]) {
        await context.route(
          `**/api/e2ee/groups/${dm}/entries`,
          async (route) => {
            await allowInvitation.promise;
            await route.fallback();
          }
        );
      }
      const phone = await openE2eeUser(
        browser,
        testInfo,
        baseURL,
        users.alice,
        "Alice's iPhone"
      );
      sessions.push(phone);
      await installSurfaceSimulation(
        phone.context,
        "capacitor-ios-sim",
        baseURL
      );
      await phone.page.setViewportSize({ width: 412, height: 840 });
      await phone.context.route("https://rpc.walletconnect.org/**", (route) =>
        route.fulfill({
          status: 400,
          json: { error: "Fixture RPC unavailable" },
        })
      );
      await expectEnrollmentCard(phone.page, { app: true });
      const watchForEmptyInbox = await phone.page.evaluateHandle(() => {
        const emptyHeading = "No encrypted chats yet";
        const isEmptyHeading = (heading: Element | null) =>
          heading?.textContent?.trim() === emptyHeading;
        const matches = (node: Node) => {
          const element = node instanceof Element ? node : node.parentElement;
          return (
            element !== null &&
            (isEmptyHeading(element.closest("h1, h2")) ||
              Array.from(element.querySelectorAll("h1, h2")).some(
                isEmptyHeading
              ))
          );
        };
        let appeared = matches(document.body);
        const record = (entries: MutationRecord[]) => {
          appeared ||= entries.some(
            ({ addedNodes, target }) =>
              matches(target) || Array.from(addedNodes).some(matches)
          );
        };
        const observer = new MutationObserver(record);
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
        });
        return () => {
          record(observer.takeRecords());
          observer.disconnect();
          return appeared;
        };
      });
      await completeEnrollment(phone);
      const waiting = phone.page.getByRole("status").filter({
        hasText: "Waiting for encrypted chats to sync to this device…",
      });
      const empty = phone.page.getByRole("heading", {
        name: "No encrypted chats yet",
        exact: true,
      });
      const awaitingInvitation = phone.page.getByRole("heading", {
        name: "No encrypted chats available on this device yet",
        exact: true,
      });
      await expect(awaitingInvitation).toBeVisible({
        timeout: E2EE_UI_TIMEOUT_MS,
      });
      expect(await watchForEmptyInbox.evaluate((finish) => finish())).toBe(
        false
      );
      await watchForEmptyInbox.dispose();
      await expect(waiting).toHaveCount(0);
      await expect(empty).toHaveCount(0);
      const retry = phone.page.getByRole("button", {
        name: "Try again",
        exact: true,
      });
      await expect(retry).toHaveCount(0);
      await expect(
        phone.page.getByRole("link", { name: "Check device setup" })
      ).toHaveAttribute(
        "href",
        "/preferences?tab=security&from=encrypted-messages"
      );
      const checked = phone.page.waitForResponse(
        (response) =>
          response.ok() &&
          new URL(response.url()).pathname.endsWith("/inbox-status")
      );
      await Promise.all([
        checked,
        phone.page.getByRole("button", { name: "Check again" }).click(),
      ]);
      await expect(awaitingInvitation).toBeVisible();
      await phone.page.screenshot({
        path: testInfo.outputPath("encrypted-inbox-awaiting-invitation.png"),
      });

      allowInvitation.resolve();
      // The sandbox has no WebSocket device-added event. Reload the
      // original device's roster and send to require its pending own add.
      await alice.page.reload();
      await sendMessage(alice.page, "A message after the invitation");
      await expect(conversationListRow(phone.page, "bob")).toBeVisible({
        timeout: E2EE_SYNC_TIMEOUT_MS,
      });
      const datedMessage = phone.page
        .getByRole("list", { name: "Encrypted chats" })
        .getByRole("listitem")
        .filter({ hasText: "A message after the invitation" });
      await expect(datedMessage.getByRole("time")).toBeVisible({
        timeout: E2EE_SYNC_TIMEOUT_MS,
      });
      await expect(waiting).toBeHidden();
      await expect(awaitingInvitation).toHaveCount(0);
      await expect(retry).toHaveCount(0);
      await phone.page.screenshot({
        path: testInfo.outputPath("encrypted-inbox-available-chats.png"),
      });

      await expect(empty).toHaveCount(0);
    } finally {
      allowInvitation.resolve();
    }
  });

  test("native encrypted chat gesture replies on release and swipes back to its list", async ({
    baseURL,
    browser,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Trusted touch input uses mobile Chromium with a simulated native bridge."
    );
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions.push(alice, bob);
    await installSurfaceSimulation(alice.context, "capacitor-ios-sim", baseURL);
    await alice.page.setViewportSize({ width: 412, height: 840 });
    for (const session of sessions) {
      await session.context.route("https://rpc.walletconnect.org/**", (route) =>
        route.fulfill({
          status: 400,
          json: { error: "Fixture RPC unavailable" },
        })
      );
    }
    await enroll(alice, { app: true });
    await enroll(bob);
    await startChat(alice, ["bob"]);
    const topBar = await expectPhoneChatHeader(alice.page, "bob");
    await topBar.getByRole("button", { name: "bob", exact: true }).tap();
    const sheet = alice.page
      .getByRole("dialog", { name: "Chat info" })
      .locator("[data-e2ee-phone-sheet]");
    await expect(
      sheet.getByRole("heading", { name: "Chat info" })
    ).toBeVisible();
    await expect
      .poll(() =>
        sheet.evaluate((panel) => {
          const { top, bottom, width } = panel.getBoundingClientRect();
          const body = panel.querySelector("[data-keyboard-scroll-container]");
          return {
            belowToolbar: top >= 7 && top < window.innerHeight * 0.12,
            fullWidth: Math.abs(width - window.innerWidth) < 1,
            reachesBottom: Math.abs(bottom - window.innerHeight) < 1,
            scrollsInternally:
              body !== null && getComputedStyle(body).overflowY === "auto",
          };
        })
      )
      .toEqual({
        belowToolbar: true,
        fullWidth: true,
        reachesBottom: true,
        scrollsInternally: true,
      });
    await closeChatInfo(alice.page);
    const outgoing = "An encrypted greeting before the gesture";
    const incoming = "An encrypted message for a touch reply";
    await sendMessage(alice.page, outgoing);
    await openConversationFromList(bob.page, "alice");
    await expectMessage(bob.page, outgoing);
    await sendMessage(bob.page, incoming);
    await expectMessage(alice.page, incoming);

    const received = messageRow(alice.page, incoming);
    const body = received.getByText(incoming, { exact: true });
    const timestamp = alice.page
      .getByRole("listitem")
      .filter({ hasText: incoming })
      .locator("time")
      .first();
    await expect(timestamp).toBeVisible();
    const timestampValue = await timestamp.getAttribute("datetime");
    if (!timestampValue)
      throw new Error("Encrypted timestamp must name its instant");
    const avatar = received.getByRole("link", { name: "View bob's profile" });
    const [before, avatarBefore] = await Promise.all([
      body.boundingBox(),
      avatar.boundingBox(),
    ]);
    if (!before || !avatarBefore)
      throw new Error("Decrypted message and avatar must be visible");
    const releaseReply = await dragEncryptedMessage(alice.page, body, -120);
    await expect(
      alice.page
        .getByRole("listitem")
        .filter({ hasText: incoming })
        .locator("[data-reply-ready=true]")
    ).toBeVisible();
    await expect
      .poll(async () => (await body.boundingBox())?.x ?? before.x)
      .toBeLessThan(before.x - 80);
    await expect
      .poll(async () => {
        const [bodyAfter, avatarAfter] = await Promise.all([
          body.boundingBox(),
          avatar.boundingBox(),
        ]);
        if (!bodyAfter || !avatarAfter) return Number.POSITIVE_INFINITY;
        return Math.abs(
          bodyAfter.x - before.x - (avatarAfter.x - avatarBefore.x)
        );
      })
      .toBeLessThanOrEqual(1);
    const cancelReply = alice.page.getByRole("button", {
      name: "Cancel reply",
      exact: true,
    });
    await expect(cancelReply).toHaveCount(0);
    await alice.page.screenshot({
      path: testInfo.outputPath("encrypted-reply-tracking.png"),
    });
    await releaseReply();
    await expect(cancelReply).toBeVisible();
    await expect(
      alice.page.getByText("Replying to bob", { exact: true })
    ).toBeVisible();
    await expect(composer(alice.page)).toBeFocused();
    await expect(timestamp).toHaveAttribute("datetime", timestampValue);
    await cancelReply.click();
    await expect(
      (await openMessageActions(alice.page, received)).getByRole("menuitem", {
        name: "Reply",
        exact: true,
      })
    ).toBeVisible();
    await alice.page.keyboard.press("Escape");

    const releaseBack = await dragEncryptedMessage(alice.page, body, 240);
    await releaseBack();
    await expect(alice.page).toHaveURL(new RegExp(`${INBOX_ROUTE}$`, "u"));
    const bobRow = conversationListRow(alice.page, "bob");
    await expect(bobRow).toBeVisible();
    await bobRow.click();
    await expectMessage(alice.page, incoming);
    await tapEncryptedBackAndExpectSlide(alice.page);
    await expect(bobRow).toBeVisible();
    await tapEncryptedBackAndExpectSlide(bob.page);
    await expect(conversationListRow(bob.page, "alice")).toBeVisible();
    const entryFrames = sampleNativeNavigation(alice.page, INBOX_ROUTE, true);
    await bobRow.tap();
    expectNativeNavigation(await entryFrames, { encryptedEntry: true });
    await expectMessage(alice.page, incoming);
    await conversationListRow(bob.page, "alice").tap();
    await expect(bob.page.locator("html")).toHaveAttribute(
      "data-test-encrypted-entry-slide",
      "ready"
    );
    await expectMessage(bob.page, incoming);
    await gotoPath(alice.page, "/messages");
    const device = await alice.context.newCDPSession(alice.page);
    await device.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { bottom: 34, bottomMax: 34 },
    });
    const nativeRow = alice.page
      .getByRole("list", { name: "Encrypted chats" })
      .getByRole("listitem")
      .filter({
        has: alice.page.getByRole("button", {
          name: "Pin bob to top",
          exact: true,
        }),
      });
    await expect(nativeRow).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
    expect((await nativeRow.boundingBox())?.height).toBe(68);
    const timeBox = await expectPinBeforeTimestamp(nativeRow);
    await nativeRow.screenshot({
      path: testInfo.outputPath("encrypted-row-pin-and-time.png"),
    });
    const inboxEntryFrames = sampleNativeNavigation(
      alice.page,
      "/messages",
      true
    );
    await alice.page.touchscreen.tap(
      timeBox.x + timeBox.width / 2,
      timeBox.y + timeBox.height / 2
    );
    await expectMessage(alice.page, incoming);
    const frames = await inboxEntryFrames;
    expectNativeNavigation(frames, { encryptedEntry: true });
    expect(frames.every((frame) => frame.inboxStable)).toBe(true);
    expect(
      await alice.page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth
      )
    ).toBe(true);

    const inboxExitFrames = sampleNativeNavigation(
      alice.page,
      "/messages",
      false
    );
    const releaseInboxBack = await dragEncryptedMessage(alice.page, body, 240);
    await releaseInboxBack();
    expectNativeNavigation(await inboxExitFrames);
    await expect(alice.page).toHaveURL(/\/messages$/u);
    await expect(nativeRow).toBeVisible();
    await device.detach();

    // Let several rows above the viewport shrink from their estimated heights.
    await nativeRow.tap();
    await expectMessage(alice.page, incoming);
    const history = Array.from(
      { length: 22 },
      (_, i) => `A message long enough to wrap on this phone. Line ${i + 1}.`
    );
    for (const text of history) await sendMessage(alice.page, text);
    await tapEncryptedBackAndExpectSlide(alice.page);
    await nativeRow.tap();
    const latest = messageRow(alice.page, history.at(-1)!);
    await expect(latest).toBeInViewport({ ratio: 0.9 });
    const gaps = await latest.evaluate(async (row) => {
      const element = row.closest("[data-e2ee-scroll]");
      if (!element) throw new Error("Missing message scroll container");
      const distances: number[] = [];
      for (let frame = 0; frame < 20; frame++) {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
        );
        distances.push(
          element.scrollHeight - element.clientHeight - element.scrollTop
        );
      }
      return distances;
    });
    expect(Math.max(...gaps)).toBeLessThanOrEqual(1);
    await expect(latest).toBeInViewport({ ratio: 0.9 });

    const scan = await e2eeSandboxControls.plaintextScan(baseURL, [
      outgoing,
      incoming,
      ...history,
    ]);
    expect(scan.found).toEqual([]);
  });

  for (const surface of ["touch web", "Android app"] as const) {
    test(`phone-sized group chat and Devices & security on ${surface}`, async ({
      baseURL,
      browser,
    }, testInfo) => {
      test.skip(
        !isMobileWebProject(testInfo.project.name),
        "Phone layout needs touch input."
      );
      const users = await resetE2eeSandbox(baseURL);
      const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
      const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
      sessions.push(alice, bob);
      const { page } = alice;
      if (surface === "Android app") {
        await installSurfaceSimulation(
          alice.context,
          "capacitor-android-sim",
          baseURL
        );
      }
      await page.setViewportSize({ width: 390, height: 840 });
      await enroll(alice, { app: surface === "Android app" });
      await enroll(bob);
      const title = "An unusually long encrypted group conversation name";
      // Two-person groups get their name in Chat info after creation.
      await startChat(alice, ["bob"], { kind: "group" });
      const info = await openChatInfo(page);
      await info.getByLabel("Group name", { exact: true }).fill(title);
      await info.getByRole("button", { name: "Save name" }).click();
      await closeChatInfo(page);
      await expectPhoneChatHeader(page, title);
      await gotoPath(page, "/messages");
      await expect(
        page.getByRole("link", { name: "All encrypted chats" })
      ).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Messages", exact: true, level: 1 })
      ).toHaveCount(1);
      const inboxTitle = page.getByText("End-to-end encrypted", {
        exact: true,
      });
      await expect(inboxTitle).toBeVisible();
      const appBanner = page.getByRole("complementary", {
        name: "Open in 6529 Mobile",
      });
      if (surface === "touch web") {
        await expect(appBanner).toBeVisible();
        await expect(
          page
            .getByRole("complementary", { name: "Open in 6529 Mobile" })
            .locator("xpath=../header")
        ).toBeVisible();
      }
      const devices = page.getByRole("link", {
        name: "Devices & security",
        exact: true,
      });
      await devices.tap();
      await expectUrlState(
        page,
        (url) =>
          url.pathname === "/preferences" &&
          url.searchParams.get("tab") === "security" &&
          url.searchParams.get("from") === "encrypted-messages",
        { timeout: E2EE_UI_TIMEOUT_MS }
      );
      const devicesTitle = page.getByRole("heading", {
        level: 1,
        name: "Devices & security",
        exact: true,
      });
      await expect(devicesTitle).toBeVisible();
      if (surface === "touch web") await expect(appBanner).toBeVisible();
      await expect(
        page.getByRole("region", { name: /^Encrypted backup/u })
      ).toBeVisible();
      const deviceActions = page.getByRole("button", {
        name: "More actions for this browser",
        exact: true,
      });
      await deviceActions.tap();
      const items = page.getByRole("menu").getByRole("menuitem");
      await expect(items).toHaveText(["Rename", "Revoke"]);
      for (const item of await items.all()) {
        await expect(item).toBeInViewport({ ratio: 1 });
        await expect(item).toHaveCSS("font-size", "14px");
        await expect(item).toHaveCSS("font-weight", "500");
        expect((await item.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
      await page.keyboard.press("Escape");
      await expect(items).toHaveCount(0);
      const backToInbox = page.getByRole("link", {
        name: "Back to messages",
        exact: true,
      });
      await backToInbox.tap();
      await expect(inboxTitle).toBeVisible();
      const row = conversationListRow(page, title);
      await expect(row).toBeVisible();
      expect((await row.boundingBox())?.height).toBe(68);
      await row.tap();
      const topBar = await expectPhoneChatHeader(page, title);
      await expect(
        topBar.getByText("2 members", { exact: true })
      ).toBeVisible();
      for (const width of [320, 375, 390, 430]) {
        await page.setViewportSize({ width, height: 840 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth
          )
        ).toBe(true);
        await expect(
          topBar.getByRole("button", { name: "Chat info", exact: true })
        ).toBeInViewport();
      }
      await topBar.getByRole("button", { name: title, exact: true }).tap();
      await expect(
        page
          .getByRole("dialog", { name: "Chat info" })
          .getByRole("heading", { name: "Chat info" })
      ).toBeVisible();
      await closeChatInfo(page);
      await backToInbox.tap();
      await expect(inboxTitle).toBeVisible();
      await expect(page).toHaveURL(/\/messages$/u);
    });
  }

  test("encrypted notifications align sender details and keep the account tooltip beside the avatar", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    sessions.push(alice);
    const groupId = `0x${"1".repeat(64)}`;
    await alice.page.route("**/api/v2/notifications?*", async (route) => {
      // One page: older pages (id_less_than) are empty, as the API answers.
      if (new URL(route.request().url()).searchParams.has("id_less_than")) {
        await route.fulfill({ json: { unread_count: 0, notifications: [] } });
        return;
      }
      const notifications: ApiNotificationsResponseV2 = {
        unread_count: 0,
        notifications: [
          {
            id: 1,
            cause: ApiNotificationCause.E2EeMessage,
            created_at: Date.now(),
            read_at: Date.now(),
            related_identity: {
              id: users.bob.profileId,
              chain_id: null,
              handle: "bob",
              primary_address: users.bob.wallet,
              pfp: "/favicon.png",
              level: 82,
              classification: ApiProfileClassification.Pseudonym,
              badges: {
                artist_of_memes: 1,
                artist_of_main_stage_submissions: 0,
              },
            },
            related_drops: [],
            additional_context: { encrypted_group: groupId },
          },
        ],
      };
      await route.fulfill({ json: notifications });
    });
    await gotoPath(alice.page, "/notifications");
    const sender = alice.page.getByRole("link", { name: "bob", exact: true });
    const entry = alice.page.getByRole("article").filter({ has: sender });
    const level = entry.getByRole("img", { name: "Level 82" });
    await expect(sender).toHaveAttribute("href", "/bob", { timeout: 60_000 });
    await expect(level).toBeVisible();
    await expect(
      entry.getByRole("button", { name: "View 1 minted meme" })
    ).toBeVisible();
    await expect(
      entry.getByRole("link", {
        name: /^(Open encrypted chat|Set up Encrypted DMs)$/,
      })
    ).toHaveAttribute("href", `/messages/encrypted/${groupId}`);
    await expect
      .poll(async () => {
        const [senderBox, levelBox] = await Promise.all([
          sender.boundingBox(),
          level.boundingBox(),
        ]);
        if (!senderBox || !levelBox) return null;
        return Math.abs(
          senderBox.y + senderBox.height / 2 - levelBox.y - levelBox.height / 2
        );
      })
      .toBeLessThanOrEqual(1);

    if (!isMobileWebProject(testInfo.project.name)) {
      await alice.page.setViewportSize({ width: 1100, height: 540 });
      const account = alice.page.getByRole("button", {
        name: "Open account and profiles menu",
      });
      await account.hover();
      const tooltip = alice.page
        .getByRole("tooltip")
        .filter({ hasText: "Encrypted DMs:" });
      await expect(tooltip).toBeVisible();
      await expect
        .poll(async () => {
          const [anchor, popup] = await Promise.all([
            account.boundingBox(),
            tooltip.boundingBox(),
          ]);
          return Boolean(
            anchor &&
            popup &&
            popup.x >= anchor.x + anchor.width &&
            popup.y >= 0 &&
            popup.y + popup.height <= 540
          );
        })
        .toBe(true);
    }
  });

  test("iPad app keeps the back arrow when rotating into landscape", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    sessions.push(alice);
    await installSurfaceSimulation(alice.context, "capacitor-ios-sim", baseURL);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions.push(bob);
    // Wallet balance reads are unrelated to navigation and blocked by the sandbox.
    for (const session of sessions) {
      await session.context.route("https://rpc.walletconnect.org/**", (route) =>
        route.fulfill({
          status: 400,
          json: { error: "Fixture RPC unavailable" },
        })
      );
    }
    await alice.page.setViewportSize({ width: 834, height: 1194 });
    await enroll(alice, { app: true });
    await enroll(bob);
    await startChat(alice, ["bob"]);
    const chatUrl = alice.page.url();
    const back = alice.page.getByRole("link", {
      name: "Back to messages",
    });

    for (const viewport of [
      { width: 834, height: 1194 },
      { width: 1194, height: 834 },
      { width: 1366, height: 1024 },
    ]) {
      await alice.page.setViewportSize(viewport);
      await expect(back).toBeVisible();
      await expect(back).toHaveAttribute("href", INBOX_ROUTE);
      expect(
        await alice.page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth
        )
      ).toBe(false);
      await alice.page.screenshot({
        path: testInfo.outputPath(`encrypted-ipad-${viewport.width}.png`),
        fullPage: true,
      });
      await back.click();
      await expect(alice.page).toHaveURL(new RegExp(`${INBOX_ROUTE}$`, "u"));
      await openConversationFromList(alice.page, "bob");
      await expect(alice.page).toHaveURL(chatUrl);
    }

    await bob.page.setViewportSize({ width: 1366, height: 1024 });
    await openConversationFromList(bob.page, "alice");
    const webBack = bob.page.getByRole("link", {
      name: "Back to messages",
      includeHidden: true,
    });
    await expect(webBack).toBeHidden();
    await bob.page.setViewportSize({ width: 834, height: 1194 });
    await expect(webBack).toBeVisible();
    await webBack.click();
    const row = encryptedInbox(bob.page).getByRole("link", { name: /alice/u });
    await expect(row).toBeFocused();
    await row.press("Enter");
    await expect(webBack).toBeVisible();
    const detail = bob.page.getByRole("region", {
      name: "Encrypted messages",
      exact: true,
    });
    await expect
      .poll(() => detail.evaluate((pane) => pane.matches(":focus-within")))
      .toBe(true);
    await webBack.click();
    await expect(row).toBeFocused();
  });

  test("recovers names after a rate-limited profile lookup across reloads", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions.push(alice, bob);
    await enroll(alice);
    await enroll(bob);
    await startChat(alice, ["bob"]);
    await sendMessage(
      alice.page,
      "History survives an identity lookup failure"
    );
    await openConversationFromList(bob.page, "alice");
    await expectMessage(
      bob.page,
      "History survives an identity lookup failure"
    );

    let blocked = true;
    let lookups = 0;
    await alice.context.route(
      `**/api/identities/${users.bob.profileId}`,
      async (route) => {
        lookups += 1;
        if (!blocked) {
          await route.continue();
          return;
        }
        await route.fulfill({
          status: 429,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Expose-Headers": "Retry-After",
            "Retry-After": "1",
          },
          json: { error: "Rate limit exceeded" },
        });
      }
    );
    await alice.page.reload();
    await expect.poll(() => lookups, { timeout: E2EE_UI_TIMEOUT_MS }).toBe(1);
    await expect(
      alice.page.getByRole("heading", {
        level: 1,
        name: "Unknown member",
        exact: true,
      })
    ).toBeVisible();
    await expectMessage(
      alice.page,
      "History survives an identity lookup failure"
    );
    expect(lookups).toBe(1);
    blocked = false;
    await sendMessage(bob.page, "A recovered author name");
    await expect(
      alice.page.getByRole("heading", { level: 1, name: "bob", exact: true })
    ).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
    await expect(
      messageRow(alice.page, "A recovered author name").getByRole("link", {
        name: "bob",
        exact: true,
      })
    ).toBeVisible();
    expect(lookups).toBe(2);
    await alice.page.reload();
    await expectMessage(
      alice.page,
      "History survives an identity lookup failure"
    );
    await expectMessage(alice.page, "A recovered author name");
    await expect(
      alice.page.getByRole("heading", { level: 1, name: "bob", exact: true })
    ).toBeVisible();
  });

  test("ordinary sender identities and profile navigation on desktop and phone", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    sessions.push(alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions.push(bob);
    await decorateProfiles(alice.context);
    await decorateProfiles(bob.context);
    await enroll(alice);
    await enroll(bob);
    await startChat(alice, ["bob"]);
    const chatUrl = alice.page.url();
    const hello = "Hello @bob, profiles still work in an encrypted chat.";
    const reply = "Hello Alice, this message stays encrypted.";
    await sendMessage(alice.page, hello);
    await openConversationFromList(bob.page, "alice");
    await expectMessage(bob.page, hello);
    await sendMessage(bob.page, reply);
    await expectMessage(alice.page, reply);

    const headerName = alice.page
      .getByRole("heading", { level: 1, name: "bob" })
      .getByRole("link", { name: "bob", exact: true });
    if (isMobileWebProject(testInfo.project.name)) {
      const topBar = await expectPhoneChatHeader(alice.page, "bob");
      await topBar.getByRole("button", { name: "bob", exact: true }).tap();
      await expect(
        alice.page
          .getByRole("dialog", { name: "Chat info" })
          .getByRole("heading", { name: "Chat info" })
      ).toBeVisible();
      await closeChatInfo(alice.page);
    } else {
      await expect(headerName).toHaveAttribute("href", "/bob");
    }
    const introName = alice.page
      .getByRole("heading", { level: 2, name: "bob" })
      .getByRole("link", { name: "bob", exact: true });
    await expect(introName).toHaveAttribute("href", "/bob");
    await expect(
      messageRow(alice.page, hello).getByRole("link", {
        name: "alice",
        exact: true,
      })
    ).toHaveAttribute("href", "/alice");
    await expect(
      messageRow(alice.page, hello).getByRole("link", {
        name: "@bob",
        exact: true,
      })
    ).toHaveAttribute("href", "/bob");
    await expect(
      messageRow(alice.page, hello).getByLabel("Level 51")
    ).toBeVisible();
    const received = messageRow(alice.page, reply);
    await expect(
      received.getByRole("link", { name: "bob", exact: true })
    ).toHaveAttribute("href", "/bob");
    await expect(
      received.getByRole("link", { name: "View bob's profile" })
    ).toHaveAttribute("href", "/bob");
    await expect(received.getByLabel("Level 82")).toBeVisible();
    const profileWaveBadge = received.getByRole("button", {
      name: "Open Local Composer Sandbox Wave",
    });
    await expect(profileWaveBadge).toBeVisible();
    await expect(profileWaveBadge).toHaveAttribute(
      "data-wave-id",
      PROFILE_WAVE_ID
    );

    const overflow = await alice.page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth
    );
    expect(overflow).toBe(false);
    await alice.page.screenshot({
      path: testInfo.outputPath("encrypted-profiles.png"),
      fullPage: true,
    });
    if (!isMobileWebProject(testInfo.project.name)) {
      await alice.page.route(
        (url) => url.pathname.endsWith("/identities/bob/subscriptions"),
        (route) =>
          route.fulfill({
            json: { actions: ["DROP_CREATED"], follows_viewer: true },
          })
      );
      await headerName.focus();
      const hoverCard = alice.page.getByRole("dialog", {
        name: "User profile for bob",
      });
      await expect(hoverCard).toBeVisible();
      const following = hoverCard.getByRole("button", {
        name: "Following",
        exact: true,
      });
      await following.click();
      const followMenu = hoverCard.getByRole("menu");
      await expect(followMenu.getByText("You follow each other")).toBeVisible();
      await expect(
        followMenu.getByRole("menuitem", { name: "Unfollow" })
      ).toBeInViewport();
      await alice.page.keyboard.press("Escape");
      await expect(followMenu).toHaveCount(0);
      await expect(following).toBeFocused();
      await alice.page.keyboard.press("Escape");
    }
    if (!isMobileWebProject(testInfo.project.name)) {
      await headerName.click();
      await expect(alice.page).toHaveURL(/\/bob$/u, { timeout: 60_000 });
      await gotoPath(alice.page, new URL(chatUrl).pathname);
      await expectMessage(alice.page, reply);
    }
    await received.getByRole("link", { name: "bob", exact: true }).click();
    await expect(alice.page).toHaveURL(/\/bob$/u, { timeout: 30_000 });

    const scan = await e2eeSandboxControls.plaintextScan(baseURL, [
      hello,
      reply,
    ]);
    expect(scan.found).toEqual([]);
  });

  test("compact message actions leave wrapped links clickable", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions = [alice, bob];

    await enroll(alice);
    await enroll(bob);

    await startChat(alice, ["bob"]);
    const first = "A short message before the link.";
    const compact = "رسالة قصيرة.";
    const url = `https://example.invalid/${"x".repeat(240)}`;
    await sendMessage(alice.page, first);
    await sendMessage(alice.page, compact);
    await sendMessage(alice.page, url);
    await expect(
      messageRow(alice.page, compact).getByText(compact, { exact: true })
    ).toHaveCSS("direction", "rtl");
    await checkMessageAction(alice.page, first);
    await checkMessageAction(alice.page, compact);
    await checkWrappedLink(alice.page, url);

    const scan = await e2eeSandboxControls.plaintextScan(baseURL, [
      first,
      compact,
      url,
    ]);
    expect(scan.scannedBytes).toBeGreaterThan(0);
    expect(scan.found).toEqual([]);
    expect(scan.foundInReports).toEqual([]);
    expectEnrollmentOnly(alice, bob);
  });

  test("enroll once each, then send, receive, edit, delete, react, search and report", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions = [alice, bob];

    // Stories 1 and 4: first use shows the card; one signature per device.
    await enroll(alice);
    await enroll(bob);

    const hello = "Hello Bob, this stays between us.";
    const typo = "Meet at noone";
    const fixed = "Meet at noon";
    const doomed = "This one will be deleted.";
    const reply = "Hi Alice, loud and clear.";

    await startChat(alice, ["bob"]);
    await sendMessage(alice.page, hello);
    await sendMessage(alice.page, typo);
    await sendMessage(alice.page, doomed);

    await openConversationFromList(bob.page, "alice");
    await expectMessage(bob.page, hello);
    await expectMessage(bob.page, typo);
    await sendMessage(bob.page, reply);
    await expectMessage(alice.page, reply);

    // Edit: alice fixes the typo; bob sees the new text, marked edited.
    const typoRow = messageRow(alice.page, typo);
    await (await openMessageActions(alice.page, typoRow))
      .getByRole("menuitem", { name: "Edit" })
      .click();
    await expect(composer(alice.page)).toHaveText(typo);
    await composer(alice.page).fill(fixed);
    await alice.page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(messageRow(alice.page, fixed)).toBeVisible();
    const bobFixed = messageRow(bob.page, fixed);
    await expect(bobFixed).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
    await expect(bobFixed.getByText("(edited)")).toBeVisible();
    await expect(messageRow(bob.page, typo)).toHaveCount(0);

    // Delete: alice deletes her own message; bob sees the tombstone.
    await (await openMessageActions(alice.page, messageRow(alice.page, doomed)))
      .getByRole("menuitem", { name: "Delete" })
      .click();
    await alice.page.getByRole("button", { name: "Delete message" }).click();
    await expect(messageRow(alice.page, doomed)).toHaveCount(0);
    await expect(messageRow(bob.page, doomed)).toHaveCount(0, {
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await expect(bob.page.getByText("Message deleted")).toBeVisible();

    // React: bob reacts to alice's first message; alice sees the chip.
    await (await openMessageActions(bob.page, messageRow(bob.page, hello)))
      .getByRole("menuitem", { name: "React with 🔥" })
      .click();
    await expect(
      messageRow(alice.page, hello).getByRole("button", {
        name: /^🔥: 1\. Reacted by bob$/u,
      })
    ).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });

    // Story 11: search runs over this device's decrypted messages.
    await bob.page.getByRole("button", { name: "Search this chat" }).click();
    await bob.page
      .getByRole("searchbox", { name: "Search messages on this device" })
      .fill("noon");
    await expect(bob.page.getByText("1 result")).toBeVisible({
      timeout: E2EE_UI_TIMEOUT_MS,
    });
    await bob.page.getByRole("button", { name: "Close search" }).click();

    // Story 10 (report, severe harm only): the delivery service verifies the
    // sender signature.
    await (await openMessageActions(bob.page, messageRow(bob.page, hello)))
      .getByRole("menuitem", { name: "Report illegal or severe harm" })
      .click();
    const reportDialog = bob.page.getByRole("dialog", {
      name: "Report illegal or severe harm",
    });
    await reportDialog
      .getByRole("radio", { name: "A credible threat of violence" })
      .check();
    await reportDialog.getByRole("button", { name: "Send report" }).click();
    await expect(reportDialog).toHaveCount(0, { timeout: E2EE_UI_TIMEOUT_MS });

    const state = await e2eeSandboxControls.state(baseURL);
    expect(state.reports).toHaveLength(1);
    expect(state.reports[0]).toMatchObject({
      verified: true,
      sender_profile_id: users.alice.profileId,
      reporter_profile_id: users.bob.profileId,
      reason: "CREDIBLE_THREAT_OF_VIOLENCE",
    });

    // Invariant 1: the server never saw plaintext (reports aside, by design).
    const scan = await e2eeSandboxControls.plaintextScan(baseURL, [
      hello,
      typo,
      fixed,
      doomed,
      reply,
    ]);
    expect(scan.scannedBytes).toBeGreaterThan(0);
    expect(scan.found).toEqual([]);
    expect(scan.foundInReports).toEqual([hello]);

    // Enrollment was the only wallet prompt on each device.
    expectEnrollmentOnly(alice, bob);
  });

  test("an encrypted image round-trips and the unread badge follows it", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions = [alice, bob];
    await enroll(alice);
    await enroll(bob);

    const g = await startChat(alice, ["bob"]);
    await sendMessage(alice.page, "Picture coming up.");
    await openConversationFromList(bob.page, "alice");
    await expectMessage(bob.page, "Picture coming up.");
    await gotoPath(bob.page, INBOX_ROUTE);
    const bobRow = conversationListRow(bob.page, "alice");
    await expect(bobRow).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    await expect(bobRow.getByText(/unread message/u)).toHaveCount(0);

    // Story 9: the image is encrypted in the browser and uploaded as a blob.
    const caption = "Here is the picture.";
    const pickedName = "picked-pixel.png";
    await openComposerActions(alice.page);
    const chooser = alice.page.waitForEvent("filechooser");
    await alice.page
      .getByRole("button", { name: "Attach files", exact: true })
      .click();
    await (
      await chooser
    ).setFiles({
      name: pickedName,
      mimeType: "image/png",
      buffer: Buffer.from(PIXEL_PNG_BASE64, "base64"),
    });
    await expect(
      alice.page
        .getByRole("list", { name: "Attachments" })
        .getByText(pickedName, { exact: true })
    ).toBeVisible();
    await dropEncryptedAttachment(alice.page, {
      name: "pixel.png",
      mimeType: "image/png",
      base64: PIXEL_PNG_BASE64,
    });
    await expect(
      alice.page
        .getByRole("list", { name: "Attachments" })
        .getByText("pixel.png", { exact: true })
    ).toBeVisible();
    await sendMessage(alice.page, caption);
    // Images are sent under neutral names, numbered in draft order.
    const sentNames = ["image.png", "image-2.png"];
    for (const filename of sentNames) {
      await expect(
        messageRow(alice.page, caption).getByRole("img", {
          name: `Image: ${filename}`,
          exact: true,
        })
      ).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    }

    // Story 8: bob's list shows the unread message and its preview.
    await expect(bobRow.getByText("1 unread message")).toBeAttached({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await expect(bobRow).toContainText(caption);
    await bobRow.click();
    for (const filename of sentNames) {
      const image = messageRow(bob.page, caption).getByRole("img", {
        name: `Image: ${filename}`,
        exact: true,
      });
      await expect(image).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
      await expect
        .poll(() =>
          image.evaluate((element: HTMLImageElement) => element.naturalWidth)
        )
        .toBe(1);
      await checkEncryptedImageActions(
        bob.page,
        image,
        filename,
        filename === sentNames[0] ? sentNames[1] : undefined
      );
    }
    await gotoPath(bob.page, INBOX_ROUTE);
    await expect(conversationListRow(bob.page, "alice")).toBeVisible({
      timeout: E2EE_UI_TIMEOUT_MS,
    });
    await expect(
      conversationListRow(bob.page, "alice").getByText(/unread message/u)
    ).toHaveCount(0);

    // The chat's last message woke bob. Read-state sync posts to Alice's own
    // self group afterwards and wakes nobody (D175), so look up this chat.
    const state = await e2eeSandboxControls.state(baseURL);
    const chatNotify = state.notify.filter((entry) => entry.group === g);
    expect(chatNotify.at(-1)?.hints).toEqual([
      { profile_id: users.bob.profileId, kind: "message" },
    ]);
    expect(
      state.notify
        .filter((entry) => entry.group !== g)
        .every((entry) => entry.hints.length === 0)
    ).toBe(true);
    const scan = await e2eeSandboxControls.plaintextScan(baseURL, [
      caption,
      PIXEL_PNG_BASE64,
    ]);
    expect(scan.found).toEqual([]);
  });
  test("a restarted DM has one inbox entry and keeps earlier history reachable", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions.push(alice, bob);
    await enroll(alice);
    await enroll(bob);
    await startChat(alice, ["bob"]);
    const oldUrl = alice.page.url();
    await sendMessage(alice.page, "An earlier encrypted message");
    await openConversationFromList(bob.page, "alice");
    await expectMessage(bob.page, "An earlier encrypted message");
    await gotoPath(alice.page, INBOX_ROUTE);
    const row = conversationListRow(alice.page, "bob");
    const pinName = { name: "Pin bob to top", exact: true };
    const inboxRow = alice.page
      .getByRole("list", { name: "Encrypted chats" })
      .getByRole("listitem")
      .filter({ has: alice.page.getByRole("button", pinName) });
    const pin = inboxRow.getByRole("button", pinName);
    const mobile = isMobileWebProject(testInfo.project.name);
    if (mobile) {
      await expect(pin).toHaveCSS("opacity", "1");
      await expect(pin).toHaveCSS("width", "44px");
      await pin.tap();
    } else {
      await alice.page.mouse.move(0, 0);
      await expect(pin).toHaveCSS("opacity", "0");
      await row.hover();
      await expect(pin).toHaveCSS("opacity", "1");
      await pin.click();
    }
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    if (mobile) {
      await expectPinBeforeTimestamp(inboxRow);
    } else {
      await expectPinBelowTimestamp(
        inboxRow,
        "bob",
        "An earlier encrypted message"
      );
    }
    await expect(alice.page).toHaveURL(new RegExp(`${INBOX_ROUTE}$`, "u"));
    await row.click();
    await expect(alice.page).toHaveURL(oldUrl);
    const settings = await openChatInfo(alice.page);
    await expect(
      settings.getByRole("button", { name: "Unpin chat" })
    ).toBeVisible();
    await closeChatInfo(alice.page);
    await (await openChatInfo(alice.page))
      .getByRole("button", { name: "Leave chat", exact: true })
      .click();
    await alice.page
      .getByRole("dialog", { name: "Leave this chat?", exact: true })
      .getByRole("button", { name: "Leave chat", exact: true })
      .click();
    const resume = alice.page.getByRole("button", {
      name: "Continue encrypted chat",
      exact: true,
    });
    await expect(resume).toBeVisible({ timeout: E2EE_UI_TIMEOUT_MS });
    await resume.click();
    await expect(alice.page).not.toHaveURL(oldUrl, {
      timeout: E2EE_UI_TIMEOUT_MS,
    });
    const freshUrl = alice.page.url();
    await sendMessage(alice.page, "A fresh encrypted message");
    await gotoPath(alice.page, INBOX_ROUTE);
    await expect(row).toHaveCount(1);
    await expect(row.getByText("Pinned", { exact: true })).toHaveCount(1);
    if (mobile) {
      await pin.tap();
    } else {
      await alice.page.mouse.move(0, 0);
      await row.focus();
      await alice.page.keyboard.press("Tab");
      await expect(pin).toBeFocused();
      await alice.page.keyboard.press("Space");
      await expect(pin).toHaveCSS("opacity", "1");
    }
    await expect(pin).toHaveAttribute("aria-pressed", "false");
    await expect(alice.page).toHaveURL(new RegExp(`${INBOX_ROUTE}$`, "u"));
    await row.click();
    await expect(alice.page).toHaveURL(freshUrl);
    const history = alice.page.getByRole("combobox", {
      name: "Chat history",
      exact: true,
    });
    await expect(history.getByRole("option")).toHaveCount(2);
    const oldGroup = new URL(oldUrl).pathname.split("/").at(-1)!;
    await history.selectOption(oldGroup);
    await expect(alice.page).toHaveURL(oldUrl);
    await expectMessage(alice.page, "An earlier encrypted message");
    await expect(composer(alice.page)).toHaveCount(0);
    await alice.page
      .getByRole("link", { name: "Open current chat", exact: true })
      .click();
    await expectMessage(alice.page, "A fresh encrypted message");
    await expect(composer(alice.page)).toBeEnabled();
    expect(
      await alice.page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true);
  });
});
