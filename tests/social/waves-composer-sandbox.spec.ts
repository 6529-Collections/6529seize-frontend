import { defineWaveImageLayoutTests } from "../media/imageArtworkLayoutCases";
import type { Locator, Page, Route, WebSocketRoute } from "@playwright/test";
import { defineWaveImagePreviewTests } from "../media/waveImagePreviewCases";
import { defineWaveVideoLayoutTests } from "../media/waveVideoLayoutCases";

import {
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import {
  dismissNextDevTools,
  enableSandboxWaveGuidelines,
  expectNoUnsafeSandboxMutations,
  fetchSandboxRequests,
  getSandboxApiOrigin,
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  resetSandboxRequests,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

const SANDBOX_WAVE_ID = "00000000-0000-4000-8000-000000000529";
const SANDBOX_WALLET = "0x0000000000000000000000000000000000000529";
const PREVIEW_URL = "https://example.com/6529-composer-preview";
const PREVIEW_TITLE = "Sandbox Preview Title";
const PREVIEW_DESCRIPTION = "Deterministic local preview served by Playwright.";
const SANDBOX_CHAT_DROP_CONTENT = "Local-only chat drop from Playwright.";
const LONG_DROP_END_MARKER = "END-OF-LONG-SANDBOX-POST";
const LONG_DROP_CONTENT = `${"Long timeline detail for browser coverage. ".repeat(
  30
)}${LONG_DROP_END_MARKER}`;
const LONG_DROP_PREVIEW_PARAGRAPH =
  "This paragraph is visible before expanding.";
const LONG_DROP_CONTINUATION =
  "The next paragraph starts the rest of the post.";
const LONG_DROP_READING_CONTENT = [
  ...Array.from({ length: 9 }, (_, index) => `Preview paragraph ${index + 1}.`),
  LONG_DROP_PREVIEW_PARAGRAPH,
  LONG_DROP_CONTINUATION,
  ...Array.from({ length: 3 }, () =>
    "Long timeline detail for browser coverage. ".repeat(30).trimEnd()
  ),
  LONG_DROP_END_MARKER,
].join("\n\n");
const SANDBOX_POLL_QUESTION = "Which sandbox option do you prefer?";
const SANDBOX_GUIDELINES_FIRST_LINE =
  "1. Keep discussions constructive and stay on topic in this local sandbox wave.";
const SANDBOX_FIRST_POLL_OPTION =
  "A longer poll option that stays readable on a phone";
const SANDBOX_SECOND_POLL_OPTION = "A second poll option";
const SANDBOX_POLL_OPTIONS = [
  SANDBOX_FIRST_POLL_OPTION,
  SANDBOX_SECOND_POLL_OPTION,
] as const;
const SANDBOX_STORM_INITIAL_PART = "Calm storm first draft.";
const SANDBOX_STORM_FIRST_PART = "Calm storm conclusion.";
const SANDBOX_STORM_SECOND_PART = "Calm storm opening.";

const screenTop = (locator: Locator) =>
  locator.evaluate((node) => node.getBoundingClientRect().top);

async function expectSameScreenPosition(locator: Locator, originalTop: number) {
  await expect
    .poll(async () => Math.abs((await screenTop(locator)) - originalTop))
    .toBeLessThanOrEqual(2);
}

const getFocusedDisclosureElement = (drop: Locator) =>
  drop
    .getByRole("button", { name: "Show less", exact: true })
    .locator("xpath=..")
    .locator(":focus");

async function expectComposerUsableAfterReading(page: Page) {
  const composer = page
    .getByRole("textbox", { name: "Write a message" })
    .last();
  const draft = "Continue the conversation after reading.";
  await composer.fill(draft);
  await expect(composer).toContainText(draft);
}

async function focusCenteredWaveToggle(toggle: Locator) {
  await toggle.scrollIntoViewIfNeeded();
  await toggle.focus();
  await toggle.evaluate((button) => {
    const container = button.closest<HTMLElement>(
      "[data-wave-drops-scroll-container]"
    );
    if (!container) throw new Error("Expected a wave scroll container.");
    const desiredTop =
      container.getBoundingClientRect().top + container.clientHeight / 2;
    container.scrollTop += button.getBoundingClientRect().top - desiredTop;
  });
}

test.describe.configure({ mode: "serial" });

test.describe("Waves composer local sandbox @auth @medium @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_COMPOSER_SANDBOX",
    "Composer sandbox requires the local mock API runner."
  );

  defineWaveVideoLayoutTests();
  defineWaveImageLayoutTests();
  defineWaveImagePreviewTests();

  test("shows mention levels and keeps keyboard selection usable", async ({
    baseURL,
    page,
  }, testInfo) => {
    const pageErrors: string[] = [];
    const longHandle = "alicewithaverylongprofilehandle";
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.route(
      `**/v2/waves/${SANDBOX_WAVE_ID}/mention-search?**`,
      async (route) => {
        await route.fulfill({
          json: [
            {
              id: "profile-alice",
              handle: "alicelonghandle",
              display: "A long display name for the mention suggestion",
              pfp: `${baseURL}/6529bgwhite.svg`,
              level: 42,
            },
            {
              id: "profile-new",
              handle: "alicenew",
              display: null,
              pfp: `${baseURL}/6529bgwhite.svg`,
              level: 0,
            },
            {
              id: "profile-long",
              handle: longHandle,
              display: "Another long display name that stays within its row",
              pfp: null,
              level: 100,
            },
          ],
        });
      }
    );
    await gotoSandboxWave(page);
    if (testInfo.project.name === "web-mobile-chromium") {
      await page.setViewportSize({ width: 375, height: 844 });
    }
    const composer = page
      .getByRole("textbox", { name: "Write a chat message" })
      .last();
    await composer.fill("@ali");
    const experienced = page.getByRole("button", {
      name: /alicelonghandle Level 42/,
    });
    const newcomer = page.getByRole("button", { name: /alicenew Level 0/ });
    await expect(experienced).toBeVisible();
    await expect(newcomer).toBeVisible();
    await expect(experienced.getByText("42", { exact: true })).toBeVisible();
    await expect(newcomer.getByText("0", { exact: true })).toBeVisible();
    await expect(
      experienced.getByRole("button", { includeHidden: true })
    ).toHaveCount(0);
    const list = page.getByRole("list").filter({ has: experienced });
    await expect(list.getByRole("button")).toHaveText([
      /alicelonghandle/,
      /alicenew/,
      new RegExp(longHandle),
    ]);
    const layout = await list.evaluate((element) => {
      const card = element.parentElement!;
      const style = getComputedStyle(element);
      return {
        width: card.getBoundingClientRect().width,
        padding: getComputedStyle(card).padding,
        listMargin: style.margin,
        listPadding: style.padding,
        gap: style.rowGap,
        rowHeights: Array.from(
          element.querySelectorAll("button"),
          (row) => row.getBoundingClientRect().height
        ),
      };
    });
    expect(layout).toMatchObject({
      width: 288,
      padding: "8px",
      listMargin: "0px",
      listPadding: "0px",
      gap: "2px",
    });
    expect(layout.rowHeights.every((height) => height >= 44)).toBe(true);
    const badge = await experienced
      .getByText("42", { exact: true })
      .evaluate((element) => {
        const circle = element.parentElement!;
        const { width, height } = circle.getBoundingClientRect();
        return {
          width,
          height,
          radius: Number.parseFloat(getComputedStyle(circle).borderRadius),
        };
      });
    expect(badge.width).toBe(20);
    expect(badge.height).toBe(20);
    expect(badge.radius).toBeGreaterThanOrEqual(10);
    await expect(experienced.getByRole("img")).toBeVisible();
    await expect(experienced).toHaveCSS("background-color", "rgb(38, 39, 43)");
    const longTitle = list.getByText(longHandle, { exact: true });
    expect(
      await longTitle.evaluate(
        (element) => element.scrollWidth > element.clientWidth
      )
    ).toBe(true);
    await expectNoHorizontalOverflow(page);
    for (const option of [experienced, newcomer]) {
      await expect(option).toHaveCSS("background-color", "rgb(38, 39, 43)");
      const check = await option.evaluate((button) => {
        const icon = button.querySelector("svg")!.getBoundingClientRect();
        const handle = button.querySelector("span")!.getBoundingClientRect();
        return {
          width: icon.width,
          height: icon.height,
          offset: icon.y + icon.height / 2 - handle.y - handle.height / 2,
        };
      });
      expect(check.width).toBe(16);
      expect(check.height).toBe(16);
      expect(Math.abs(check.offset)).toBeLessThanOrEqual(0.5);
      await page.screenshot({
        path: testInfo.outputPath(
          `mention-${option === experienced ? "display" : "no-display"}.png`
        ),
      });
      if (option === experienced) await composer.press("ArrowDown");
    }
    await composer.press("ArrowUp");
    await composer.press("Enter");
    await expect(composer).toContainText("@alicelonghandle");
    await expect(experienced).toBeHidden();
    await composer.fill("@ali");
    await expect(newcomer).toBeVisible();
    if (testInfo.project.name === "web-mobile-chromium") {
      await newcomer.tap();
    } else {
      await newcomer.hover();
      await expect(newcomer).toHaveCSS("background-color", "rgb(38, 39, 43)");
      await newcomer.click();
    }
    await expect(composer).toContainText("@alicenew");
    await expect(newcomer).toBeHidden();
    expect(pageErrors).toEqual([]);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("authenticates the wave listener before receiving and sending typing", async ({
    baseURL,
    page,
  }) => {
    const waveSockets = new Set<WebSocketRoute>();
    let anonymousWaveSubscriptions = 0;
    let deliveredTyping = 0;
    const apiOrigin = new URL(getSandboxApiOrigin(baseURL));
    await page.routeWebSocket(
      (url) => url.protocol === "ws:" && url.host === apiOrigin.host,
      (ws) => {
        let authenticated = false;
        ws.onMessage((payload) => {
          if (typeof payload !== "string") return;
          const message = JSON.parse(payload) as {
            type: string;
            access_token?: string;
            wave_id?: string;
          };
          if (message.type === "AUTHENTICATE" && message.access_token) {
            authenticated = true;
            ws.send(JSON.stringify({ type: "AUTHENTICATED" }));
          }
          if (message.type === "SUBSCRIBE_TO_WAVE") {
            if (authenticated) waveSockets.add(ws);
            else anonymousWaveSubscriptions += 1;
          }
          if (
            message.type === "USER_IS_TYPING" &&
            authenticated &&
            waveSockets.size > 0
          ) {
            deliveredTyping += 1;
          }
        });
        ws.onClose(() => waveSockets.delete(ws));
      }
    );
    await gotoSandboxWave(page);
    await expect.poll(() => waveSockets.size).toBe(1);
    expect(anonymousWaveSubscriptions).toBe(0);
    const sendTypers = (handles: readonly string[]) => {
      for (const ws of waveSockets) {
        for (const handle of handles)
          ws.send(
            JSON.stringify({
              type: "USER_IS_TYPING",
              data: { wave_id: SANDBOX_WAVE_ID, profile: { handle, level: 1 } },
            })
          );
      }
    };
    sendTypers(["typing-alice"]);
    await expect(
      page.getByText("typing-alice is typing", { exact: true })
    ).toBeVisible();
    sendTypers(["typing-alice", "typing-bob"]);
    await expect(
      page.getByText("typing-alice, typing-bob are typing", { exact: true })
    ).toBeVisible();
    sendTypers(["typing-alice", "typing-bob", "typing-carol"]);
    await expect(
      page.getByText("typing-alice, typing-bob and 1 more people are typing", {
        exact: true,
      })
    ).toBeVisible();
    await page
      .getByRole("textbox", { name: "Write a message" })
      .last()
      .fill("Typing without posting");
    await expect.poll(() => deliveredTyping).toBeGreaterThan(0);
    await expect(
      page.getByText("typing-alice, typing-bob and 1 more people are typing", {
        exact: true,
      })
    ).toBeHidden({ timeout: 10000 });
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("queues and removes an attachment without upload or submit", async ({
    baseURL,
    page,
  }) => {
    await gotoSandboxWave(page);
    await showDropActionsIfCollapsed(page);

    const fileInput = page
      .locator('input[type="file"][accept*="application/pdf"]')
      .first();
    await expect(fileInput).toBeAttached();

    await fileInput.setInputFiles({
      name: "composer-sandbox.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% composer sandbox fixture\n"),
    });

    await expect(page.getByText("composer-sandbox.pdf")).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(
      page.getByRole("img", { name: "PDF file: composer-sandbox.pdf" })
    ).toBeVisible();

    const postButton = page.getByRole("button", { name: "Post" }).last();
    await expect(postButton).toBeVisible();

    await page.getByRole("button", { name: "Remove file" }).last().click();
    await expect(page.getByText("composer-sandbox.pdf")).toBeHidden();
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("pastes one image when Chrome exposes different timestamp wrappers", async ({
    baseURL,
    page,
  }, testInfo) => {
    let uploadStartCount = 0;
    await installDropImageUploadFixture(page, baseURL, () => {
      uploadStartCount += 1;
    });
    await gotoSandboxWave(page);

    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    await composer.evaluate((element) => {
      const bytes = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
      const listedImage = new File([bytes], "image.png", {
        type: "image/png",
        lastModified: 1700000000000,
      });
      const itemImage = new File([bytes], "image.png", {
        type: "image/png",
        lastModified: 1700000000001,
      });
      const pasteEvent = new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
      });

      Object.defineProperty(pasteEvent, "clipboardData", {
        value: {
          files: [listedImage],
          items: [
            {
              kind: "file",
              type: "image/png",
              getAsFile: () => itemImage,
            },
          ],
          getData: () => "",
        },
      });
      element.dispatchEvent(pasteEvent);
    });

    await expect(
      page.getByRole("button", { name: "Select image" })
    ).toHaveCount(1);
    await expect.poll(() => uploadStartCount).toBe(1);
    await expect(
      page.getByRole("button", { name: "Select image" }).locator("img")
    ).toHaveAttribute("src", /\/__composer-sandbox\/pasted-image\.png$/);
    await expect(
      page.getByRole("status").filter({ hasText: /Uploading image/i })
    ).toHaveCount(0);
    expect(uploadStartCount).toBe(1);

    const removeImage = page.getByRole("button", { name: "Remove image" });
    await expect(removeImage).toHaveCSS("width", "28px");
    await expect(removeImage).toHaveCSS("height", "28px");
    await expect(removeImage).toHaveCSS("border-radius", "8px");
    await page.screenshot({
      path: testInfo.outputPath("composer-image-remove.png"),
    });
    await removeImage.click();
    await expect(
      page.getByRole("button", { name: "Select image" })
    ).toHaveCount(0);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  for (const outcome of ["ready", "failed"] as const) {
    test(`waits for image validation and handles ${outcome} without posting early`, async ({
      page,
      baseURL,
    }) => {
      let uploads = 0;
      let polls = 0;
      let status: "processing" | "ready" | "failed" = "processing";
      const error =
        "This image is too large to process. Reduce its dimensions or animation frame count and upload again.";
      await installDropImageUploadFixture(
        page,
        baseURL,
        () => {
          uploads += 1;
        },
        true
      );
      await page.route(
        "**/drop-media/uploads/clipboard-image",
        async (route) => {
          polls += 1;
          await route.fulfill({
            json: {
              media_url: `${getSandboxApiOrigin(baseURL)}/__composer-sandbox/pasted-image.png`,
              mime_type: "image/png",
              media_upload_id: "clipboard-image",
              media_status: status,
              ...(status === "failed" ? { media_error: error } : {}),
            },
          });
        }
      );
      await gotoSandboxWave(page);
      await showDropActionsIfCollapsed(page);
      const composer = page
        .getByRole("textbox", { name: "Write a message" })
        .last();
      await composer.fill("Keep this image draft");
      await showDropActionsIfCollapsed(page);
      const chooserPromise = page.waitForEvent("filechooser");
      await page
        .getByRole("button", { name: "Attach files", exact: true })
        .or(page.getByRole("button", { name: "Upload", exact: true }))
        .click();
      await (
        await chooserPromise
      ).setFiles({
        name: "selected-image.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64"
        ),
      });
      await expect.poll(() => polls).toBeGreaterThan(0);
      const post = page
        .getByRole("button", { name: "Post", exact: true })
        .last();
      await expect(post).toBeDisabled();
      await expect(
        page.getByRole("status").filter({ hasText: "Processing image" }).last()
      ).toBeVisible();
      await composer.press("Enter");
      status = outcome;
      if (outcome === "failed") {
        await expect(page.getByText(error, { exact: true })).toBeVisible();
        await expect(
          page.getByText("Could not add selected-image.png", { exact: true })
        ).toBeVisible();
      } else {
        await expect(
          page.getByRole("button", { name: "Remove file" }).last()
        ).toBeVisible();
      }
      await expect(post).toBeEnabled();
      await expect(composer).toContainText("Keep this image draft");
      expect(uploads).toBe(1);
      expect(
        (await fetchSandboxRequests(baseURL)).filter(
          (request) =>
            request.method === "POST" && request.path === "/api/drops"
        )
      ).toHaveLength(0);
      await expectNoHorizontalOverflow(page);
      await expectNoUnsafeSandboxMutations(baseURL);
    });
  }

  test("reserves a visible video preview without decoded metadata", async ({
    baseURL,
    page,
  }) => {
    await gotoSandboxWave(page);
    await showDropActionsIfCollapsed(page);

    const fileInput = page.getByLabel("Upload media", { exact: true }).first();
    // Deliberately undecodable: the frame must remain usable even before
    // metadata is available, or when a selected video cannot be decoded.
    await fileInput.setInputFiles({
      name: "composer-video.mp4",
      mimeType: "video/mp4",
      buffer: Buffer.from("undecodable video fixture"),
    });

    const video = page.getByLabel("Video player", { exact: true }).last();
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute("controls", "");
    const bounds = await video.boundingBox();
    expect(bounds?.width).toBeGreaterThan(0);
    expect(bounds?.height).toBeGreaterThan(0);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Remove file" }).last().click();
    await expect(page.getByText("composer-video.mp4")).toBeHidden();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("renders deterministic link preview and keeps composer usable", async ({
    baseURL,
    page,
  }, testInfo) => {
    await gotoSandboxWave(page);

    const previewLink = page
      .getByRole("link", { name: new RegExp(PREVIEW_TITLE) })
      .first();
    await expect(previewLink).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(previewLink).toHaveAttribute("href", PREVIEW_URL);
    await expect(page.getByText(PREVIEW_TITLE).first()).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(page.getByText(PREVIEW_DESCRIPTION).first()).toBeVisible();

    const previewFrame = page
      .getByTestId("link-preview-card-stable-frame")
      .filter({ has: previewLink })
      .first();
    const actions = previewFrame.getByRole("button", {
      name: "Link actions",
      exact: true,
    });
    await actions.focus();
    await expect(actions).toHaveCSS("width", "32px");
    await expect(actions).toHaveCSS("height", "32px");
    await expect(actions).toHaveCSS("border-radius", "8px");
    await page.keyboard.press("Enter");
    await expect(actions).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("button", { name: "Copy link", exact: true }).last()
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open link", exact: true }).last()
    ).toHaveAttribute("href", PREVIEW_URL);
    await page.keyboard.press("Escape");
    await expect(actions).toHaveAttribute("aria-expanded", "false");
    await expect(
      page.getByRole("button", { name: "Copy link", exact: true }).last()
    ).toBeHidden();
    await expect(actions).toBeFocused();

    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    await composer.fill("Checking the local composer without sending.");
    await expect(
      page.getByRole("button", { name: "Post" }).last()
    ).toBeEnabled();
    if (!testInfo.project.use.hasTouch) await previewLink.hover();
    await page.screenshot({
      path: testInfo.outputPath("link-preview-actions.png"),
    });
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("collapses a single reply thread and restores it inline", async ({
    baseURL,
    page,
  }, testInfo) => {
    const isMobile = Boolean(testInfo.project.use.isMobile);
    const { payload, sourceDrop } = await loadSandboxDropFixture(page, baseURL);
    const root = { id: String(sourceDrop["id"]), serial_no: 1 };
    const directReply = {
      ...sourceDrop,
      id: "00000000-0000-4000-8000-000000000546",
      serial_no: 2,
      content: "Direct thread reply",
      reply_to_drop: root,
    };
    const nestedReply = {
      ...sourceDrop,
      id: "00000000-0000-4000-8000-000000000547",
      serial_no: 3,
      content: "Nested thread reply",
      reply_to_drop: { id: directReply.id, serial_no: 2 },
    };
    // Both action menus read memberships. The sandbox has no curations.
    await page.route(`**/api/drops/${root.id}/curations`, async (route) => {
      await route.fulfill({ json: [] });
    });
    let collapsed = false;
    await page.route(
      `**/api/drops/${root.id}/collapse-replies`,
      async (route) => {
        expect(route.request().method()).toBe("POST");
        const body = route.request().postDataJSON() as {
          collapse_replies: boolean;
        };
        expect(body.collapse_replies).toBe(!collapsed);
        collapsed = body.collapse_replies;
        await route.fulfill({
          json: {
            id: root.id,
            collapse_replies: collapsed,
            reply_placement_has_replies: true,
          },
        });
      }
    );
    await page.route(
      `**/api/v2/waves/${SANDBOX_WAVE_ID}/drops**`,
      async (route) => {
        const params = new URL(route.request().url()).searchParams;
        const hideReplies =
          collapsed && params.get("respect_drop_reply_collapse") === "true";
        await route.fulfill({
          json: {
            ...payload,
            drops: [
              {
                ...sourceDrop,
                collapse_replies: collapsed,
                replies_count: collapsed ? 2 : 0,
              },
              ...(hideReplies ? [] : [directReply, nestedReply]),
            ],
          },
        });
      }
    );
    await page.route("**/api/v2/drops?**", async (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (params.get("parent_drop_id") !== root.id) {
        await route.fallback();
        return;
      }
      await route.fulfill({
        json: {
          count: 2,
          page: 1,
          next: false,
          data: [nestedReply, directReply].map((reply) => ({
            ...reply,
            collapsed_reply_thread: root,
          })),
        },
      });
    });
    await gotoSandboxWave(page);
    const inlineReply = page.getByText("Nested thread reply", { exact: true });
    await expect(inlineReply).toBeVisible();
    const selectReplyPlacement = async (label: string) => {
      const rootRow = page
        .getByRole("main")
        .locator('[data-serial-no="1"]')
        .first();
      if (isMobile) {
        await rootRow.tap({ trial: true });
        const box = await rootRow.boundingBox();
        if (!box)
          throw new Error("The top-level drop is outside the viewport.");
        const session = await page.context().newCDPSession(page);
        try {
          await session.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: box.x + 24, y: box.y + 18 }],
          });
          const action = page
            .getByRole("dialog")
            .getByRole("button", { name: label, exact: true });
          await expect(action).toBeVisible();
          await session.send("Input.dispatchTouchEvent", {
            type: "touchCancel",
            touchPoints: [],
          });
          await action.tap();
        } finally {
          await session.detach();
        }
        return;
      }
      await rootRow.hover();
      const trigger = rootRow.getByRole("button", { name: "More actions" });
      await trigger.click();
      await page
        .getByRole("menu")
        .getByRole("button", { name: label, exact: true })
        .click();
    };

    await selectReplyPlacement("Collapse replies");
    await expect(inlineReply).toHaveCount(0);
    const showReplies = page.getByRole("button", { name: "Show 2 replies" });
    if (isMobile) await showReplies.tap();
    else await showReplies.press("Enter");
    const thread = page.getByRole("list", { name: "Replies to this drop" });
    await expect(
      thread.getByText("Direct thread reply", { exact: true })
    ).toBeVisible();
    await expect(
      thread.getByText("Nested thread reply", { exact: true })
    ).toBeVisible();

    await selectReplyPlacement("Show replies inline");
    await expect(thread).toHaveCount(0);
    await expect(inlineReply).toBeVisible();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("opens an older nested reply link and scrolls to its distinct highlight", async ({
    baseURL,
    page,
  }) => {
    const { payload, sourceDrop } = await loadSandboxDropFixture(page, baseURL);
    const root = { id: String(sourceDrop["id"]), serial_no: 1 };
    const makeReply = (serialNo: number, content: string) => ({
      ...sourceDrop,
      id: `00000000-0000-4000-8000-${String(serialNo).padStart(12, "0")}`,
      serial_no: serialNo,
      content,
      reply_to_drop: root,
      collapsed_reply_thread: root,
    });
    const earlierReplies = Array.from({ length: 24 }, (_, index) =>
      makeReply(index + 2, `Earlier thread reply ${index + 1}`)
    );
    const directReply = earlierReplies.at(-1)!;
    const target = {
      ...makeReply(26, "Exact linked reply"),
      reply_to_drop: { id: directReply.id, serial_no: directReply.serial_no },
    };
    const newerReplies = Array.from({ length: 55 }, (_, index) =>
      makeReply(index + 27, `Newer thread reply ${index + 1}`)
    )
      .slice(0, 26)
      .reverse();

    await page.route(`**/api/v2/waves/${SANDBOX_WAVE_ID}/drops**`, (route) =>
      route.fulfill({
        json: {
          ...payload,
          drops: [{ ...sourceDrop, collapse_replies: true, replies_count: 80 }],
        },
      })
    );
    await page.route("**/api/v2/drops?**", async (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (params.get("serial_nos") === String(target.serial_no)) {
        await route.fulfill({
          json: {
            page: 1,
            next: false,
            data: [{ ...target, wave: payload.wave }],
          },
        });
      } else {
        await route.fallback();
      }
    });
    await page.route(`**/api/v2/drops/${root.id}/replies?**`, async (route) => {
      const params = new URL(route.request().url()).searchParams;
      expect(params.get("serial_no_limit")).toBe(String(target.serial_no));
      const drops =
        params.get("search_strategy") === "FIND_NEWER"
          ? newerReplies
          : [...newerReplies, target, ...earlierReplies.toReversed()];
      await route.fulfill({ json: { ...payload, drops } });
    });

    await installExternalDataFixtures(page);
    await installOpenGraphFixture(page);
    await page.goto(`/waves/${SANDBOX_WAVE_ID}?serialNo=${target.serial_no}`, {
      waitUntil: "domcontentloaded",
    });
    const thread = page.getByRole("list", { name: "Replies to this drop" });
    const linked = thread.getByText("Exact linked reply", { exact: true });
    await expect(linked).toBeInViewport({ ratio: 0.9 });
    const emphasis = page
      .getByRole("list", { name: "Replies to this drop" })
      .locator('[class*="tw-bg-[#263d68]"]');
    await expect(emphasis).toHaveCount(1);
    await expect(emphasis.getByText("Exact linked reply")).toBeVisible();
    const contextHighlight = page
      .getByRole("main")
      .locator('[class*="tw-bg-[#25263f]"]');
    await expect(contextHighlight).toHaveCount(1);
    await expect(contextHighlight.getByRole("list")).toHaveCount(0);
    await page.getByRole("button", { name: "Show newer replies" }).click();
    await expect(
      thread.getByText("Newer thread reply 1", { exact: true })
    ).toBeVisible();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("renders deterministic link preview and keeps composer usable after expanding the latest long drop in place", async ({
    baseURL,
    page,
    hasTouch,
  }) => {
    // Load the fixture before navigation; a route may still be in flight
    // when Playwright disposes the page's request context at test teardown.
    const { payload, sourceDrop } = await loadSandboxDropFixture(page, baseURL);
    await page.route(
      `**/api/v2/waves/${SANDBOX_WAVE_ID}/drops**`,
      async (route) => {
        await route.fulfill({
          json: {
            ...payload,
            drops: [
              { ...sourceDrop, content: "Earlier chat drop." },
              {
                ...sourceDrop,
                id: "00000000-0000-4000-8000-000000000546",
                serial_no: 2,
                created_at: Number(sourceDrop["created_at"] ?? 0) + 1,
                content: `${LONG_DROP_READING_CONTENT}\n\n${PREVIEW_URL}`,
              },
            ],
          },
        });
      }
    );
    await gotoSandboxWave(page);

    const longDrop = page
      .getByText(LONG_DROP_PREVIEW_PARAGRAPH, { exact: true })
      .locator('xpath=ancestor::*[@data-serial-no="2"][1]');
    const previewParagraph = longDrop.getByText(LONG_DROP_PREVIEW_PARAGRAPH, {
      exact: true,
    });
    const continuation = page.getByText(LONG_DROP_CONTINUATION, {
      exact: true,
    });
    await expect(longDrop).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(longDrop).not.toContainText(LONG_DROP_END_MARKER);
    await expect(continuation).toHaveCount(0);

    const showMore = longDrop.getByRole("button", { name: "Show more" });
    await expect(showMore).toHaveAttribute("aria-expanded", "false");
    const controlledContentId = await showMore.getAttribute("aria-controls");
    expect(controlledContentId).toBeTruthy();

    const scrollContainer = page
      .getByRole("main")
      .locator("[data-wave-drops-scroll-container]")
      .first();
    await expect
      .poll(() => scrollContainer.evaluate((node) => node.scrollTop))
      .toBe(0);

    await expect(showMore).toBeInViewport({ ratio: 1 });
    await expect(previewParagraph).toBeInViewport({ ratio: 1 });
    const originalTop = await screenTop(previewParagraph);
    if (hasTouch) await showMore.tap();
    else await showMore.click();

    const showLess = longDrop.getByRole("button", { name: "Show less" });
    await expect(showLess).toHaveAttribute("aria-expanded", "true");
    await expect(longDrop).toContainText(LONG_DROP_END_MARKER);
    await expectSameScreenPosition(previewParagraph, originalTop);
    await expect
      .poll(() => screenTop(continuation))
      .toBeGreaterThan(originalTop);
    await expect(longDrop.getByText(PREVIEW_TITLE)).toBeVisible();
    await expectSameScreenPosition(previewParagraph, originalTop);

    if (hasTouch) await showLess.tap();
    else await showLess.click();
    await expect(longDrop).not.toContainText(LONG_DROP_END_MARKER);
    const collapsedToggle = longDrop.getByRole("button", {
      name: "Show more",
    });
    await expect(collapsedToggle).toBeInViewport({ ratio: 1 });
    await expectComposerUsableAfterReading(page);
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("renders deterministic link preview and keeps composer usable after expanding an older long drop in place", async ({
    baseURL,
    page,
  }) => {
    const { payload, sourceDrop } = await loadSandboxDropFixture(page, baseURL);
    const drops = Array.from({ length: 40 }, (_, index) => ({
      ...sourceDrop,
      id: `00000000-0000-4000-8000-${String(600 + index).padStart(12, "0")}`,
      serial_no: index + 1,
      created_at: Number(sourceDrop["created_at"] ?? 0) + index * 60_000,
      content:
        index === 19
          ? `${LONG_DROP_READING_CONTENT}\n\nhttps://example.com/delayed-long-drop`
          : `Surrounding history message ${index + 1}.`,
    }));
    await page.route(
      `**/api/v2/waves/${SANDBOX_WAVE_ID}/drops**`,
      async (route) => route.fulfill({ json: { ...payload, drops } })
    );
    await gotoSandboxWave(page);

    const longDrop = page
      .getByText(LONG_DROP_PREVIEW_PARAGRAPH, { exact: true })
      .locator('xpath=ancestor::*[@data-serial-no="20"][1]');
    const previewParagraph = longDrop.getByText(LONG_DROP_PREVIEW_PARAGRAPH, {
      exact: true,
    });
    const scrollContainer = page
      .getByRole("main")
      .locator("[data-wave-drops-scroll-container]")
      .first();
    const showMore = longDrop.getByRole("button", { name: "Show more" });
    await focusCenteredWaveToggle(showMore);
    await expect
      .poll(() => scrollContainer.evaluate((node) => node.scrollTop))
      .toBeLessThan(-100);
    await expect(previewParagraph).toBeInViewport({ ratio: 1 });
    const previewTop = await screenTop(previewParagraph);

    let releasePreview = () => {};
    const previewReady = new Promise<void>((resolve) => {
      releasePreview = resolve;
    });
    await page.route("**/api/open-graph**", async (route) => {
      await previewReady;
      if (route.request().method() === "POST")
        await fulfillOpenGraphBatch(route);
      else
        await route.fulfill({
          json: previewFor("https://example.com/delayed-long-drop"),
        });
    });
    try {
      await showMore.press("Enter");
      const showLess = longDrop.getByRole("button", { name: "Show less" });
      await expect(longDrop).toContainText(LONG_DROP_END_MARKER);
      await expect(getFocusedDisclosureElement(longDrop)).toBeInViewport();
      await expectSameScreenPosition(previewParagraph, previewTop);

      releasePreview();
      await expect(longDrop.getByText(PREVIEW_TITLE)).toBeVisible();
      await expectSameScreenPosition(previewParagraph, previewTop);

      await focusCenteredWaveToggle(showLess);
      const expandedToggleTop = await screenTop(showLess);
      await showLess.press("Space");
      await expect(longDrop).not.toContainText(LONG_DROP_END_MARKER);
      await expect(showMore).toBeFocused();
      await expectSameScreenPosition(showMore, expandedToggleTop);
      await expectComposerUsableAfterReading(page);
      await expectNoHorizontalOverflow(page);
      await expectNoUnsafeSandboxMutations(baseURL);
    } finally {
      releasePreview();
    }
  });

  test("preserves lists links and paragraphs in long chat posts", async ({
    baseURL,
    page,
  }) => {
    const response = await page.request.get(
      `${getSandboxApiOrigin(baseURL)}/api/v2/waves/${SANDBOX_WAVE_ID}/drops`
    );
    expect(response.ok()).toBe(true);
    const payload = (await response.json()) as {
      drops: Array<Record<string, unknown>>;
    };
    const sourceDrop = payload.drops[0];
    if (!sourceDrop) throw new Error("Expected a source drop in the sandbox.");

    const items = Array.from(
      { length: 16 },
      (_, index) =>
        `- [Task ${index + 1}](https://example.com/task-${index + 1}): Preserve the authored list structure and readable formatting in this detailed status update.`
    );
    const content = [
      "## Long formatted update",
      "",
      "Completed work remains a separate paragraph.",
      "",
      ...items.slice(0, 8),
      "",
      "Ongoing work remains a separate paragraph.",
      "",
      ...items.slice(8),
      "",
      "End of the complete formatted update.",
    ].join("\n");
    await page.route(
      `**/api/v2/waves/${SANDBOX_WAVE_ID}/drops**`,
      async (route) =>
        route.fulfill({
          json: {
            ...payload,
            drops: [{ ...sourceDrop, content, hide_link_preview: true }],
          },
        })
    );
    await gotoSandboxWave(page);

    const post = page
      .getByRole("heading", { name: "Long formatted update", exact: true })
      .locator("xpath=ancestor::*[@data-serial-no][1]");
    await expect(post).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    const toggle = post.getByRole("button", { name: "Show more", exact: true });
    await expect(post.getByRole("list")).toHaveCount(1);
    await expect(post.getByRole("listitem").first()).toContainText("Task 1");
    await expect(
      post.getByRole("link", { name: "Task 1", exact: true })
    ).toHaveAttribute("href", "https://example.com/task-1");
    await expect(
      post
        .getByRole("paragraph")
        .filter({ hasText: "Completed work remains a separate paragraph." })
    ).toHaveText("Completed work remains a separate paragraph.");
    await expect(
      post.getByRole("link", { name: "Task 16", exact: true })
    ).toHaveCount(0);
    await page.screenshot({
      path: test.info().outputPath("formatted-collapsed.png"),
    });
    await toggle.click();
    await expect(post.getByRole("list")).toHaveCount(2);
    await expect(post.getByRole("listitem")).toHaveCount(16);
    await expect(
      post.getByRole("link", { name: "Task 1", exact: true })
    ).toHaveAttribute("href", "https://example.com/task-1");
    for (const paragraph of [
      "Completed work remains a separate paragraph.",
      "Ongoing work remains a separate paragraph.",
      "End of the complete formatted update.",
    ]) {
      const matchingParagraph = post
        .getByRole("paragraph")
        .filter({ hasText: paragraph });
      await expect(matchingParagraph).toHaveCount(1);
      await expect(matchingParagraph).toHaveText(paragraph);
    }
    await page.screenshot({
      path: test.info().outputPath("formatted-expanded.png"),
    });
    await post.getByRole("button", { name: "Show less", exact: true }).click();
    await expect(post.getByRole("list")).toHaveCount(1);
    await expect(
      post.getByRole("link", { name: "Task 1", exact: true })
    ).toHaveAttribute("href", "https://example.com/task-1");
    await expect(
      post.getByRole("link", { name: "Task 16", exact: true })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("restores an in-progress chat draft across a full reload", async ({
    baseURL,
    page,
  }) => {
    await gotoSandboxWave(page);

    const draftText = "Draft that must survive the new-version reload.";
    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    await composer.fill(draftText);
    // The draft autosave is debounced (400ms); wait for it to persist.
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            Object.keys(globalThis.sessionStorage).some((key) =>
              key.startsWith("wave-draft:v1:")
            )
          ),
        {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
          message: "Expected the chat draft to be persisted before reloading.",
        }
      )
      .toBe(true);

    // Simulate the new-version toast's full reload.
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await dismissNextDevTools(page);

    const restoredComposer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    await expect(restoredComposer).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(restoredComposer).toContainText(draftText, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });

    // Sending must still be possible, and the restore itself must not have
    // produced any mutation.
    await expect(
      page.getByRole("button", { name: "Post" }).last()
    ).toBeEnabled();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps the composer in the visual viewport after resizing and desktop pinch zoom", async ({
    page,
  }, testInfo) => {
    await gotoSandboxWave(page);
    const editor = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    const post = page.getByRole("button", { name: "Post", exact: true }).last();
    const expectComposerFits = async () => {
      for (const control of [editor, post]) {
        await expect(control).toBeVisible();
        await expect
          .poll(() =>
            control.evaluate((element) => {
              const viewport = globalThis.visualViewport!;
              const rect = element.getBoundingClientRect();
              return (
                rect.top >= viewport.offsetTop - 1 &&
                rect.bottom <= viewport.height + viewport.offsetTop + 1
              );
            })
          )
          .toBe(true);
      }
    };
    const size = page.viewportSize()!;
    await page.setViewportSize({ ...size, height: size.height - 96 });
    await expectComposerFits();
    await page.setViewportSize(size);
    await expectComposerFits();

    // Only Chromium exposes pinch zoom through the DevTools protocol.
    if (testInfo.project.name !== "web-desktop-chromium") return;
    const session = await page.context().newCDPSession(page);
    const setScale = async (scale: number) => {
      await session.send("Emulation.setPageScaleFactor", {
        pageScaleFactor: scale,
      });
      await expect
        .poll(() => page.evaluate(() => globalThis.visualViewport?.scale))
        .toBeCloseTo(scale);
    };
    const expectWaveFits = async () => {
      await expectComposerFits();
      await expect
        .poll(() =>
          page
            .getByRole("main")
            .locator("#waves-content")
            .evaluate((element) => {
              const viewport = globalThis.visualViewport!;
              return Math.abs(
                element.getBoundingClientRect().bottom -
                  viewport.height -
                  viewport.offsetTop
              );
            })
        )
        .toBeLessThan(1);
    };
    await setScale(1.15);
    await expectWaveFits();
    // The fixed navigation rail spans the layout viewport. Bringing its
    // bottom into view pans the zoomed browser without scrolling the chat.
    await page
      .getByRole("group", { name: "Primary sidebar", exact: true })
      .evaluate((rail) =>
        rail.scrollIntoView({ block: "end", behavior: "instant" })
      );
    await expect
      .poll(() => page.evaluate(() => globalThis.visualViewport?.offsetTop))
      .toBeGreaterThan(0);
    await expectWaveFits();
    await setScale(1);
    await expectWaveFits();
  });

  test("keeps the ordinary chat composer within the viewport", async ({
    baseURL,
    page,
  }, testInfo) => {
    await gotoSandboxWave(page);

    const sendButton = page
      .getByRole("button", { name: "Post", exact: true })
      .last();
    await expect(sendButton).toBeDisabled();
    await expect(sendButton).toHaveCSS("background-color", "rgb(38, 39, 43)");
    await expect(sendButton).toHaveCSS("color", "rgb(132, 132, 144)");

    const isIosSurface = testInfo.project.name === "capacitor-ios-sim";
    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    const wrapper = composer.locator(
      "xpath=ancestor::div[contains(@class, 'tw-sticky') and contains(@class, 'tw-overflow-y-auto')][1]"
    );

    await expect(wrapper).toHaveAttribute(
      "class",
      isIosSurface ? /--layout-viewport-height/ : /100vh/
    );
    const maxHeightBeforeKeyboardInset = await wrapper.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).maxHeight)
    );

    await page.evaluate(() => {
      document.documentElement.style.setProperty(
        "--native-keyboard-inset-bottom",
        "180px"
      );
    });
    await composer.fill("Ordinary chat composer layout check.");

    const readWrapperMaxHeight = () =>
      wrapper.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).maxHeight)
      );
    if (isIosSurface) {
      await expect
        .poll(readWrapperMaxHeight)
        .toBeLessThan(maxHeightBeforeKeyboardInset);
    } else {
      await expect
        .poll(readWrapperMaxHeight)
        .toBe(maxHeightBeforeKeyboardInset);
    }
    const composerBounds = await composer.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        top: rect.top,
        viewportHeight: window.innerHeight,
      };
    });
    expect(composerBounds.top).toBeGreaterThanOrEqual(0);
    expect(composerBounds.bottom).toBeLessThanOrEqual(
      composerBounds.viewportHeight
    );
    await expect(sendButton).toBeEnabled();
    await expect(sendButton).toHaveCSS("background-color", "rgb(63, 105, 252)");
    await expect(sendButton).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(sendButton).toHaveText("");
    const sendIcon = page
      .getByRole("button", { name: "Post", exact: true })
      .last()
      .locator("svg");
    await expect(sendIcon).toBeVisible();
    await expect(sendIcon).toHaveAttribute("fill", "none");
    const sendBounds = await sendButton.boundingBox();
    expect(sendBounds?.width).toBe(40);
    expect(sendBounds?.height).toBe(40);
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("uses flat browser action buttons with rounded-square hover backgrounds and tooltips", async ({
    baseURL,
    page,
  }, testInfo) => {
    // Mobile keeps the collapsed plus-button tray; hover assertions apply only to desktop.
    test.skip(
      Boolean(testInfo.project.use.isMobile),
      "Expanded browser actions only"
    );
    await gotoSandboxWave(page);
    await showDropActionsIfCollapsed(page);
    const actions = [
      {
        button: page.getByRole("button", { name: "Attach files" }),
        label: "Attach files",
      },
      {
        button: page.getByRole("button", { name: "Add GIF" }),
        label: "Add GIF",
      },
      {
        button: page.getByRole("button", { name: "Add poll", exact: true }),
        label: "Add poll",
      },
      {
        button: page.getByRole("button", { name: "Break into storm" }),
        label: "Break into storm",
      },
    ];
    for (const { button, label } of actions) {
      await page.mouse.move(0, 0);
      await expect(button).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      const shape = await button.evaluate((element) => {
        const iconBounds = element
          .querySelector("svg")
          ?.getBoundingClientRect();
        return {
          radius: Number.parseFloat(getComputedStyle(element).borderRadius),
          width: element.getBoundingClientRect().width,
          height: element.getBoundingClientRect().height,
          iconWidth: iconBounds?.width,
          iconHeight: iconBounds?.height,
        };
      });
      expect(shape.width).toBe(36);
      expect(shape.height).toBe(36);
      expect(shape.iconWidth).toBe(18);
      expect(shape.iconHeight).toBe(18);
      expect(shape.radius).toBeGreaterThan(0);
      expect(shape.radius).toBeLessThan(shape.width / 2);
      await button.hover();
      await expect(button).not.toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
      await expect(
        page.getByRole("tooltip", { name: label, exact: true })
      ).toBeVisible();
    }
    for (let index = 1; index < actions.length; index++) {
      const previous = await actions[index - 1]!.button.boundingBox();
      const current = await actions[index]!.button.boundingBox();
      expect(previous).not.toBeNull();
      expect(current).not.toBeNull();
      expect(current!.x - (previous!.x + previous!.width)).toBeCloseTo(0, 1);
    }
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("moves the app chat composer down without an upward jump when closing the keyboard", async ({
    baseURL,
    page,
  }, testInfo) => {
    // Only this project installs the iOS shell whose keyboard inset animates here.
    test.skip(
      testInfo.project.name !== "capacitor-ios-sim",
      "The iOS keyboard layout requires the Capacitor iOS simulation"
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await gotoSandboxWave(page);
    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    const positions = await composer.evaluate(async (element) => {
      const root = document.documentElement;
      // Publish the same geometry as the native keyboard hook. This checks
      // browser layout; native keyboard synchronization is verified separately.
      root.style.setProperty(
        "--native-keyboard-layout-transition-duration",
        "0ms"
      );
      root.style.setProperty(
        "--native-keyboard-layout-transition-easing",
        "cubic-bezier(0.1, 0.8, 0.2, 1)"
      );
      root.style.setProperty("--native-keyboard-inset-bottom", "180px");
      root.dataset["nativeKeyboardVisible"] = "true";
      const positions = [element.getBoundingClientRect().bottom];
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve())
      );
      root.style.setProperty(
        "--native-keyboard-layout-transition-duration",
        "250ms"
      );
      root.style.setProperty("--native-keyboard-inset-bottom", "0px");
      delete root.dataset["nativeKeyboardVisible"];
      positions.push(element.getBoundingClientRect().bottom);
      const started = performance.now();
      while (performance.now() - started < 350) {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
        );
        positions.push(element.getBoundingClientRect().bottom);
      }
      return positions;
    });
    for (let i = 1; i < positions.length; i += 1) {
      expect(positions[i]!).toBeGreaterThanOrEqual(positions[i - 1]! - 1);
    }
    expect(positions.at(-1)! - positions[0]!).toBeGreaterThan(100);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps desktop keyboard focus after sending two messages with Enter", async ({
    baseURL,
    page,
  }, testInfo) => {
    // Desktop Enter submits; mobile uses Send, whose dismissal is covered below.
    test.skip(Boolean(testInfo.project.use.isMobile), "Desktop Enter shortcut");
    await gotoSandboxWave(page);
    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    await composer.fill(SANDBOX_CHAT_DROP_CONTENT);
    await expect(
      page.getByRole("button", { name: "Post" }).last()
    ).toBeEnabled();
    await composer.press("Enter");

    await expect(
      page.getByRole("main").locator('[data-serial-no="2"]')
    ).toContainText(SANDBOX_CHAT_DROP_CONTENT);
    await expect(composer).toHaveText("");
    await expect(composer).toBeFocused();
    await expectNoUnsafeSandboxMutations(baseURL);

    // The second send skips the guidelines check. The sandbox allows one
    // post per reset. Use the keyboard directly so a click cannot restore focus.
    await resetSandboxRequests(baseURL);
    await page.keyboard.type(SANDBOX_CHAT_DROP_CONTENT);
    await expect(composer).toHaveText(SANDBOX_CHAT_DROP_CONTENT);
    await page.keyboard.press("Enter");
    await expect(composer).toHaveText("");
    await expect(composer).toBeFocused();
    await page.keyboard.type("The next message starts without clicking.");
    await expect(composer).toHaveText(
      "The next message starts without clicking."
    );
    const sentMessages = (await fetchSandboxRequests(baseURL)).filter(
      (request) => request.method === "POST" && request.path === "/api/drops"
    );
    expect(sentMessages).toHaveLength(1);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("submits one exact-shape synthetic chat drop without uploads", async ({
    baseURL,
    page,
  }, testInfo) => {
    await gotoSandboxWave(page);

    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    await composer.fill(SANDBOX_CHAT_DROP_CONTENT);
    await expect(
      page.getByRole("button", { name: "Post" }).last()
    ).toBeEnabled();

    // Inside the covered band (1280-1455px wide, right sidebar closed) the
    // quick-DM launcher yields to the docked composer
    // (WaveComposerDockVisibility): pointer-inert (keyboard/screen-reader
    // reachable) so the real pointer click below must land on Post. The
    // desktop project's 1280x720 viewport sits in that band; mobile projects
    // never render the launcher.
    const viewportWidth = page.viewportSize()?.width ?? 0;
    if (viewportWidth >= 1280 && viewportWidth <= 1455) {
      await expect(
        page.getByRole("button", { name: /Open quick direct messages/ })
      ).toHaveCSS("pointer-events", "none", {
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      });
    }
    const postButton = page.getByRole("button", { name: "Post" }).last();
    if (testInfo.project.use.isMobile) {
      await postButton.tap();
    } else {
      await postButton.click();
    }

    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL))
            .filter(
              (request) =>
                request.method === "POST" && request.path === "/api/drops"
            )
            .map((request) => request.kind),
        {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
          message: "Expected exactly one chat submit to reach the mock API.",
        }
      )
      .toEqual(["allowed-sandbox-mutation"]);

    const dropRequests = (await fetchSandboxRequests(baseURL)).filter(
      (request) => request.method === "POST" && request.path === "/api/drops"
    );
    expect(dropRequests).toHaveLength(1);
    expect(dropRequests[0]).toMatchObject({
      kind: "allowed-sandbox-mutation",
      body: expect.objectContaining({
        wave_id: SANDBOX_WAVE_ID,
        // Makes a retried create return the first drop instead of a second.
        client_drop_id: expect.stringMatching(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
        ),
        drop_type: "CHAT",
        content: SANDBOX_CHAT_DROP_CONTENT,
        part_count: 1,
        media_count: 0,
        has_attachments: false,
        referenced_nfts_count: 0,
        mentioned_users_count: 0,
        mentioned_groups_count: 0,
        mentioned_waves_count: 0,
        metadata_count: 0,
        signature: null,
        is_safe_signature: false,
        signer_address: expect.stringMatching(
          new RegExp(`^${SANDBOX_WALLET}$`, "i")
        ),
      }),
    });

    // Optimistic drops use timestamp serials; serial 2 is the mock server drop.
    const submittedDrop = page.locator('[data-serial-no="2"]');
    await expect(submittedDrop).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(submittedDrop).toContainText(SANDBOX_CHAT_DROP_CONTENT);
    await expect(composer).toHaveText("");
    if (testInfo.project.use.isMobile) {
      await expect(composer).not.toBeFocused();
    }
    // Explicitly focus to test undo; sending must not reopen the keyboard.
    await composer.focus();
    // Sending ends this draft's undo history; Undo must not revive a sent post.
    await composer.press("ControlOrMeta+z");
    await expect(composer).toHaveText("");

    const requests = await fetchSandboxRequests(baseURL);
    expect(
      requests.some((request) => request.path.startsWith("/api/drop-media"))
    ).toBe(false);
    expect(
      requests.some((request) => request.path.startsWith("/api/attachments"))
    ).toBe(false);
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("confirms the all mention audience before posting and preserves cancelled drafts", async ({
    baseURL,
    page,
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.route(
      `**/v2/waves/${SANDBOX_WAVE_ID}/mention-search?**`,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: "[]",
        });
      }
    );
    let countRequests = 0;
    await page.route(
      `**/v2/waves/${SANDBOX_WAVE_ID}/all-mention-count`,
      async (route) => {
        countRequests += 1;
        if (countRequests === 1) {
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ message: "Temporarily unavailable" }),
          });
        } else {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({ count: 1234 }),
          });
        }
      }
    );
    await gotoSandboxWave(page);
    await resetSandboxRequests(baseURL);
    const composer = page
      .getByRole("textbox", { name: /^Write a(?: chat)? message$/ })
      .last();
    const post = page.getByRole("button", { name: "Post", exact: true }).last();
    await composer.fill("A wave announcement @all");
    await post.click();
    const dialog = page.getByRole("dialog", {
      name: "Notify people with @all?",
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Couldn't count the people");
    await page.screenshot({
      path: testInfo.outputPath("all-mention-error.png"),
    });
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect(dialog).toContainText("will notify 1,234 people");
    await expect(
      dialog.getByRole("button", { name: "Send with @all" })
    ).toBeEnabled();
    expect(
      (await fetchSandboxRequests(baseURL)).filter(
        (r) => r.method === "POST" && r.path === "/api/drops"
      )
    ).toEqual([]);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("all-mention-confirmation.png"),
    });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(composer).toContainText("A wave announcement @all");
    await post.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Keep editing" }).click();
    await expect(composer).toContainText("A wave announcement @all");
    await post.click();
    await expect(dialog).toContainText("will notify 1,234 people");
    await dialog.getByRole("button", { name: "Send with @all" }).click();
    await expect(dialog).toBeHidden();
    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL)).filter(
            (r) => r.method === "POST" && r.path === "/api/drops"
          ).length
      )
      .toBe(1);
    expect(pageErrors).toEqual([]);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("gates a first chat message with scroll-contained guidelines", async ({
    baseURL,
    page,
  }) => {
    await enableSandboxWaveGuidelines(baseURL);
    await gotoSandboxWave(page);

    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    const postButton = page.getByRole("button", { name: "Post" }).last();
    await composer.fill(SANDBOX_CHAT_DROP_CONTENT);
    await postButton.click();

    const dialog = page.getByRole("dialog", { name: "Wave guidelines" });
    await expect(dialog).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(dialog).toContainText(SANDBOX_GUIDELINES_FIRST_LINE);
    await expect(page.getByRole("button", { name: "Decline" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Agree" })).toBeVisible();

    const dropRequestsBeforeDecision = (
      await fetchSandboxRequests(baseURL)
    ).filter(
      (request) => request.method === "POST" && request.path === "/api/drops"
    );
    expect(dropRequestsBeforeDecision).toEqual([]);

    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    const panelBounds = await page
      .getByTestId("wave-guidelines-panel")
      .boundingBox();
    expect(panelBounds).not.toBeNull();
    expect(panelBounds!.x).toBeGreaterThanOrEqual(0);
    expect(panelBounds!.y).toBeGreaterThanOrEqual(0);
    expect(panelBounds!.x + panelBounds!.width).toBeLessThanOrEqual(
      viewport!.width
    );
    expect(panelBounds!.y + panelBounds!.height).toBeLessThanOrEqual(
      viewport!.height
    );

    const scroller = page.getByTestId("wave-guidelines-scroller");
    const scrollMetrics = await scroller.evaluate((element) => ({
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }));
    expect(scrollMetrics.scrollHeight).toBeGreaterThan(
      scrollMetrics.clientHeight
    );
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Decline" }).click();
    await expect(dialog).toBeHidden();
    await expect(composer).toContainText(SANDBOX_CHAT_DROP_CONTENT);
    expect(
      (await fetchSandboxRequests(baseURL)).filter(
        (request) => request.method === "POST" && request.path === "/api/drops"
      )
    ).toEqual([]);

    await postButton.click();
    await expect(dialog).toBeVisible();
    await page.getByRole("button", { name: "Agree" }).click();

    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL)).filter(
            (request) =>
              request.method === "POST" && request.path === "/api/drops"
          ).length,
        {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
          message: "Expected Agree to release the pending chat submission.",
        }
      )
      .toBe(1);
    await expect(dialog).toBeHidden();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps the poll composer usable and submits its exact shape", async ({
    baseURL,
    isMobile,
    page,
  }, testInfo) => {
    await resetSandboxRequests(baseURL);
    await gotoSandboxWave(page);
    await showDropActionsIfCollapsed(page);

    const addPoll = page.getByRole("button", {
      name: isMobile ? "Poll" : "Add poll",
      exact: true,
    });
    await addPoll.click();

    const poll = page.getByTestId("create-drop-poll");
    await expect(poll).toBeVisible();

    const viewportWidth = page.viewportSize()?.width ?? 0;
    const pollMetrics = await poll.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return {
        width: bounds.width,
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
      };
    });
    expect(pollMetrics.width).toBeGreaterThan(
      viewportWidth < 640 ? viewportWidth * 0.6 : 500
    );
    expect(pollMetrics.scrollWidth).toBeLessThanOrEqual(
      pollMetrics.clientWidth + 1
    );

    await poll.getByRole("button", { name: "Remove poll" }).click();
    await expect(poll).toBeHidden();
    await showDropActionsIfCollapsed(page);
    await addPoll.click();
    await expect(poll).toBeVisible();

    const firstOption = page.getByRole("textbox", { name: "Poll option 1" });
    const secondOption = page.getByRole("textbox", { name: "Poll option 2" });
    await firstOption.fill(SANDBOX_FIRST_POLL_OPTION);
    await secondOption.fill(SANDBOX_SECOND_POLL_OPTION);
    await expect(firstOption).toHaveValue(SANDBOX_FIRST_POLL_OPTION);
    expect((await firstOption.boundingBox())?.width ?? 0).toBeGreaterThan(140);

    const multipleButton = page.getByRole("button", { name: "Multiple" });
    for (const button of [
      page.getByRole("button", { name: "Single", exact: true }),
      multipleButton,
    ]) {
      await expect(button).toHaveCSS("font-size", "12px");
      await expect(button).toHaveCSS("height", "24px");
    }
    await multipleButton.click();
    await expect(multipleButton).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Add option" }).click();
    const thirdOption = page.getByRole("textbox", { name: "Poll option 3" });
    await expect(thirdOption).toBeFocused();
    await thirdOption.fill("Temporary third option");
    await page.getByRole("button", { name: "Remove option 3" }).click();
    await expect(thirdOption).toBeHidden();
    await expect(secondOption).toBeFocused();

    const closingTime = page.locator('input[type="datetime-local"]');
    expect((await closingTime.boundingBox())?.width ?? 0).toBeGreaterThan(170);
    await closingTime.click();
    await expect(closingTime).toBeFocused();

    const responderScope = page.getByRole("checkbox", {
      name: "Only people who can chat can respond",
    });
    const anonymous = page.getByRole("checkbox", { name: "Anonymous poll" });
    await page
      .getByText("Only people who can chat can respond", { exact: true })
      .click();
    await page.getByText("Anonymous poll", { exact: true }).click();
    await expect(responderScope).toBeChecked();
    await expect(anonymous).toBeChecked();

    await page
      .getByRole("textbox", { name: "Ask a poll question" })
      .fill(SANDBOX_POLL_QUESTION);

    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("poll-connected-mode.png"),
    });
    const postButton = page.getByRole("button", { name: "Post" }).last();
    await expect(postButton).toBeEnabled();
    await postButton.click();

    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL))
            .filter(
              (request) =>
                request.method === "POST" && request.path === "/api/drops"
            )
            .map((request) => request.kind),
        {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
          message: "Expected exactly one poll submit to reach the mock API.",
        }
      )
      .toEqual(["allowed-sandbox-mutation"]);

    const pollRequests = (await fetchSandboxRequests(baseURL)).filter(
      (request) => request.method === "POST" && request.path === "/api/drops"
    );
    expect(pollRequests).toHaveLength(1);
    expect(pollRequests[0]).toMatchObject({
      kind: "allowed-sandbox-mutation",
      body: expect.objectContaining({
        wave_id: SANDBOX_WAVE_ID,
        drop_type: "CHAT",
        content: SANDBOX_POLL_QUESTION,
        poll: expect.objectContaining({
          options: SANDBOX_POLL_OPTIONS,
          multichoice: true,
          anonymous: true,
          only_droppers_can_respond: true,
          closing_time: expect.any(Number),
        }),
      }),
    });

    const submittedPoll = page.locator('[data-serial-no="2"]');
    await expect(submittedPoll).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(submittedPoll).toContainText(SANDBOX_FIRST_POLL_OPTION);
    await expect(poll).toBeHidden();
    await expectNoUnsafeSandboxMutations(baseURL);
    await resetSandboxRequests(baseURL);
  });

  test("builds, edits, reorders, and posts a storm", async ({
    baseURL,
    page,
  }) => {
    await resetSandboxRequests(baseURL);
    await gotoSandboxWave(page);

    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    await composer.fill(SANDBOX_STORM_INITIAL_PART);
    await showDropActionsIfCollapsed(page);
    await page.getByRole("button", { name: "Break into storm" }).click();

    const stormDraft = page.getByRole("region", { name: "Storm draft" });
    await expect(stormDraft).toBeVisible();
    await expect(stormDraft.getByText("1 part")).toBeVisible();
    await expect(
      stormDraft.getByRole("article", { name: "Part 1" })
    ).toContainText(SANDBOX_STORM_INITIAL_PART);
    await expect(
      page.getByRole("textbox", { name: "Write part 2" })
    ).toBeVisible();

    await page
      .getByRole("textbox", { name: "Write part 2" })
      .fill(SANDBOX_STORM_SECOND_PART);
    await page.getByRole("button", { name: "Add part" }).click();
    await expect(stormDraft.getByText("2 parts")).toBeVisible();

    await stormDraft.getByRole("button", { name: "Edit part 1" }).click();
    const partOneEditor = page.getByRole("textbox", { name: "Write part 1" });
    await expect(partOneEditor).toBeVisible();
    await partOneEditor.fill(SANDBOX_STORM_FIRST_PART);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(
      stormDraft.getByRole("article", { name: "Part 1" })
    ).toContainText(SANDBOX_STORM_FIRST_PART);
    await expect(stormDraft).not.toContainText(SANDBOX_STORM_INITIAL_PART);

    await stormDraft
      .getByRole("button", { name: "Move part 2 earlier" })
      .click();
    await expect(
      stormDraft.getByRole("article", { name: "Part 1" })
    ).toContainText(SANDBOX_STORM_SECOND_PART);
    await expect(
      stormDraft.getByRole("article", { name: "Part 2" })
    ).toContainText(SANDBOX_STORM_FIRST_PART);
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "Post storm" }).click();

    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL))
            .filter(
              (request) =>
                request.method === "POST" && request.path === "/api/drops"
            )
            .map((request) => request.body),
        {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
          message: "Expected the ordered storm to reach the mock API.",
        }
      )
      .toEqual([
        expect.objectContaining({
          part_count: 2,
          part_contents: [SANDBOX_STORM_SECOND_PART, SANDBOX_STORM_FIRST_PART],
        }),
      ]);

    const submittedDrop = page.locator('[data-serial-no="2"]');
    await expect(submittedDrop).toContainText(SANDBOX_STORM_SECOND_PART, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await submittedDrop.getByRole("button", { name: "Next part" }).click();
    await expect(submittedDrop).toContainText(SANDBOX_STORM_FIRST_PART);
    await expectNoUnsafeSandboxMutations(baseURL);

    await resetSandboxRequests(baseURL);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("rejects repeated exact-shape chat drop mutation bodies", async ({
    baseURL,
  }) => {
    await resetSandboxRequests(baseURL);

    const exactBody = buildExactChatDropBody();
    const apiOrigin = getSandboxApiOrigin(baseURL);

    const firstResponse = await fetch(`${apiOrigin}/api/drops`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exactBody),
    });
    expect(firstResponse.status).toBe(200);

    const secondResponse = await fetch(`${apiOrigin}/api/drops`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exactBody),
    });
    expect(secondResponse.status).toBe(409);

    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL))
            .filter(
              (request) =>
                request.method === "POST" && request.path === "/api/drops"
            )
            .map((request) => request.kind),
        {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
          message:
            "Expected the mock API to allow one exact-shape submit only.",
        }
      )
      .toEqual(["allowed-sandbox-mutation", "dangerous-composer-mutation"]);

    await resetSandboxRequests(baseURL);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  for (const key of ["Enter", "Space"]) {
    test(`operates nested quote toggles with ${key} without opening the quoted post`, async ({
      baseURL,
      page,
      hasTouch,
    }) => {
      const parentDropId = "00000000-0000-4000-8000-000000000547";
      const quotedDropId = "00000000-0000-4000-8000-000000000548";
      // Use a wave served by the sandbox so quote navigation can finish.
      const quotedWaveId = "00000000-0000-4000-8000-000000000533";

      const { payload, sourceDrop } = await loadSandboxDropFixture(
        page,
        baseURL
      );
      const quotedDrop = {
        ...sourceDrop,
        id: quotedDropId,
        serial_no: 42,
        content: LONG_DROP_CONTENT,
        parts_count: 1,
        wave: { ...payload.wave, id: quotedWaveId },
      };

      await page.route(
        `**/api/v2/waves/${SANDBOX_WAVE_ID}/drops**`,
        async (route) => {
          await route.fulfill({
            json: {
              ...payload,
              drops: [
                {
                  ...sourceDrop,
                  id: parentDropId,
                  serial_no: 2,
                  content: "Parent quote keyboard fixture",
                  parts_count: 2,
                },
              ],
            },
          });
        }
      );
      await page.route(
        `**/api/v2/drops/${parentDropId}/parts/2`,
        async (route) => {
          await route.fulfill({
            json: {
              part_no: 2,
              content: "Reply containing a long quote",
              media: [],
              attachments: [],
              quoted_drop: { drop_id: quotedDropId, drop_part_id: 1 },
            },
          });
        }
      );
      await page.route("**/api/v2/drops?**", async (route) => {
        const ids = new URL(route.request().url()).searchParams.get("ids");
        if (ids !== quotedDropId) {
          await route.fallback();
          return;
        }
        await route.fulfill({
          json: { data: [quotedDrop], page: 1, next: false },
        });
      });
      await gotoSandboxWave(page);
      await page.getByRole("button", { name: "Next part" }).click();

      const quoteCard = page.getByRole("button", {
        name: /Long timeline detail/,
      });
      const showMore = quoteCard.getByRole("button", {
        name: "Show more",
        exact: true,
      });
      await expect(showMore).toBeVisible();
      await showMore.focus();
      await showMore.press(key);

      const showLess = quoteCard.getByRole("button", {
        name: "Show less",
        exact: true,
      });
      await expect(showLess).toHaveAttribute("aria-expanded", "true");
      await expect(getFocusedDisclosureElement(quoteCard)).toBeInViewport();
      await expect(quoteCard).toContainText(LONG_DROP_END_MARKER);
      await expect(page).toHaveURL(new RegExp(`/waves/${SANDBOX_WAVE_ID}$`));
      await showLess.press(key);

      await expect(showMore).toHaveAttribute("aria-expanded", "false");
      await expect(showMore).toBeFocused();
      await expect(quoteCard).not.toContainText(LONG_DROP_END_MARKER);
      await expect(page).toHaveURL(new RegExp(`/waves/${SANDBOX_WAVE_ID}$`));
      await expectNoHorizontalOverflow(page);
      await expectNoUnsafeSandboxMutations(baseURL);

      if (hasTouch) {
        await showMore.evaluate((button) => button.blur());
        const quotedText = quoteCard.getByText("Long timeline detail", {
          exact: false,
        });
        const quotedTextTop = await screenTop(quotedText);
        await showMore.tap();
        await expect(showLess).toHaveAttribute("aria-expanded", "true");
        await expect(showLess).not.toBeFocused();
        await expectSameScreenPosition(quotedText, quotedTextTop);
        await showLess.tap();
        await expect(showMore).toHaveAttribute("aria-expanded", "false");
        await expect(showMore).not.toBeFocused();
        await expect(page).toHaveURL(new RegExp(`/waves/${SANDBOX_WAVE_ID}$`));
      }

      await quoteCard.focus();
      // Chat consumes serialNo into its scroll target and removes it from
      // the URL. Assert the exact outgoing destination before that cleanup.
      const quoteNavigation = page.waitForRequest((request) => {
        const url = new URL(request.url());
        return (
          url.pathname === `/waves/${quotedWaveId}` &&
          url.searchParams.get("serialNo") === "42"
        );
      });
      await quoteCard.press(key);
      await quoteNavigation;
      await expect(page).toHaveURL(
        new RegExp(`/waves/${quotedWaveId}(?:\\?serialNo=42)?$`),
        { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
      );
    });
  }

  test("rejects non-exact chat drop mutation bodies", async ({ baseURL }) => {
    await resetSandboxRequests(baseURL);

    const response = await fetch(`${getSandboxApiOrigin(baseURL)}/api/drops`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...buildExactChatDropBody(),
        parts: [
          {
            content: "Unexpected sandbox chat body",
            quoted_drop: null,
            media: [],
          },
        ],
      }),
    });

    expect(response.status).toBe(409);
    await expect
      .poll(async () => await fetchSandboxRequests(baseURL), {
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
        message: "Expected the mock API to log the rejected drop mutation.",
      })
      .toContainEqual(
        expect.objectContaining({
          method: "POST",
          path: "/api/drops",
          kind: "dangerous-composer-mutation",
          body: expect.objectContaining({
            content: "Unexpected sandbox chat body",
          }),
        })
      );

    await resetSandboxRequests(baseURL);
    await expectNoUnsafeSandboxMutations(baseURL);
  });
});

