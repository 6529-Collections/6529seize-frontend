import type { BrowserContext, Page } from "@playwright/test";
import { ApiNotificationCause } from "../../generated/models/ApiNotificationCause";
import type { ApiNotificationsResponseV2 } from "../../generated/models/ApiNotificationsResponseV2";
import { expect, test } from "../testHelpers";
import {
  closeE2eeUsers,
  e2eeSandboxControls,
  E2EE_SYNC_TIMEOUT_MS,
  openE2eeUser,
  resetE2eeSandbox,
  type E2eeUserSession,
} from "../support/e2ee/e2eeSandboxSession";
import {
  composer,
  enroll,
  expectMessage,
  gotoPath,
  messageRow,
  openComposerActions,
  openConversationFromList,
  openMessageActions,
  startChat,
} from "../support/e2ee/e2eeUi";

// A synthetic 24px WebP; production emoji assets never enter the local sandbox.
const INLINE_EMOJI =
  "data:image/webp;base64,UklGRkQAAABXRUJQVlA4IDgAAAAQAwCdASoYABgAPm0ylUekIyIhKAgAgA2JZQB2AACcyeAA/Mr//9NI/40j/jSPmLf/XwBTxIAAAA==";
async function installPack(context: BrowserContext, ready = Promise.resolve()) {
  await context.route("**/api/e2ee/emoji-pack", async (route) => {
    await ready;
    await route.fulfill({ json: [{ id: "gm", src: INLINE_EMOJI }] });
  });
}
async function chooseEmoji(page: Page, search: string, label: string) {
  const picker = page.getByRole("dialog").locator("em-emoji-picker");
  await expect(picker).toBeVisible();
  await picker.getByPlaceholder("Search", { exact: true }).fill(search);
  await picker.getByRole("button", { name: label, exact: true }).click();
  await expect(picker).toHaveCount(0);
}

