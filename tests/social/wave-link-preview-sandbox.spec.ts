import type { Locator, Page } from "@playwright/test";
import type { ApiGroupFull } from "../../generated/models/ApiGroupFull";
import type { ApiWave } from "../../generated/models/ApiWave";
import { ApiDropModerationStatus } from "../../generated/models/ApiDropModerationStatus";
import { ApiWaveSubscriptionTargetAction } from "../../generated/models/ApiWaveSubscriptionTargetAction";
import {
  captureSafeScreenshot,
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import composerSandboxConstants from "../support/composerSandboxConstants.json";
import {
  expectNoUnsafeSandboxMutations,
  getSandboxApiOrigin,
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";
import { installSurfaceSimulation } from "../support/surfaceSimulation";

const WAVE_ID = "00000000-0000-4000-8000-000000000529";
const PREVIEW_ID = "00000000-0000-4000-8000-000000000533";
const CHAT_DROP_ID = "00000000-0000-4000-8000-000000000530";
const WAVE_NAME = "Follow The Repo";

async function installPreview(
  page: Page,
  baseURL: string | undefined,
  name = WAVE_NAME,
  following = true,
  sharedHref?: string
) {
  const response = await page.request.get(
    `${getSandboxApiOrigin(baseURL)}/api/waves/${WAVE_ID}`
  );
  expect(response.ok()).toBe(true);
  const wave: ApiWave = await response.json();
  const href = sharedHref ?? `${baseURL}/waves/${PREVIEW_ID}`;
  const preview: ApiWave = {
    ...wave,
    id: PREVIEW_ID,
    name,
    subscribed_actions: following
      ? [ApiWaveSubscriptionTargetAction.DropCreated]
      : [],
  };
  wave.description_drop.parts = [
    {
      part_id: 1,
      content: href,
      media: [],
      attachments: [],
      quoted_drop: null,
    },
  ];
  wave.description_drop.moderation = {
    status: ApiDropModerationStatus.Visible,
    can_view: true,
  };
  await page.route("**/api/open-graph**", (route) =>
    route.fulfill({ json: {} })
  );
  await page.route(`**/api/waves/${WAVE_ID}`, (route) =>
    route.fulfill({ json: wave })
  );
  await page.route(`**/api/waves/${PREVIEW_ID}`, (route) =>
    route.fulfill({ json: preview })
  );
  await page.route(`**/api/v2/waves/${WAVE_ID}/drops?*`, async (route) => {
    const upstream = await route.fetch();
    const data = await upstream.json();
    data.drops = data.drops.map((drop: { id: string }) =>
      drop.id === CHAT_DROP_ID ? { ...drop, content: href } : drop
    );
    await route.fulfill({ response: upstream, json: data });
  });
}

async function expectReadablePreview(card: Locator) {
  const title = card.getByText(WAVE_NAME, { exact: true });
  await expect(title).toBeVisible({
    timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  });
  const following = card.getByRole("button", {
    name: "Following",
    exact: true,
  });
  await expect(following).toBeVisible();
  const readLayout = async () => {
    const titleBox = await title.evaluate((el) => {
      const { y, height } = el.getBoundingClientRect();
      return {
        y,
        height,
        width: el.clientWidth,
        contentWidth: el.scrollWidth,
        lineHeight: Number.parseFloat(getComputedStyle(el).lineHeight),
      };
    });
    const followBox = await following.evaluate((el) => {
      const { y, width, height } = el.getBoundingClientRect();
      return { y, width, height };
    });
    return { titleBox, followBox };
  };
  let layout = await readLayout();
  // Hydration may replace the preview after a visibility check. Measure
  // laid-out nodes before applying the same title and control constraints.
  await expect
    .poll(
      async () => {
        layout = await readLayout();
        return (
          layout.titleBox.height > 0 &&
          Number.isFinite(layout.titleBox.lineHeight) &&
          layout.followBox.width > 0 &&
          layout.followBox.height > 0
        );
      },
      { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
    )
    .toBe(true);
  const { titleBox, followBox } = layout;
  // The short name should fit in full on one line, regardless of font metrics.
  expect(titleBox.contentWidth).toBeLessThanOrEqual(titleBox.width);
  expect(titleBox.height).toBeLessThanOrEqual(titleBox.lineHeight);
  expect(followBox.width).toBeGreaterThanOrEqual(80);
  expect(followBox.height).toBeGreaterThanOrEqual(24);
  await expect(title).toHaveCSS("white-space", "nowrap");
  return { titleBox, followBox };
}

test.describe("Embedded wave preview sandbox @auth @local-only", () => {
  test("keeps an X GIF still for reduced motion and plays inline on request", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    const url = "https://x.com/artist/status/42";
    const videoUrl = "https://video.twimg.com/tweet_video/fixture.mp4";
    const thumb = "https://pbs.twimg.com/tweet_video_thumb/fixture12345678";
    const posterUrl = `${thumb}?format=webp&name=large`;
    const smallPoster = `${thumb}?format=webp&name=small`;
    const preview = {
      tweetId: "42",
      url,
      text: "Animation fixture",
      mediaVideoUrl: videoUrl,
      mediaPosterUrl: posterUrl,
      media: [{ type: "video", isAnimatedGif: true, posterUrl, videoUrl }],
    };
    if (isMobile) await page.setViewportSize({ width: 320, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await installPreview(page, baseURL, WAVE_NAME, true, url);
    await page.route("**/api/twitter/preview", (route) =>
      route.fulfill({ json: { results: { [url]: preview }, errors: {} } })
    );
    const posterRequests: string[] = [];
    await page.route(`${thumb}*`, (route) => {
      posterRequests.push(route.request().url());
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="96"><rect width="64" height="96" fill="gray"/></svg>',
      });
    });
    await page.route(videoUrl, (route) =>
      route.fulfill({
        path: "tests/media/fixtures/portrait.mp4",
        contentType: "video/mp4",
      })
    );
    await page.goto(`/waves/${WAVE_ID}`, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const card = page
      .getByRole("region", { name: "Wave chat file upload area" })
      .getByTestId("twitter-post-preview");
    const video = card.getByTestId("twitter-gif");
    await card.scrollIntoViewIfNeeded();
    const poster = card.getByRole("img", { name: preview.text });
    await expect(poster).toBeVisible();
    await expect(poster).toHaveJSProperty("naturalWidth", 64);
    await expect(video).toHaveJSProperty("paused", true);
    const frame = await video.boundingBox();
    const mediaLink = card.getByRole("link", { name: preview.text });
    expect((await mediaLink.boundingBox())?.width).toBeCloseTo(frame!.width, 0);
    const play = card.getByRole("button", { name: "Play animation" });
    await mediaLink.focus();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(
      card.getByRole("button", { name: "Pause animation" })
    ).toBeVisible();
    await expect(mediaLink).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(video).toHaveJSProperty("paused", true);
    await expect(mediaLink).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(play).toBeFocused();
    await expect(play).toHaveCSS("outline-style", "solid");
    const target = await play.boundingBox();
    expect(target?.width).toBeGreaterThanOrEqual(24);
    expect(target?.height).toBeGreaterThanOrEqual(24);
    await page.keyboard.press("Enter");
    await expect
      .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
      .toBeGreaterThan(0);
    await expect(video).toHaveCSS("object-fit", "contain");
    await expect(video).toHaveJSProperty("muted", true);
    await expect(video).toHaveJSProperty("loop", true);
    expect((await video.boundingBox())?.height).toBeCloseTo(frame!.height, 0);
    const pause = card.getByRole("button", { name: "Pause animation" });
    await expect(pause).toBeFocused();
    await expect(pause).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Shift+Tab");
    await expect(mediaLink).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(pause).toBeFocused();
    await page.keyboard.press("Space");
    await expect(video).toHaveJSProperty("paused", true);
    expect(posterRequests).toEqual([smallPoster]);
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps an unavailable Foundation NFT identifiable and openable without a large empty frame", async ({
    page,
    baseURL,
  }, testInfo) => {
    const href =
      "https://www.foundation.app/mint/eth/0x330e35276fc1f8cd4f6e4039dd0e3ebe7389d86f/1";
    await installPreview(page, baseURL, WAVE_NAME, true, href);
    await page.route("**/api/nft-link?*", (route) =>
      route.fulfill({
        json: {
          is_enrichable: true,
          validation_error: null,
          data: {
            canonical_id: "FOUNDATION:eth:token:1",
            platform: "FOUNDATION",
            name: null,
            media_uri: null,
            last_error_message: "MEDIA_UNAVAILABLE",
          },
        },
      })
    );
    await page.goto(`/waves/${WAVE_ID}`, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const card = page
      .getByRole("region", { name: "Wave chat file upload area" })
      .getByTestId("marketplace-preview-unavailable");
    await expect(
      card.getByText("Foundation · Token #1", { exact: true })
    ).toBeVisible();
    await expect(
      card.getByText("Ethereum · 0x330e…d86f", { exact: true })
    ).toBeVisible();
    await expect(
      card.getByText("Preview unavailable", { exact: true })
    ).toHaveCount(1);
    await expect(
      card.getByRole("link", { name: /Open Foundation/ })
    ).toHaveAttribute("href", href);
    await expect(
      card.getByRole("button", { name: "Copy link", exact: true })
    ).toBeVisible();
    await expect(
      card.getByTestId("marketplace-preview-unavailable-media")
    ).toHaveCount(0);
    expect(await card.evaluate((el) => el.clientHeight)).toBeLessThan(260);
    // Compact grids can be narrow even on a desktop viewport. Keep the
    // identity readable and place actions beneath it at that container width.
    await card.evaluate((el) => {
      el.style.width = "230px";
      el.style.maxWidth = "100%";
    });
    await expect(
      page
        .getByRole("region", { name: "Wave chat file upload area" })
        .getByTestId("marketplace-preview-unavailable")
        .locator(":scope > div")
    ).toHaveCSS("flex-direction", "column");
    const titleBox = await card
      .getByTestId("marketplace-fallback-title")
      .boundingBox();
    const actionsBox = await card
      .getByTestId("marketplace-preview-unavailable-actions")
      .boundingBox();
    expect(titleBox).not.toBeNull();
    expect(actionsBox).not.toBeNull();
    expect(titleBox!.width).toBeGreaterThanOrEqual(100);
    expect(actionsBox!.y).toBeGreaterThanOrEqual(
      titleBox!.y + titleBox!.height
    );
    await expectNoHorizontalOverflow(page);
    await captureSafeScreenshot(page, testInfo, "foundation-link-fallback");
    await expectNoUnsafeSandboxMutations(baseURL);
  });
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Wave previews require the isolated mock API runner."
  );

  test("shows Network as the group preview title and retains the group details", async ({
    page,
    baseURL,
  }, testInfo) => {
    const groupId = composerSandboxConstants.previewGroupId;
    const groupHref = `/network?page=1&group=${groupId}`;
    const groupResponse = await page.request.get(
      `${getSandboxApiOrigin(baseURL)}/api/groups/${groupId}`
    );
    expect(groupResponse.ok()).toBe(true);
    const group: ApiGroupFull = await groupResponse.json();
    await installPreview(
      page,
      baseURL,
      WAVE_NAME,
      true,
      new URL(groupHref, baseURL).href
    );
    await page.goto(`/waves/${WAVE_ID}`, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);

    const chat = page.getByRole("region", {
      name: "Wave chat file upload area",
    });
    const title = chat.getByRole("link", { name: "Network", exact: true });
    await expect(title).toHaveAttribute("href", groupHref, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(title).toHaveText("Network");
    await expect(title).toHaveAttribute("title", "Network");
    await expect(title).toHaveAccessibleDescription(/>= 100.*Created /);
    await expect(chat.getByText(group.name, { exact: true })).toHaveCount(0);
    const criterion = chat.getByText(">= 100", { exact: true });
    await expect(criterion).toBeVisible();
    await criterion.scrollIntoViewIfNeeded();
    const bodyLink = await criterion.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return document
        .elementFromPoint(x + width / 2, y + height / 2)
        ?.closest("a")
        ?.getAttribute("href");
    });
    expect(bodyLink).toBe(groupHref);
    await expect(chat.getByText(/^Created /)).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await captureSafeScreenshot(page, testInfo, "network-group-preview");
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps a shared NFT preview openable and copyable without a price on iOS", async ({
    page,
    baseURL,
  }) => {
    const listing = "https://manifold.xyz/@creator/id/123";
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      baseURL
    );
    await installPreview(page, baseURL, WAVE_NAME, true, listing);
    await page.route("**/api/nft-link?*", (route) =>
      route.fulfill({
        json: {
          is_enrichable: true,
          validation_error: null,
          data: {
            name: "Sample listing",
            price: "1",
            price_currency: "ETH",
            media_uri: `${baseURL}/6529.png`,
          },
        },
      })
    );
    await page.goto(`/waves/${WAVE_ID}`, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const chat = page.getByRole("region", {
      name: "Wave chat file upload area",
    });
    const card = chat.getByTestId("manifold-item-card");
    await expect(
      card.getByText("Sample listing", { exact: true })
    ).toBeVisible();
    await expect(card.getByTestId("manifold-item-media")).toBeVisible();
    await expect(card).toHaveAccessibleName("Open on Manifold");
    await expect(card).toHaveAttribute("tabindex", "0");
    await expect(
      card.getByRole("button", { name: "Copy listing link" })
    ).toBeVisible();
    await expect(card.getByTestId("marketplace-item-cta-link")).toHaveCount(0);
    await expect(card.getByText(/^(1(?: ETH)?|ETH)$/)).toHaveCount(0);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps names readable in description cards and chat at narrow and wide widths", async ({
    page,
    baseURL,
  }, testInfo) => {
    await installPreview(page, baseURL);
    await page.goto(`/waves/${WAVE_ID}`, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const card = page
      .getByRole("region", { name: "Wave chat file upload area" })
      .getByRole("link", {
        name: `View wave ${WAVE_NAME}`,
        exact: true,
      })
      .locator("..");
    await expectReadablePreview(card);

    if (testInfo.project.name === "web-desktop-chromium") {
      await page.setViewportSize({ width: 1440, height: 1000 });
      const details = page.getByRole("complementary", { name: "Wave details" });
      if (!(await details.isVisible())) {
        await page
          .getByRole("button", { name: "Show right sidebar", exact: true })
          .click();
      }
      const sidebarCard = page
        .getByRole("complementary", { name: "Wave details" })
        .getByRole("link", {
          name: `View wave ${WAVE_NAME}`,
          exact: true,
        })
        .locator("..");
      const { titleBox, followBox } = await expectReadablePreview(sidebarCard);
      expect(followBox.y).toBeGreaterThan(titleBox.y + titleBox.height);
      await captureSafeScreenshot(
        page,
        testInfo,
        "wave-preview-desktop-sidebar"
      );
    } else {
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await expectReadablePreview(card);
        await expectNoHorizontalOverflow(page);
      }
      await captureSafeScreenshot(page, testInfo, "wave-preview-mobile-chat");
    }
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps the profile hover card within narrow mouse viewports", async ({
    page,
    baseURL,
  }, testInfo) => {
    await page.route("**/api/open-graph**", (route) =>
      route.fulfill({ json: {} })
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/waves/${WAVE_ID}`, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const trigger = page.getByRole("main").getByRole("link", {
      name: "playwright",
      exact: true,
    });
    const cardName = "User profile for playwright";
    const card = page.getByRole("dialog", { name: cardName });

    if (testInfo.project.name === "web-mobile-chromium") {
      await trigger.press("ArrowDown");
      await expect(card).toHaveCount(0);
    } else {
      const content = page
        .getByRole("dialog", { name: cardName })
        .locator(":scope > div")
        .first();
      for (const { width, padding, cardWidth, bodyWidth } of [
        { width: 1440, padding: "16px", cardWidth: "336px", bodyWidth: 304 },
        {
          width: 768,
          padding: "10px 14px",
          cardWidth: "332px",
          bodyWidth: 304,
        },
        {
          width: 320,
          padding: "10px 14px",
          cardWidth: "304px",
          bodyWidth: 276,
        },
      ]) {
        await page.setViewportSize({ width, height: 900 });
        await trigger.press("ArrowDown");
        await expect(content).toHaveCSS("padding", padding);
        await expect(content).toHaveCSS("width", cardWidth);
        await expect(content).toBeInViewport({ ratio: 1 });
        const body = await content.evaluate((element) => {
          const inner = element.firstElementChild;
          return { width: inner?.clientWidth, scrollWidth: inner?.scrollWidth };
        });
        expect(body).toEqual({ width: bodyWidth, scrollWidth: bodyWidth });
        await page.keyboard.press("Escape");
        await expect(card).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }
    }

    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("contains long unbroken names and preserves an independent follow action", async ({
    page,
    baseURL,
  }, testInfo) => {
    const name = "Wave".repeat(40);
    await installPreview(page, baseURL, name, false);
    await page.route(`**/api/waves/${PREVIEW_ID}/subscriptions`, (route) =>
      route.fulfill({ json: { actions: ["DROP_CREATED"] } })
    );
    await page.goto(`/waves/${WAVE_ID}`, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const card = page
      .getByRole("region", { name: "Wave chat file upload area" })
      .getByRole("link", { name: `View wave ${name}`, exact: true })
      .locator("..");
    const title = card.getByText(name, { exact: true });
    await expect(title).toBeVisible();
    await expect(title).toHaveCSS("text-overflow", "ellipsis");
    await expect(title).toHaveCSS("white-space", "nowrap");
    await expect
      .poll(() =>
        title.evaluate(
          (el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth
        )
      )
      .toBe(true);
    await expectNoHorizontalOverflow(page);
    const route = page.url();
    const follow = card.getByRole("button", { name: "Follow", exact: true });
    if (testInfo.project.name === "web-mobile-chromium") {
      await follow.tap();
    } else {
      await follow.focus();
      await page.keyboard.press("Enter");
    }
    await expect(
      card.getByRole("button", { name: "Following", exact: true })
    ).toBeVisible();
    expect(page.url()).toBe(route);
    await captureSafeScreenshot(page, testInfo, "long-wave-preview");
    await expectNoUnsafeSandboxMutations(baseURL);
  });
});