function buildExactChatDropBody() {
  return {
    wave_id: SANDBOX_WAVE_ID,
    client_drop_id: "00000000-0000-4000-8000-0000000000d1",
    drop_type: "CHAT",
    title: null,
    parts: [
      {
        content: SANDBOX_CHAT_DROP_CONTENT,
        quoted_drop: null,
        media: [],
      },
    ],
    referenced_nfts: [],
    mentioned_users: [],
    mentioned_groups: [],
    mentioned_waves: [],
    metadata: [],
    signature: null,
    is_safe_signature: false,
    signer_address: "",
  };
}

async function gotoSandboxWave(page: Page) {
  await installExternalDataFixtures(page);
  await installOpenGraphFixture(page);
  await page.goto(`/waves/${SANDBOX_WAVE_ID}`, {
    waitUntil: "domcontentloaded",
  });
  await waitForRouteReady(page);
  await expect(page).toHaveURL(new RegExp(`/waves/${SANDBOX_WAVE_ID}$`));
  await expect(
    page
      .getByRole("heading", {
        level: 1,
        name: "Local Composer Sandbox Wave",
      })
      .or(page.getByText("Local Composer Sandbox Wave", { exact: true }))
      .first()
  ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
  await expect(
    page.getByRole("textbox", { name: "Write a message" }).last()
  ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
  await dismissNextDevTools(page);
  await expectNoHorizontalOverflow(page);
}

async function installExternalDataFixtures(page: Page) {
  await page.route("**/6529-emoji/emoji-list.json**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      json: [],
      status: 200,
    });
  });
}