test.describe("Encrypted emoji picker @medium @local-only @e2ee", () => {
  test.describe.configure({ timeout: 300_000 });
  test.skip(
    process.env["PLAYWRIGHT_E2EE_SANDBOX"] !== "1" ||
      process.env["PLAYWRIGHT_ENV"] !== "local",
    "Requires the encrypted local sandbox."
  );
  let sessions: E2eeUserSession[] = [];
  let releaseCatalog: () => void = () => undefined;
  test.afterEach(async () => {
    releaseCatalog();
    await closeE2eeUsers(sessions);
    sessions = [];
  });

  test("inserts native and custom emojis, receives and edits them, and toggles custom reactions without asset leaks", async ({
    baseURL,
    browser,
  }, testInfo) => {
    const users = await resetE2eeSandbox(baseURL);
    const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
    const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
    sessions = [alice, bob];
    const catalogReady = new Promise<void>((resolve) => {
      releaseCatalog = resolve;
    });
    await installPack(alice.context, catalogReady);
    await installPack(bob.context);
    const assets: string[] = [];
    for (const session of sessions)
      session.page.on("request", (request) => {
        if (
          request.url().includes("6529-emoji/") ||
          request.url().includes("/api/profile-cms/assets")
        )
          assets.push(request.url());
      });
    await enroll(alice);
    await enroll(bob);
    const groupId = await startChat(alice, ["bob"]);
    // The development-only Next indicator overlaps the phone composer.
    // Page errors remain captured by the session diagnostics.
    await alice.page.addStyleTag({
      content: "nextjs-portal { display: none !important; }",
    });
    const input = composer(alice.page);
    const sendButton = alice.page.getByRole("button", {
      name: "Send",
      exact: true,
    });
    await expect(sendButton).toBeDisabled();
    await expect(sendButton).toHaveCSS("background-color", "rgb(38, 39, 43)");
    await expect(sendButton).toHaveCSS("color", "rgb(132, 132, 144)");
    const emojiTrigger = alice.page.getByRole("button", { name: "Add emoji" });
    const attachmentTrigger = alice.page.getByRole("button", {
      name: "Attach files",
    });
    const toggle = alice.page.getByRole("button", {
      name: /^(Show|Hide) composer actions$/u,
    });
    if (testInfo.project.use.isMobile) {
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(attachmentTrigger).toBeHidden();
      const collapsed = await input.boundingBox();
      await openComposerActions(alice.page);
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      const tray = alice.page.getByRole("group", { name: "Composer actions" });
      await expect(tray.getByRole("button")).toHaveText([
        "Attach",
        "Poll",
        "GIF",
      ]);
      const open = await input.boundingBox();
      const trayBounds = await tray.boundingBox();
      expect(open?.x).toBe(collapsed?.x);
      expect(open?.width).toBe(collapsed?.width);
      expect(trayBounds!.y).toBeGreaterThanOrEqual(open!.y + open!.height);
      await testInfo.attach("encrypted composer action tray", {
        body: await tray.screenshot(),
        contentType: "image/png",
      });
      await toggle.click();
      await expect(tray).toBeHidden();
      await openComposerActions(alice.page);
    } else {
      await expect(toggle).toBeHidden();
    }
    const attachmentShape = await attachmentTrigger.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const iconBounds = element.querySelector("svg")?.getBoundingClientRect();
      return {
        width: bounds.width,
        height: bounds.height,
        iconWidth: iconBounds?.width,
        iconHeight: iconBounds?.height,
      };
    });
    expect(attachmentShape.iconWidth).toBe(18);
    expect(attachmentShape.iconHeight).toBe(18);
    if (!testInfo.project.use.isMobile) {
      expect(attachmentShape.width).toBe(36);
      expect(attachmentShape.height).toBe(36);
      await attachmentTrigger.hover();
      await expect(alice.page.getByRole("tooltip")).toHaveText("Attach files");
      await emojiTrigger.hover();
      await expect(alice.page.getByRole("tooltip")).toHaveText("Add emoji");
    }
    await expect(input).toHaveAttribute(
      "aria-placeholder",
      "Write an encrypted message"
    );
    const inputBounds = await input.boundingBox();
    const emojiBounds = await emojiTrigger.boundingBox();
    expect(inputBounds).not.toBeNull();
    expect(emojiBounds).not.toBeNull();
    expect(emojiBounds!.x).toBeGreaterThanOrEqual(inputBounds!.x);
    expect(emojiBounds!.x + emojiBounds!.width).toBeLessThanOrEqual(
      inputBounds!.x + inputBounds!.width
    );
    expect(
      inputBounds!.height,
      "The empty composer stays on one line"
    ).toBeLessThan(60);
    await input.fill("Secret hello ");
    if (testInfo.project.use.isMobile) {
      await expect(attachmentTrigger).toBeHidden();
    }
    await emojiTrigger.focus();
    await emojiTrigger.press("Enter");
    await expect(
      alice.page.getByRole("dialog").locator("em-emoji-picker")
    ).toBeVisible();
    await expect(
      alice.page.getByRole("dialog", { name: "Choose an emoji" })
    ).toHaveCount(0);
    await alice.page.keyboard.press("Escape");
    await expect(emojiTrigger).toBeFocused();
    await emojiTrigger.press("Enter");
    await chooseEmoji(alice.page, "grinning", "😀");
    await expect(input).toHaveText("Secret hello 😀");
    await expect(input).toBeFocused();
    // Native selection worked while the catalog request was still pending.
    releaseCatalog();
    await alice.page.getByRole("button", { name: "Add emoji" }).click();
    const picker = alice.page.getByRole("dialog").locator("em-emoji-picker");
    await expect(
      picker.getByRole("button", { name: "Frequently used", exact: true })
    ).toHaveCount(0);
    await expect(
      picker.getByRole("button", { name: "Flags", exact: true })
    ).toBeInViewport();
    expect(
      await alice.page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth
      )
    ).toBe(false);
    const clipped = await picker.evaluate((host) => {
      const scroll = host.shadowRoot!.querySelector(".scroll")!;
      const bounds = scroll.getBoundingClientRect();
      return [...scroll.querySelectorAll("button")].some(
        (button) => button.getBoundingClientRect().right > bounds.right + 1
      );
    });
    expect(clipped, "Every emoji column fits inside the picker").toBe(false);
    await alice.page.screenshot({
      path: testInfo.outputPath("encrypted-emoji-picker.png"),
      fullPage: true,
      animations: "disabled",
    });
    await chooseEmoji(alice.page, "gm", ":gm:");
    await expect(input).toContainText("Secret hello 😀");
    await expect(
      input.getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible();
    await expect(sendButton).toBeEnabled();
    await expect(sendButton).toHaveCSS("background-color", "rgb(63, 105, 252)");
    await expect(sendButton).toHaveCSS("color", "rgb(255, 255, 255)");
    if (testInfo.project.use.isMobile) {
      await input.press("Enter");
      await expect(input.getByRole("paragraph")).toHaveCount(2);
      await alice.page
        .getByRole("button", { name: "Send", exact: true })
        .click();
    } else {
      await input.press("Enter");
    }
    const sent = messageRow(alice.page, "Secret hello 😀");
    if (testInfo.project.use.isMobile) {
      await expect(input).not.toBeFocused();
    }
    await expect(
      sent.getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible();
    await openConversationFromList(bob.page, "alice");
    await expectMessage(bob.page, "Secret hello 😀");
    const received = messageRow(bob.page, "Secret hello 😀");
    await expect(
      received.getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible();
    await openMessageActions(bob.page, received);
    await bob.page.getByRole("menuitem", { name: "More reactions" }).click();
    await chooseEmoji(bob.page, "gm", ":gm:");
    await expect(
      received.getByRole("button", { name: "Message actions" })
    ).toBeFocused();
    const reaction = received.getByRole("button", { name: /:gm:.*1/u });
    await expect(reaction).toHaveAttribute("aria-pressed", "true", {
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    const sentReaction = sent.getByRole("button", { name: /:gm:.*1/u });
    await expect(sentReaction).toBeVisible({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    if (testInfo.project.use.isMobile) {
      await sentReaction.scrollIntoViewIfNeeded();
      const bounds = await sentReaction.boundingBox();
      if (!bounds) throw new Error("Reaction chip must be visible");
      const touch = await alice.context.newCDPSession(alice.page);
      const dialog = alice.page.getByRole("dialog", { name: "Reactions" });
      try {
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [
            { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
          ],
        });
        await expect(dialog.getByRole("link", { name: /bob/u })).toBeVisible();
      } finally {
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
        await touch.detach();
      }
      await dialog.getByRole("button", { name: "Close", exact: true }).tap();
      await expect(dialog).toBeHidden();
      await expect(sentReaction).toHaveAttribute("aria-pressed", "false");
      await reaction.tap();
    } else {
      const tooltip = alice.page
        .getByRole("tooltip")
        .filter({ hasText: "bob" });
      await sentReaction.hover();
      await expect(tooltip).toBeVisible();
      await expect(tooltip).not.toContainText("↓ Reactions");
      await tooltip.hover();
      await expect(tooltip).toBeVisible();
      await alice.page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
      await sentReaction.focus();
      await expect(tooltip).toBeVisible();
      await sentReaction.press("ArrowDown");
      const dialog = alice.page.getByRole("dialog", { name: "Reactions" });
      await expect(dialog.getByRole("link", { name: /bob/u })).toBeVisible();
      await alice.page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(sentReaction).toHaveAttribute("aria-pressed", "false");
      await reaction.click();
    }
    await expect(
      received.getByRole("button", { name: /:gm:.*1/u })
    ).toHaveCount(0);
    await openMessageActions(alice.page, sent);
    await alice.page.getByRole("menuitem", { name: "Edit" }).click();
    await expect(input).toContainText("Secret hello 😀");
    await expect(
      input.getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible();
    await input.press("Escape");
    await expect(input).toHaveText("");
    await input.press("ArrowUp");
    await expect(input).toContainText("Secret hello 😀");
    await expect(
      input.getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible();
    await input.fill("Edited secret :gm: ");
    await alice.page.getByRole("button", { name: "Add emoji" }).click();
    await chooseEmoji(alice.page, "grinning", "😀");
    await expect(input).toContainText("Edited secret");
    await expect(
      input.getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible();
    await expect(input).toContainText("😀");
    if (testInfo.project.use.isMobile) {
      await alice.page
        .getByRole("button", { name: "Save", exact: true })
        .click();
    } else {
      await input.press("Enter");
    }
    await expect(
      bob.page
        .getByRole("list", { name: "Messages", exact: true })
        .getByRole("listitem")
        .filter({ hasText: "Edited secret" })
        .getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
    await gotoPath(bob.page, "/messages");
    const previewLists = bob.page.getByRole("list", {
      name: "Encrypted chats",
    });
    await expect(
      previewLists
        .getByRole("link")
        .filter({ hasText: "alice" })
        .getByRole("img", { name: ":gm:", exact: true })
    ).toBeVisible({ timeout: E2EE_SYNC_TIMEOUT_MS });
    for (const list of await previewLists.all()) {
      const row = list.getByRole("link").filter({ hasText: "alice" });
      const image = row.getByRole("img", { name: ":gm:", exact: true });
      await expect(image).toBeVisible();
      await expect(row).toContainText("Edited secret");
      await expect(row).toContainText("😀");
      await expect(image).toHaveCSS("width", "16px");
      await expect(image).toHaveCSS("height", "16px");
    }
    const notificationSeq = (await e2eeSandboxControls.state(baseURL)).groups
      .find((group) => group.group === groupId)
      ?.items.find((item) => item.type === "message")?.seq;
    if (notificationSeq === undefined) {
      throw new Error("The notification must reference the received message.");
    }
    await bob.page.route("**/api/v2/notifications?*", async (route) => {
      const older = new URL(route.request().url()).searchParams.has(
        "id_less_than"
      );
      const data: ApiNotificationsResponseV2 = {
        unread_count: 0,
        notifications: older
          ? []
          : [
              {
                id: 529,
                cause: ApiNotificationCause.E2EeMessage,
                created_at: Date.now(),
                read_at: Date.now(),
                related_identity: null,
                related_drops: [],
                additional_context: {
                  encrypted_group: groupId,
                  encrypted_message_seq: notificationSeq,
                },
              },
            ],
      };
      await route.fulfill({ json: data });
    });
    // A fresh notifications visit must load emoji without the chat provider.
    await gotoPath(bob.page, "/notifications");
    await bob.page.reload({ waitUntil: "domcontentloaded" });
    const notice = bob.page
      .getByRole("article")
      .filter({ hasText: "Edited secret" });
    const notificationEmoji = notice.getByRole("img", {
      name: ":gm:",
      exact: true,
    });
    await expect(notificationEmoji).toBeVisible({
      timeout: E2EE_SYNC_TIMEOUT_MS,
    });
    await expect(notificationEmoji).toHaveAttribute("src", INLINE_EMOJI);
    await expect(notificationEmoji).toHaveCSS("width", "16px");
    await expect(notificationEmoji).toHaveCSS("height", "16px");
    await expect(notice).toContainText("😀");
    await testInfo.attach("encrypted-notification-emoji", {
      body: await notice.screenshot(),
      contentType: "image/png",
    });
    if (!testInfo.project.use.isMobile) {
      const bell = bob.page.getByRole("link", {
        name: "Notifications",
        exact: true,
      });
      await bell.focus();
      await bell.press("ArrowDown");
      const inbox = bob.page.getByRole("region", {
        name: "Notifications",
        exact: true,
      });
      const compactEmoji = inbox.getByRole("img", {
        name: ":gm:",
        exact: true,
      });
      await expect(compactEmoji).toBeVisible();
      await expect(compactEmoji).toHaveCSS("width", "16px");
      await testInfo.attach("encrypted-inbox-emoji", {
        body: await inbox.screenshot(),
        contentType: "image/png",
      });
    }
    expect(assets).toEqual([]);
    for (const session of sessions)
      expect(
        await session.page.evaluate(() =>
          localStorage.getItem("emoji-mart.frequently")
        )
      ).toBeNull();
    const scan = await e2eeSandboxControls.plaintextScan(baseURL, [
      "Secret hello",
      "Edited secret",
      ":gm:",
    ]);
    expect(scan.found).toEqual([]);
  });
});
