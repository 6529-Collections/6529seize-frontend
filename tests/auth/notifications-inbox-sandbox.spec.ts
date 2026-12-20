import { installArtworkNotificationImage } from "../support/artworkNotification";
import {
  captureSafeScreenshot,
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import {
  expectNoUnsafeSandboxMutations,
  fetchSandboxRequests,
  hideNextDevOverlay,
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";
import { installSurfaceSimulation } from "../support/surfaceSimulation";
import AxeBuilder from "@axe-core/playwright";
import { ApiNotificationCause } from "../../generated/models/ApiNotificationCause";
import { ApiProfileClassification } from "../../generated/models/ApiProfileClassification";
import type { ApiWaveDropsFeedV2 } from "../../generated/models/ApiWaveDropsFeedV2";
import type { ApiNotificationsResponseV2 } from "../../generated/models/ApiNotificationsResponseV2";
import type { Locator, Page } from "@playwright/test";
import { ApiVotingCreditReleaseReason } from "../../generated/models/ApiVotingCreditReleaseReason";

async function expectCenteredCloseControl(inbox: Locator) {
  const close = inbox.getByRole("button", { name: "Close notifications" });
  await expect(close).toBeVisible();
  const geometry = await close.evaluate((button) => {
    const target = button.getBoundingClientRect();
    const icon = button.querySelector("svg")!.getBoundingClientRect();
    return {
      width: target.width,
      height: target.height,
      horizontalOffset: icon.x + icon.width / 2 - target.x - target.width / 2,
      verticalOffset: icon.y + icon.height / 2 - target.y - target.height / 2,
    };
  });
  expect(geometry.width).toBeGreaterThanOrEqual(32);
  expect(geometry.height).toBe(geometry.width);
  expect(Math.abs(geometry.horizontalOffset)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(geometry.verticalOffset)).toBeLessThanOrEqual(0.5);
}

async function expectPreferencesGearTarget(gear: Locator) {
  await expect(gear).toBeVisible({
    timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  });
  const bounds = (await gear.boundingBox())!;
  expect(bounds.width).toBeGreaterThanOrEqual(44);
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  return bounds;
}

function preferenceControl(
  page: Page,
  role: "radio" | "checkbox",
  query: { readonly name: string; readonly exact?: boolean }
) {
  const trackSelector =
    role === "radio"
      ? ':scope > span > span[aria-hidden="true"]'
      : ':scope > span[aria-hidden="true"]';
  return {
    input: page.getByRole(role, query),
    track: page.getByRole(role, query).locator("..").locator(trackSelector),
    mark: page
      .getByRole(role, query)
      .locator("..")
      .locator(`${trackSelector} > span`),
  };
}

async function expectVisibleMark(track: Locator, mark: Locator) {
  await expect(mark).toBeVisible();
  const background = await track.evaluate(
    (element) => getComputedStyle(element).backgroundColor
  );
  await expect(mark).not.toHaveCSS("background-color", background);
}

async function expectNotificationsPreferences(page: Page) {
  await expect(page).toHaveURL(/\/preferences$/, {
    timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  });
  await expect(
    page
      .getByRole("navigation", { name: "Preference sections" })
      .getByRole("link", { name: "Notifications", exact: true })
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("radio", { name: "All", exact: true })
  ).toBeChecked();
}

test.describe("Notifications inbox sandbox @auth @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Notifications inbox requires the local mock API runner."
  );
  test.beforeEach(async ({ page }) => {
    await page.route("**/profile-preferences", (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      return route.fulfill({
        json: {
          direct_message_policy: "EVERYONE",
          direct_message_group_id: null,
          direct_message_allow_people_i_follow: true,
          direct_message_group_unavailable: false,
          notification_level: "ALL",
          notifications: {
            direct_messages: true,
            mentions_replies_quotes: true,
            reactions_votes_boosts: true,
            new_followers: true,
            rep_and_nic: true,
            subscription_coverage: true,
          },
        },
      });
    });
    await page.route("**/api/e2ee/emoji-pack", (route) =>
      route.fulfill({
        json: [
          {
            id: "el_fafo_angy",
            src: "data:image/webp;base64,UklGRkQAAABXRUJQVlA4IDgAAAAQAwCdASoYABgAPm0ylUekIyIhKAgAgA2JZQB2AACcyeAA/Mr//9NI/40j/jSPmLf/XwBTxIAAAA==",
          },
        ],
      })
    );
    await installArtworkNotificationImage(page);
    await page.route("**/api/profile-cms/assets?*", async (route) => {
      const source =
        new URL(route.request().url()).searchParams.get("url") ?? "";
      if (source.endsWith("/6529-emoji/emoji-list.json")) {
        await route.fulfill({ json: ["6529"] });
      } else if (source.endsWith("/6529-emoji/6529.webp")) {
        await route.fulfill({
          path: "public/favicon.png",
          contentType: "image/png",
        });
      } else {
        await route.fallback();
      }
    });
  });
  test("compact Markdown previews load one hosted thumbnail and preserve formatting", async ({
    page,
  }, testInfo) => {
    // The compact inbox is desktop-only; the mobile full-page flow is covered below.
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop compact inbox"
    );
    const longBold = "formatted ".repeat(30).trim();
    const uploads =
      "https://d3lqz0a4bldqgf.cloudfront.net/drops/inbox-thumbnail";
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("notification-markdown-canary"))
        requests.push(request.url());
    });
    await page.route("**/*notification-markdown-canary*", (route) =>
      route.abort()
    );
    await page.route(`${uploads}/**`, (route) =>
      route.fulfill({ path: "public/favicon.png", contentType: "image/png" })
    );
    await page.route("**/api/v2/notifications?*", async (route) => {
      const response = await route.fetch();
      const data = (await response.json()) as ApiNotificationsResponseV2;
      const text = `**Bold** :el_fafo_angy: :fire: *italic* ~~gone~~ and \`code\`.\n\n**${longBold}**\n\n[Canary link](https://notification-markdown-canary.invalid/link) ![Canary image](https://notification-markdown-canary.invalid/image.png)`;
      const uploadsMarkdown = `\n\n![Seize](${uploads}/first.png)body text ![Seize](${uploads}/second.png)`;
      data.notifications = data.notifications.map((notification) => ({
        ...notification,
        related_drops: notification.related_drops.map(
          ({ title: _title, ...drop }) => ({
            ...drop,
            content:
              notification.cause === ApiNotificationCause.DropReacted
                ? text + uploadsMarkdown
                : text,
          })
        ),
      }));
      await route.fulfill({ response, json: data });
    });
    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const bell = page.getByRole("link", { name: "Notifications", exact: true });
    await expect(bell).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await bell.focus();
    await bell.press("ArrowDown");
    const inbox = page.getByRole("region", {
      name: "Notifications",
      exact: true,
    });
    await expect(inbox).toBeVisible();
    const row = inbox
      .getByRole("link")
      .filter({ hasText: "New reactions to your drop" });
    await expect(row.getByText("Bold", { exact: true })).toHaveJSProperty(
      "tagName",
      "STRONG"
    );
    await expect(row.getByText("italic", { exact: true })).toHaveJSProperty(
      "tagName",
      "EM"
    );
    await expect(row.getByText("gone", { exact: true })).toHaveJSProperty(
      "tagName",
      "DEL"
    );
    await expect(row.getByText("code", { exact: true })).toHaveJSProperty(
      "tagName",
      "CODE"
    );
    const emoji = row.getByRole("img", { name: ":el_fafo_angy:" });
    await expect(emoji).toBeVisible();
    await expect(emoji).toHaveAttribute("src", /^data:image\/webp;base64,/u);
    await expect(emoji).toHaveCSS("width", "16px");
    await expect(emoji).toHaveCSS("height", "16px");
    await expect(row).toContainText("🔥");
    await expect(row.getByText(longBold, { exact: true })).toHaveJSProperty(
      "tagName",
      "STRONG"
    );
    await expect(row.getByText("Canary image", { exact: true })).toHaveCount(1);
    const thumbnail = inbox
      .getByRole("link")
      .filter({ hasText: "New reactions to your drop" })
      .locator("img[src*='/drops/inbox-thumbnail/']");
    await expect(thumbnail).toHaveCount(1);
    await expect(thumbnail).toHaveAttribute(
      "src",
      `${uploads}/AUTOx50/first.png`
    );
    await expect(thumbnail).toHaveJSProperty("naturalWidth", 96);
    await expect(thumbnail).toHaveCSS("width", "40px");
    await expect(thumbnail).toHaveCSS("height", "40px");
    await expect(row).not.toContainText("Seize");
    await expect(
      inbox
        .getByRole("link")
        .filter({ hasText: "New reactions to your drop" })
        .locator(
          "a,iframe,video,audio,input,img[src*='notification-markdown-canary']"
        )
    ).toHaveCount(0);
    const textOnlyRow = inbox
      .getByRole("link")
      .filter({ hasText: "sandbox-alice mentioned you" });
    for (const width of [1440, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(inbox).toBeVisible();
      await expect(row.getByText("Bold", { exact: true })).toBeVisible();
      // Let the compositor paint the resized panel before taking visual evidence.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          })
      );
      for (const previewRow of [row, textOnlyRow]) {
        const bounds = await previewRow
          .getByText("Bold", { exact: true })
          .evaluate((strong) => {
            const preview = strong.closest("p")!.parentElement!.parentElement!;
            return {
              height: preview.getBoundingClientRect().height,
              width: preview.scrollWidth,
              available: preview.clientWidth,
            };
          });
        expect(bounds.height).toBe(40);
        expect(bounds.width).toBeLessThanOrEqual(bounds.available);
      }
      await expectNoHorizontalOverflow(page);
      await captureSafeScreenshot(
        page,
        testInfo,
        `markdown-notification-${width}`
      );
    }
    expect(requests).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(bell).toBeFocused();
  });
  test("an older mention notification finishes its jump with the message visible", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop sidebar inbox"
    );
    const waveId = "00000000-0000-4000-8000-000000000533";
    const mentionSerialNo = 2;
    const mentionText =
      "Mentioned @playwright inside the sandbox notification flow.";
    // Keep the virtual row's observer behind the jump, as can happen when
    // scrolling straight to an old row. Leave every other observer untouched.
    await page.addInitScript((serialNo) => {
      const NativeObserver = globalThis.IntersectionObserver;
      globalThis.IntersectionObserver = class extends NativeObserver {
        constructor(
          callback: IntersectionObserverCallback,
          options?: IntersectionObserverInit
        ) {
          super((entries, observer) => {
            const adjusted = entries.map((entry) =>
              entry.target.parentElement?.id === `drop-${serialNo}` &&
              options?.rootMargin?.includes("5000px")
                ? { ...entry, isIntersecting: false }
                : entry
            );
            callback(adjusted, observer);
          }, options);
        }
      };
    }, mentionSerialNo);
    const history = Promise.withResolvers<void>();
    await page.route(`**/api/v2/waves/${waveId}/drops?*`, async (route) => {
      const response = await route.fetch();
      const feed = (await response.json()) as ApiWaveDropsFeedV2;
      const request = new URL(route.request().url());
      const mention = feed.drops.find(
        (drop) => drop.serial_no === mentionSerialNo
      );
      if (!mention)
        throw new Error("Sandbox mention is missing from the fixture");
      const strategy = request.searchParams.get("search_strategy");
      if (strategy === "FIND_BOTH") await history.promise;
      const newer = Array.from({ length: 70 }, (_, index) => ({
        ...mention,
        id: `00000000-0000-4000-8000-000000000${700 + index}`,
        serial_no: 10 + index,
        created_at: mention.created_at + (index + 1) * 120_000,
        content: `Newer message ${index + 1}`,
      })).reverse();
      const cursor = Number(request.searchParams.get("serial_no_limit"));
      let drops: ApiWaveDropsFeedV2["drops"] = newer.slice(0, 50);
      if (strategy === "FIND_BOTH") {
        drops = [mention];
      } else if (strategy === "FIND_OLDER") {
        drops = newer.filter((drop) => drop.serial_no < cursor).slice(0, 50);
      } else if (strategy === "FIND_NEWER") {
        drops = newer.filter((drop) => drop.serial_no > cursor).slice(-50);
      }
      await route.fulfill({ response, json: { ...feed, drops } });
    });

    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const bell = page.getByRole("link", { name: "Notifications", exact: true });
    await bell.focus();
    await bell.press("ArrowDown");
    const inbox = page.getByRole("region", {
      name: "Notifications",
      exact: true,
    });
    const mention = inbox
      .getByRole("link")
      .filter({ hasText: "sandbox-alice mentioned you" });
    const chat = page
      .getByRole("main")
      .locator("[data-wave-drops-scroll-container]");
    const jumpLoader = page
      .getByRole("main")
      .locator("[data-wave-drops-scroll-container]")
      .locator("..")
      .locator(':scope > div > div > svg[role="status"].tw-w-10');
    try {
      await mention.click();
      await expect(jumpLoader).toBeVisible({
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      });
      await expect(chat.getByText(mentionText, { exact: true })).toHaveCount(0);
    } finally {
      history.resolve();
    }

    await expect(jumpLoader).toBeHidden({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    // Check the first completed state without an assertion retry that could
    // hide the blank row until a later render.
    expect(
      await chat.evaluate(
        (viewport, { serialNo, text }) => {
          const row = viewport.querySelector(`#drop-${serialNo}`);
          if (!row?.textContent?.includes(text)) return false;
          const bounds = row.getBoundingClientRect();
          const view = viewport.getBoundingClientRect();
          return (
            bounds.height > 0 &&
            bounds.top >= view.top &&
            bounds.bottom <= view.bottom
          );
        },
        { serialNo: mentionSerialNo, text: mentionText }
      )
    ).toBe(true);
    await expect(inbox).toBeHidden();
  });

  test("desktop preview marks notifications read, preserves the route, restores focus, and opens a destination", async ({
    page,
    baseURL,
  }, testInfo) => {
    // The shared pack runs both projects; the mobile scenario below covers its full-page bell.
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop sidebar inbox"
    );
    await page.route("**/api/v2/notifications?*", async (route) => {
      const response = await route.fetch();
      const data = (await response.json()) as ApiNotificationsResponseV2;
      const relatedWave = data.notifications.find(
        (notification) => notification.related_wave
      )?.related_wave;
      if (!relatedWave)
        throw new Error("Sandbox notifications need a related wave");
      const wave = { ...relatedWave, pfp: "/favicon.png" };
      data.notifications = data.notifications.map((notification) => ({
        ...notification,
        related_wave: wave,
        additional_context: {
          ...notification.additional_context,
          ...(notification.cause === ApiNotificationCause.DropReacted && {
            reactors: [
              { handle: "sandbox-bob", pfp: "/favicon.png", subscribed: false },
              {
                handle: "sandbox-carol",
                pfp: "/favicon.png",
                subscribed: false,
              },
            ],
          }),
        },
      }));
      const customReaction = data.notifications.find(
        (notification) =>
          notification.cause === ApiNotificationCause.DropReacted
      );
      if (!customReaction) throw new Error("Sandbox needs a reaction");
      data.notifications.push({
        ...customReaction,
        id: 2000,
        additional_context: {
          ...customReaction.additional_context,
          reaction: ":6529:",
        },
      });
      data.notifications.push({
        id:
          Math.max(
            ...data.notifications.map((notification) => notification.id)
          ) + 1,
        cause: ApiNotificationCause.VotingCreditsReturned,
        created_at: Date.now(),
        read_at: 1,
        related_identity: null,
        related_drops: [],
        related_wave: wave,
        additional_context: {
          event_id: "sandbox-credit-release",
          reason: ApiVotingCreditReleaseReason.AuthorDeleted,
          wave_id: wave.id,
          competition_id: "sandbox-competition",
          competition_title: "Sandbox Main Stage",
          entry_id: "sandbox-entry",
          drop_id: "deleted-drop",
          submission_title: "Sandbox artwork",
          credit_type: "TDH",
          amount: 10,
          released_at: Date.now(),
        },
      });
      await route.fulfill({ response, json: data });
    });
    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const trigger = page.getByRole("link", {
      name: "Notifications",
      exact: true,
    });
    await expect(trigger).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    const route = page.url();
    await trigger.hover();
    const inbox = page.getByRole("region", {
      name: "Notifications",
      exact: true,
    });
    await expect(
      inbox.getByText("sandbox-alice mentioned you", { exact: true })
    ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
    await expectCenteredCloseControl(inbox);
    await expect(
      inbox.getByText("New reactions to your drop", { exact: true })
    ).toHaveCount(1);
    const reactionRow = inbox.getByRole("link").filter({
      hasText: "New reactions to your drop",
    });
    for (const handle of ["sandbox-bob", "sandbox-carol"]) {
      await expect(
        reactionRow.getByRole("img", { name: handle, exact: true })
      ).toHaveCount(1);
    }
    await expect(
      reactionRow.getByRole("img", { name: "Thumbs Up", exact: true })
    ).toHaveCount(1);
    await expect(reactionRow.getByText("👍", { exact: true })).toBeVisible();
    const customEmoji = reactionRow.getByRole("img", {
      name: "6529",
      exact: true,
    });
    await expect(customEmoji).toBeVisible();
    await expect
      .poll(() =>
        customEmoji
          .getByAltText("6529")
          .evaluate((img: HTMLImageElement) => img.naturalWidth)
      )
      .toBeGreaterThan(0);
    for (const summary of [
      "New reactions to your drop",
      "10 voting credits returned in Sandbox Main Stage",
    ]) {
      const picture = inbox
        .getByRole("link")
        .filter({ hasText: summary })
        .locator('img[alt=""]')
        .first();
      await expect(picture).toHaveAttribute("src", "/favicon.png");
      await expect(picture).toBeVisible();
      await expect
        .poll(() =>
          picture.evaluate((img: HTMLImageElement) => img.naturalWidth)
        )
        .toBeGreaterThan(0);
    }
    await expect(
      inbox.getByText("A sandbox drop with grouped reactions.", { exact: true })
    ).toHaveCount(1);
    await expect(
      inbox.getByText("reacted to your drop", { exact: false })
    ).toHaveCount(0);
    await expect(
      inbox.getByText("@playwright and #QUORUM", { exact: true })
    ).toBeVisible();
    await expect(
      inbox.getByText("@[playwright]", { exact: false })
    ).toHaveCount(0);
    await expect(inbox.getByText("#[QUORUM]", { exact: false })).toHaveCount(0);
    await expect(inbox.getByText("Unread", { exact: true })).toHaveCount(0);
    const artwork = inbox.getByRole("link", {
      name: /^sandbox-alice submitted Sandbox artwork to The Memes – Main Stage\./,
    });
    await expect(artwork).toBeVisible();
    const thumbnail = artwork.getByRole("presentation");
    await expect(thumbnail).toBeVisible();
    await expect
      .poll(() =>
        thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)
      )
      .toBeGreaterThan(0);
    await expect(artwork).toHaveAttribute(
      "href",
      "/waves/00000000-0000-4000-8000-000000000533/decisions/10000000-0000-4000-8000-000000000001?drop=00000000-0000-4000-8000-000000000560"
    );
    expect(page.url()).toBe(route);
    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL)).filter(
            (request) =>
              request.method === "POST" &&
              request.path === "/api/notifications/read"
          ).length
      )
      .toBe(1);
    await expect(trigger).not.toHaveAccessibleDescription("Unread");
    await expectNoHorizontalOverflow(page);
    const accessibility = await new AxeBuilder({ page })
      .include('section[aria-label="Notifications"]')
      .analyze();
    expect(accessibility.violations).toEqual([]);
    const box = await inbox.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await captureSafeScreenshot(page, testInfo, "desktop-notifications-inbox");
    await reactionRow.scrollIntoViewIfNeeded();
    await captureSafeScreenshot(
      page,
      testInfo,
      "distinct-notification-reactors"
    );
    await inbox
      .getByRole("heading", { name: "Notifications", exact: true })
      .hover();
    await expect(inbox).toBeVisible();
    await page.setViewportSize({ width: 1100, height: 540 });
    await expectCenteredCloseControl(inbox);
    await expect(inbox).toBeVisible();
    await expect
      .poll(async () => {
        const bounds = await inbox.boundingBox();
        return (
          bounds !== null &&
          bounds.x >= 0 &&
          bounds.y >= 0 &&
          bounds.x + bounds.width <= 1100 &&
          bounds.y + bounds.height <= 540
        );
      })
      .toBe(true);
    await captureSafeScreenshot(
      page,
      testInfo,
      "narrow-desktop-notifications-inbox"
    );
    await page.keyboard.press("Escape");
    await expect(inbox).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await trigger.press("ArrowDown");
    await inbox.getByRole("button", { name: "Close notifications" }).click();
    await expect(inbox).not.toBeVisible();
    const readsBeforeKeyboardOpen = (
      await fetchSandboxRequests(baseURL)
    ).filter(
      (request) =>
        request.method === "POST" && request.path === "/api/notifications/read"
    ).length;
    await trigger.focus();
    await page.keyboard.press("ArrowDown");
    await expect(inbox).toBeFocused();
    // Each opening marks the inbox read; let that request settle before Tab.
    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL)).filter(
            (request) =>
              request.method === "POST" &&
              request.path === "/api/notifications/read"
          ).length
      )
      .toBe(readsBeforeKeyboardOpen + 1);
    await expect(
      inbox.getByRole("button", { name: "Mark all as read" })
    ).toBeEnabled();
    await page.keyboard.press("Tab");
    await expect(
      inbox.getByRole("link", { name: "Notification preferences" })
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      inbox.getByRole("button", { name: "Mark all as read" })
    ).toBeFocused();
    await inbox.getByRole("link", { name: "View all notifications" }).focus();
    await page.keyboard.press("Tab");
    await expect(inbox).not.toBeVisible();
    const readsBeforeReopening = (await fetchSandboxRequests(baseURL)).filter(
      (request) =>
        request.method === "POST" && request.path === "/api/notifications/read"
    ).length;
    await trigger.hover();
    await expect
      .poll(
        async () =>
          (await fetchSandboxRequests(baseURL)).filter(
            (request) =>
              request.method === "POST" &&
              request.path === "/api/notifications/read"
          ).length
      )
      .toBe(readsBeforeReopening + 1);
    await expect(
      inbox.getByRole("button", { name: "Mark all as read" })
    ).toBeEnabled();
    const requestsBeforeDismissal = await fetchSandboxRequests(baseURL);
    await page.getByRole("main").click({ position: { x: 500, y: 30 } });
    await expect(inbox).not.toBeVisible();
    const requestsAfterDismissal = await fetchSandboxRequests(baseURL);
    expect(
      requestsAfterDismissal.filter(
        (request) =>
          request.method === "POST" &&
          /\/notifications\/(?:read|\d+\/read)$/.test(request.path)
      )
    ).toHaveLength(
      requestsBeforeDismissal.filter(
        (request) =>
          request.method === "POST" &&
          /\/notifications\/(?:read|\d+\/read)$/.test(request.path)
      ).length
    );
    await trigger.hover();
    const destination = inbox
      .getByRole("link")
      .filter({ hasText: "sandbox-alice mentioned you" });
    const href = await destination.getAttribute("href");
    expect(href).toBe("/waves/00000000-0000-4000-8000-000000000533?serialNo=2");
    await destination.click();
    // Shared-post navigation consumes serialNo; the target must remain in view.
    const targetPath = new URL(href ?? "", route).pathname;
    await expect(page).toHaveURL((url) => url.pathname === targetPath, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(
      page
        .getByText(
          "Mentioned @playwright inside the sandbox notification flow.",
          { exact: true }
        )
        .last()
    ).toBeInViewport({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
    await expect(inbox).not.toBeVisible();
    const requestsAfter = await fetchSandboxRequests(baseURL);
    expect(
      requestsAfter.some(
        (request) =>
          request.method === "POST" &&
          request.path === "/api/notifications/read"
      )
    ).toBe(true);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("desktop bell navigates directly, including with the preview open", async ({
    page,
    baseURL,
  }, testInfo) => {
    // The shared pack runs desktop and mobile; the mobile scenario below
    // preserves direct navigation without a desktop hover preview.
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop sidebar inbox"
    );
    for (const previewOpen of [false, true]) {
      await page.goto("/waves", { waitUntil: "domcontentloaded" });
      await waitForRouteReady(page);
      const bell = page
        .getByLabel("Primary sidebar", { exact: true })
        .getByRole("link", { name: "Notifications", exact: true });
      await expect(bell).toHaveAttribute("href", "/notifications");
      if (previewOpen) {
        await bell.hover();
        await expect(
          page.getByRole("region", { name: "Notifications", exact: true })
        ).toBeVisible();
      }
      await bell.click();
      await expect(page).toHaveURL(/\/notifications$/, {
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      });
      await expect(
        page.getByRole("region", { name: "Notifications", exact: true })
      ).not.toBeVisible();
    }
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("desktop artwork alert opens the single submission", async ({
    page,
    baseURL,
  }, testInfo) => {
    // The sidebar inbox exists only on desktop; notifications-sandbox covers
    // single-artwork navigation from the full feed on every platform.
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop sidebar inbox"
    );
    await page.goto("/notifications", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await page
      .getByRole("link", { name: "Notifications", exact: true })
      .hover();
    const inbox = page.getByRole("region", {
      name: "Notifications",
      exact: true,
    });
    await inbox
      .getByRole("link", { name: /^sandbox-alice submitted Sandbox artwork/ })
      .click();
    await expect(inbox).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: "Close panel", exact: true })
    ).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(
      page.getByRole("heading", { name: "Sandbox artwork", exact: true })
    ).toBeVisible();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  for (const state of ["empty", "error"] as const) {
    test(`desktop close stays centered during loading and ${state} states`, async ({
      page,
      baseURL,
    }, testInfo) => {
      // The floating inbox is desktop-only; mobile's full-page flow is covered below.
      test.skip(
        testInfo.project.name !== "web-desktop-chromium",
        "Desktop sidebar inbox"
      );
      let release: (() => void) | undefined;
      const responseReady = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/api/v2/notifications?*", async (route) => {
        await responseReady;
        if (state === "error") {
          await route.fulfill({ status: 400, json: { error: "Unavailable" } });
        } else {
          await route.fulfill({ json: { notifications: [], unread_count: 0 } });
        }
      });
      try {
        await page.goto("/waves", { waitUntil: "domcontentloaded" });
        await waitForRouteReady(page);
        const trigger = page.getByRole("link", {
          name: "Notifications",
          exact: true,
        });
        await trigger.hover();
        const inbox = page.getByRole("region", {
          name: "Notifications",
          exact: true,
        });
        await expectCenteredCloseControl(inbox);
        await expect(inbox.getByText("Loading notifications…")).toBeVisible();
        release?.();
        await expect(
          inbox.getByText(
            state === "empty"
              ? "No notifications yet"
              : "Couldn't load notifications.",
            { exact: true }
          )
        ).toBeVisible();
        await expectCenteredCloseControl(inbox);
        const close = inbox.getByRole("button", {
          name: "Close notifications",
        });
        await close.hover();
        await expect(close).toHaveCSS("background-color", "rgb(38, 39, 43)");
        await close.focus();
        await page.keyboard.press("ArrowRight");
        await expect(close).toBeFocused();
        await expect(close).toHaveCSS("outline-width", "2px");
        await captureSafeScreenshot(
          page,
          testInfo,
          `notifications-close-${state}`
        );
        await page.keyboard.press("Enter");
        await expect(inbox).not.toBeVisible();
        await expect(trigger).toBeFocused();
        await expectNoUnsafeSandboxMutations(baseURL);
      } finally {
        release?.();
      }
    });
  }

  test("desktop load more keeps the inbox open while fetching and after the last page", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop sidebar inbox"
    );
    await page.route("**/api/v2/notifications?*", async (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set("limit", "1");
      await route.fulfill({ response: await route.fetch({ url: url.href }) });
    });

    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const currentUrl = page.url();
    const bell = page.getByRole("link", { name: "Notifications", exact: true });
    await bell.hover();
    const inbox = page.getByRole("region", {
      name: "Notifications",
      exact: true,
    });
    const loadMore = inbox.getByRole("button", { name: "Load more" });
    const newest = inbox.getByRole("link", {
      name: /^sandbox-alice submitted Sandbox artwork/,
    });
    const older = inbox.getByText("sandbox-alice mentioned you", {
      exact: true,
    });
    await expect(newest).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(older).toHaveCount(0);
    await expect(
      inbox.getByRole("button", { name: "Mark all as read" })
    ).toBeEnabled();
    const olderPage = Promise.withResolvers<void>();
    try {
      await page.route(
        "**/api/v2/notifications?*id_less_than=*",
        async (route) => {
          await olderPage.promise;
          await route.continue();
        }
      );
      await loadMore.click();
      await expect(
        inbox.getByRole("button", { name: "Loading notifications…" })
      ).toBeDisabled();
      await expect(newest).toBeVisible();
      expect(
        await inbox.evaluate((panel) => panel.contains(document.activeElement))
      ).toBe(true);
    } finally {
      olderPage.resolve();
    }
    await expect(older).toBeVisible();
    await expect(newest).toBeVisible();

    await loadMore.focus();
    await page.keyboard.press("Enter");
    await expect(
      inbox.getByRole("button", {
        name: /^(Load more|Loading notifications…)$/,
      })
    ).toHaveCount(0);
    await expect(inbox).toBeVisible();
    await expect(older).toBeVisible();
    await expect
      .poll(() =>
        inbox.evaluate((panel) => panel.contains(document.activeElement))
      )
      .toBe(true);
    await expect(page).toHaveURL(currentUrl);

    await page.keyboard.press("Escape");
    await expect(inbox).toBeHidden();
    await expect(bell).toBeFocused();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("desktop mark-all retries an automatic read failure and View all opens the full feed", async ({
    page,
    baseURL,
  }, testInfo) => {
    // This desktop-only action is intentionally absent from mobile's full-page navigation.
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop sidebar inbox"
    );
    let failNextRead = true;
    await page.route("**/api/notifications/read", async (route) => {
      if (failNextRead) {
        failNextRead = false;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: "Temporary read failure" }),
        });
        return;
      }
      await route.continue();
    });
    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const trigger = page.getByRole("link", {
      name: "Notifications",
      exact: true,
    });
    await trigger.hover();
    const inbox = page.getByRole("region", {
      name: "Notifications",
      exact: true,
    });
    const markAll = inbox.getByRole("button", { name: "Mark all as read" });
    await expect(inbox.getByRole("alert")).toBeVisible();
    await expect(inbox.getByText("Unread", { exact: true })).toHaveCount(5);
    await expect(markAll).toBeEnabled({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await markAll.click();
    await expect
      .poll(async () =>
        (await fetchSandboxRequests(baseURL)).some(
          (request) =>
            request.method === "POST" &&
            request.path === "/api/notifications/read"
        )
      )
      .toBe(true);
    await expect(inbox.getByText("Unread", { exact: true })).toHaveCount(0);
    await expect(inbox.getByRole("alert")).toHaveCount(0);
    await inbox.getByRole("link", { name: "View all notifications" }).click();
    await expect(page).toHaveURL(/\/notifications$/, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(
      page.getByText("mentioned you", { exact: true }).first()
    ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("desktop unread row still marks its notification read after an automatic read failure", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop sidebar inbox"
    );
    await page.route("**/api/notifications/read", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Temporary read failure" }),
      })
    );
    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await page
      .getByRole("link", { name: "Notifications", exact: true })
      .hover();
    const inbox = page.getByRole("region", {
      name: "Notifications",
      exact: true,
    });
    await expect(inbox.getByRole("alert")).toBeVisible();
    await inbox
      .getByRole("link")
      .filter({ hasText: "sandbox-alice mentioned you" })
      .click();
    await expect
      .poll(async () =>
        (await fetchSandboxRequests(baseURL)).some(
          (request) =>
            request.method === "POST" &&
            request.path === "/api/notifications/1001/read"
        )
      )
      .toBe(true);
    await expect(inbox).not.toBeVisible();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("aligns read and unread encrypted notifications in the preview and full page", async ({
    page,
    baseURL,
  }, testInfo) => {
    const groupId = `0x${"1".repeat(64)}`;
    const handles = ["unread-sender", "read-sender"];
    await page.route("**/api/v2/notifications?*", async (route) => {
      const response = await route.fetch();
      const data: ApiNotificationsResponseV2 = await response.json();
      const query = new URL(route.request().url()).searchParams;
      if (!query.has("id_less_than")) {
        data.notifications.unshift(
          ...handles.map((handle, index) => ({
            id: 1010 - index,
            cause: ApiNotificationCause.E2EeMessage,
            created_at: Date.now() - index * 1000,
            read_at: index === 0 ? null : Date.now(),
            related_identity: {
              handle,
              id: handle,
              chain_id: null,
              pfp: "/favicon.png",
              level: 82,
              classification: ApiProfileClassification.Pseudonym,
              badges: {
                artist_of_memes: 0,
                artist_of_main_stage_submissions: 0,
              },
              primary_address: "0x0000000000000000000000000000000000000001",
            },
            related_drops: [],
            additional_context: { encrypted_group: groupId },
          }))
        );
      }
      await route.fulfill({ response, json: data });
    });

    const checkRows = async (surface: Page | Locator, compact: boolean) => {
      for (const [index, handle] of handles.entries()) {
        const row = surface.getByRole("article").filter({
          has: page.getByRole("link", { name: handle, exact: true }),
        });
        const sender = row.getByRole("link", { name: handle, exact: true });
        await expect(sender).toHaveAttribute("href", `/${handle}`, {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
        });
        await expect(row.getByRole("img", { name: "Level 82" })).toBeVisible();
        const chat = row.getByRole("link", {
          name: /^(Open encrypted chat|Set up Encrypted DMs)$/,
        });
        await expect(chat).toHaveAttribute(
          "href",
          `/messages/encrypted/${groupId}`
        );
        await expect(row.getByText("Unread", { exact: true })).toHaveCount(
          compact && index === 0 ? 1 : 0
        );

        await row.scrollIntoViewIfNeeded();
        const layout = await row.evaluate((element) => {
          const senderLink = element.querySelector(
            "a[href]:not([href^='/messages/'])"
          )!;
          const chatLink = element.querySelector("a[href^='/messages/']")!;
          const avatar = senderLink
            .querySelector("img")!
            .getBoundingClientRect();
          const sender = senderLink.getBoundingClientRect();
          const chat = chatLink.getBoundingClientRect();
          const lock = chatLink
            .querySelector("svg path")!
            .getBoundingClientRect();
          return {
            avatar: [avatar.width, avatar.height],
            avatarGap: sender.left - avatar.right,
            avatarTop: sender.top - avatar.top,
            chatTop: chat.top - sender.bottom,
            lockLeft: lock.left - sender.left,
            avatarOpensProfile:
              document
                .elementFromPoint(avatar.left + 20, avatar.top + 20)
                ?.closest("a") === senderLink,
            actionOpensChat:
              document
                .elementFromPoint(
                  chat.left + chat.width / 2,
                  chat.top + chat.height / 2
                )
                ?.closest("a") === chatLink,
            fullPageUnread:
              element
                .closest('[id^="feed-item-"]')
                ?.firstElementChild?.textContent?.trim() === "Unread",
          };
        });

        expect(layout.avatar).toEqual([40, 40]);
        expect(layout.avatarGap).toBeCloseTo(12, 0);
        expect(layout.avatarTop).toBeCloseTo(0, 0);
        expect(layout.chatTop).toBeCloseTo(0, 0);
        expect(Math.abs(layout.lockLeft)).toBeLessThanOrEqual(1);
        expect(layout.avatarOpensProfile).toBe(true);
        expect(layout.actionOpensChat).toBe(true);
        expect(layout.fullPageUnread).toBe(!compact && index === 0);
      }
    };

    if (testInfo.project.name === "web-desktop-chromium") {
      await page.goto("/waves", { waitUntil: "domcontentloaded" });
      await waitForRouteReady(page);
      await page
        .getByRole("link", { name: "Notifications", exact: true })
        .hover({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
      const preview = page.getByRole("region", {
        name: "Notifications",
        exact: true,
      });
      await checkRows(preview, true);
      await expect(preview.getByText(/mentioned you/).first()).toBeVisible();
      await captureSafeScreenshot(
        page,
        testInfo,
        "encrypted-notifications-preview"
      );
    }

    // Preserve the supplied read states while opening the full feed.
    await page.goto("/notifications?reload=true", {
      waitUntil: "domcontentloaded",
    });
    await waitForRouteReady(page);
    await checkRows(page, false);
    await expect(
      page.getByText("mentioned you", { exact: true }).first()
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await captureSafeScreenshot(page, testInfo, "encrypted-notifications-page");
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("forced colors keep keyboard focus and preference states distinguishable", async ({
    page,
    baseURL,
  }) => {
    await hideNextDevOverlay(page.context());
    await page.emulateMedia({
      forcedColors: "active",
      reducedMotion: "reduce",
    });
    await page.goto("/preferences", { waitUntil: "domcontentloaded" });
    await expectNotificationsPreferences(page);
    const all = page.getByRole("radio", { name: "All", exact: true });
    const essentialQuery = { name: "Essential", exact: true };
    const essential = preferenceControl(page, "radio", essentialQuery);
    await all.focus();
    await page.keyboard.press("ArrowDown");
    await expect(essential.input).toBeChecked();
    await expect(essential.input).toBeFocused();
    const row = page
      .getByRole("radio", essentialQuery)
      .locator("..")
      .locator(":scope > span");
    await expect(row).toHaveCSS("outline-style", "solid");
    await expect(row).toHaveCSS("outline-width", "2px");
    await expectVisibleMark(essential.track, essential.mark);

    await page.keyboard.press("ArrowUp");
    await expect(all).toBeChecked();
    await expect(essential.mark).toBeHidden();
    const {
      input: checkbox,
      track,
      mark: thumb,
    } = preferenceControl(page, "checkbox", {
      name: "Direct messages and wave activity",
    });
    await expect(checkbox).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(checkbox).toBeFocused();
    await expect(track).toHaveCSS("outline-style", "solid");
    await expect(track).toHaveCSS("outline-width", "2px");
    await expectVisibleMark(track, thumb);
    const on = await thumb.evaluate(
      (element) => element.getBoundingClientRect().x
    );
    await page.keyboard.press("Space");
    await expect(checkbox).not.toBeChecked();
    await expectVisibleMark(track, thumb);
    await expect
      .poll(() =>
        thumb.evaluate((element) => element.getBoundingClientRect().x)
      )
      .toBeLessThan(on);
    await page.keyboard.press("Space");
    await expect(checkbox).toBeChecked();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("desktop gears open notification preferences from the inbox and full feed", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop notifications headers"
    );
    await hideNextDevOverlay(page.context());
    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const bell = page.getByRole("link", { name: "Notifications", exact: true });
    await bell.hover({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
    const inbox = page.getByRole("region", {
      name: "Notifications",
      exact: true,
    });
    const inboxGear = inbox.getByRole("link", {
      name: "Notification preferences",
    });
    await expectPreferencesGearTarget(inboxGear);
    await inboxGear.click();
    await expect(inbox).not.toBeVisible();
    await expectNotificationsPreferences(page);

    await page.goto("/notifications", { waitUntil: "domcontentloaded" });
    const gear = page.getByRole("link", { name: "Notification preferences" });
    await expectPreferencesGearTarget(gear);
    await captureSafeScreenshot(page, testInfo, "desktop-notifications-page");
    await gear.click();
    await expectNotificationsPreferences(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("mobile app gear opens notification preferences from the filter row", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Mobile app notifications layout"
    );
    await hideNextDevOverlay(page.context());
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      baseURL
    );
    await page.goto("/notifications", { waitUntil: "domcontentloaded" });
    const gear = page.getByRole("link", { name: "Notification preferences" });
    const filter = page.getByRole("button", {
      name: "Filter notifications: All",
    });
    const gearBounds = await expectPreferencesGearTarget(gear);
    await expect(
      page.getByRole("heading", { name: "Notifications", level: 1 })
    ).toHaveCount(1);
    await expect(filter).toBeVisible();
    const filterBounds = (await filter.boundingBox())!;
    expect(gearBounds.x + gearBounds.width).toBeLessThan(filterBounds.x);
    expect(
      Math.abs(
        gearBounds.y +
          gearBounds.height / 2 -
          filterBounds.y -
          filterBounds.height / 2
      )
    ).toBeLessThanOrEqual(1);
    await expectNoHorizontalOverflow(page);
    await captureSafeScreenshot(
      page,
      testInfo,
      "mobile-app-notifications-page"
    );
    await gear.tap();
    await expectNotificationsPreferences(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("mobile bell keeps full-page navigation", async ({ page }, testInfo) => {
    // Desktop navigation and read actions are exercised by the two scenarios above.
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Mobile navigation"
    );
    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await page.getByRole("button", { name: "Open menu", exact: true }).click();
    const bell = page
      .getByRole("link", { name: "Notifications", exact: true })
      .last();
    await expect(bell).toBeVisible({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await bell.click();
    await expect(page).toHaveURL(/\/notifications$/, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(
      page.getByText("mentioned you", { exact: true }).first()
    ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
    await expect(
      page.getByRole("region", { name: "Notifications", exact: true })
    ).toHaveCount(0);
    await expectPreferencesGearTarget(
      page.getByRole("link", { name: "Notification preferences" })
    );
    await expectNoHorizontalOverflow(page);
    await captureSafeScreenshot(page, testInfo, "mobile-notifications-page");
  });
});