async function installDropImageUploadFixture(
  page: Page,
  baseURL: string | undefined,
  onUploadStart: () => void,
  processing = false
) {
  const sandboxApiOrigin = getSandboxApiOrigin(baseURL);
  // Keep the mocked PUT same-origin so the browser can read its ETag.
  const uploadUrl = new URL("/__composer-sandbox/image-upload", baseURL).href;
  const mediaUrl = `${sandboxApiOrigin}/__composer-sandbox/pasted-image.png`;

  await page.route("**/drop-media/multipart-upload**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;

    if (pathname.endsWith("/part")) {
      await route.fulfill({
        contentType: "application/json",
        json: { upload_url: uploadUrl },
        status: 200,
      });
      return;
    }

    if (pathname.endsWith("/completion")) {
      await route.fulfill({
        contentType: "application/json",
        json: {
          media_url: mediaUrl,
          mime_type: "image/png",
          ...(processing
            ? { media_upload_id: "clipboard-image", media_status: "processing" }
            : {}),
        },
        status: 200,
      });
      return;
    }

    onUploadStart();
    await route.fulfill({
      contentType: "application/json",
      json: { upload_id: "clipboard-image", key: "clipboard-image.png" },
      status: 200,
    });
  });

  await page.route(uploadUrl, async (route) => {
    await route.fulfill({
      body: "",
      headers: { etag: '"clipboard-image-etag"' },
      status: 200,
    });
  });

  await page.route(mediaUrl, async (route) => {
    await route.fulfill({
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64"
      ),
      contentType: "image/png",
      status: 200,
    });
  });
}

async function showDropActionsIfCollapsed(page: Page) {
  await dismissNextDevTools(page);

  const showActionsButtons = page
    .getByRole("button", { name: "Show composer actions" })
    .or(page.getByRole("button", { name: "Show drop actions" }));

  for (const showActionsButton of await showActionsButtons.all()) {
    if (await showActionsButton.isVisible()) {
      await showActionsButton.evaluate((element) => {
        if (element instanceof HTMLElement) {
          element.click();
        }
      });
      break;
    }
  }

  await expect
    .poll(
      async () =>
        (await page
          .getByRole("button", { name: "Attach files" })
          .isVisible()
          .catch(() => false)) ||
        (await page
          .getByRole("button", { name: "Upload", exact: true })
          .isVisible()
          .catch(() => false)),
      { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
    )
    .toBe(true);
}

async function loadSandboxDropFixture(page: Page, baseURL: string | undefined) {
  // Parse before navigation so routes never read a disposed request context.
  const response = await page.request.get(
    `${getSandboxApiOrigin(baseURL)}/api/v2/waves/${SANDBOX_WAVE_ID}/drops`
  );
  expect(response.ok()).toBe(true);
  const payload = (await response.json()) as {
    drops: Array<Record<string, unknown>>;
    wave: Record<string, unknown>;
  };
  const sourceDrop = payload.drops[0];
  if (!sourceDrop) {
    throw new Error("Expected the sandbox wave to return one source drop.");
  }
  return { payload, sourceDrop };
}

async function installOpenGraphFixture(page: Page) {
  await page.route("**/api/open-graph**", async (route) => {
    const request = route.request();
    const method = request.method().toUpperCase();

    if (method === "POST") {
      await fulfillOpenGraphBatch(route);
      return;
    }

    const url = new URL(request.url());
    const targetUrl = url.searchParams.get("url") || PREVIEW_URL;
    await route.fulfill({
      contentType: "application/json",
      json: previewFor(targetUrl),
      status: 200,
    });
  });
}

async function fulfillOpenGraphBatch(route: Route) {
  const body = route.request().postDataJSON() as { urls?: unknown };
  const urls = Array.isArray(body.urls)
    ? body.urls.filter((url): url is string => typeof url === "string")
    : [PREVIEW_URL];

  await route.fulfill({
    contentType: "application/json",
    json: {
      errors: {},
      results: Object.fromEntries(urls.map((url) => [url, previewFor(url)])),
    },
    status: 200,
  });
}

function previewFor(url: string) {
  return {
    url,
    title: PREVIEW_TITLE,
    description: PREVIEW_DESCRIPTION,
    siteName: "Example Sandbox",
    mediaType: "article",
  };
}
