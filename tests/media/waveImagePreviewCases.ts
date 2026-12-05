import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import type { ApiDropV2 } from "../../generated/models/ApiDropV2";
import { ApiDropMainType } from "../../generated/models/ApiDropMainType";
import type { ApiWaveOverview } from "../../generated/models/ApiWaveOverview";
import type { ApiWave } from "../../generated/models/ApiWave";
import composerSandboxConstants from "../support/composerSandboxConstants.json";
import {
  downloadControlName,
  installSurfaceSimulation,
  NATIVE_MEDIA_DOWNLOAD_CONTROL_NAME,
} from "../support/surfaceSimulation";
import {
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import {
  dismissNextDevTools,
  getSandboxApiOrigin,
} from "../support/localSandbox";

const WAVE_ID = "00000000-0000-4000-8000-000000000529";
const DROP_ID = "00000000-0000-4000-8000-000000000530";
const MEDIA_ROOT =
  "https://d3lqz0a4bldqgf.cloudfront.net/drops/preview-safety/";

async function fetchSandboxDrop(page: Page, baseURL: string | undefined) {
  const apiOrigin = getSandboxApiOrigin(baseURL);
  const response = await page.request.get(
    `${apiOrigin}/api/v2/waves/${WAVE_ID}/drops`
  );
  expect(response.ok()).toBe(true);
  const feed = (await response.json()) as {
    wave: ApiWaveOverview;
    drops: ApiDropV2[];
  };
  const source = feed.drops.find((drop) => drop.id === DROP_ID);
  if (!source) throw new Error("Image fixture requires the sandbox drop");
  return { apiOrigin, feed, source };
}

async function expectSubmissionGifLoadingLayout(
  hero: Locator,
  qualityLabel = "View original"
) {
  const loader = hero.getByRole("status", {
    name: "Loading image",
    exact: true,
  });
  await expect(loader).toBeVisible();
  const frame = hero
    .getByRole("img", { name: "Drop media", exact: true, includeHidden: true })
    .locator("xpath=ancestor::*[@data-artwork-image-frame]");
  const frameBox = await frame.boundingBox();
  const loaderBox = await loader.boundingBox();
  const spinnerBox = await hero
    .getByRole("status", { name: "Loading image", exact: true })
    .locator('[aria-hidden="true"]')
    .boundingBox();
  expect(frameBox).not.toBeNull();
  expect(loaderBox).not.toBeNull();
  expect(spinnerBox).not.toBeNull();
  for (const axis of ["x", "y", "width", "height"] as const) {
    expect(Math.abs(loaderBox![axis] - frameBox![axis])).toBeLessThanOrEqual(1);
  }
  expect(
    Math.abs(
      spinnerBox!.x +
        spinnerBox!.width / 2 -
        (loaderBox!.x + loaderBox!.width / 2)
    )
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(
      spinnerBox!.y +
        spinnerBox!.height / 2 -
        (loaderBox!.y + loaderBox!.height / 2)
    )
  ).toBeLessThanOrEqual(1);
  await expect(
    hero.getByRole("button", { name: qualityLabel, exact: true })
  ).toBeEnabled();
}

// Parent suites supply the local-only mutation guard and desktop/touch projects.
// Pixel-budget arithmetic belongs in the resizer tests.
export function defineSubmissionArtworkPreviewTests() {
  for (const { extension, animationUnavailable, nativeApp } of [
    { extension: "jpg", animationUnavailable: false, nativeApp: false },
    { extension: "gif", animationUnavailable: false, nativeApp: false },
    { extension: "gif", animationUnavailable: true, nativeApp: false },
    { extension: "gif", animationUnavailable: true, nativeApp: true },
  ] as const) {
    test(`shows artwork HD in both views and preserves description lines for ${extension}${animationUnavailable ? " with unavailable animated previews" : ""}${nativeApp ? " in the native mobile app" : ""}`, async ({
      page,
      baseURL,
    }) => {
      const automaticOriginal = animationUnavailable;
      if (nativeApp)
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          baseURL
        );
      const { apiOrigin, feed, source } = await fetchSandboxDrop(page, baseURL);
      const memesWaveId = composerSandboxConstants.linkedDropMemesWaveId;
      const waveResponse = await page.request.get(
        `${apiOrigin}/api/waves/${WAVE_ID}`
      );
      expect(waveResponse.ok()).toBe(true);
      const wave = (await waveResponse.json()) as ApiWave;
      const submissionWave = { ...feed.wave, id: memesWaveId };
      const original = `${MEDIA_ROOT}artwork.${extension}`;
      const description =
        "First photographic line\nSecond photographic line\n\nA separate paragraph";
      const metadata = [{ data_key: "description", data_value: description }];
      const drop: ApiDropV2 = {
        ...source,
        wave: submissionWave,
        title: "Artwork quality fixture",
        content: "",
        drop_type: ApiDropMainType.Submission,
        priority_metadata: metadata,
        media: [
          {
            url: original,
            mime_type: extension === "gif" ? "image/gif" : "image/jpeg",
          },
        ],
      };
      const headers = { "access-control-allow-origin": "*" };
      await page.route("**/api/open-graph**", (route) =>
        route.fulfill({ headers, json: { results: {} } })
      );
      await page.route(`${apiOrigin}/api/settings`, (route) =>
        route.fulfill({ headers, json: { memes_wave_id: memesWaveId } })
      );
      await page.route(`${apiOrigin}/api/waves/${memesWaveId}`, (route) =>
        route.fulfill({ headers, json: { ...wave, id: memesWaveId } })
      );
      await page.route(`${apiOrigin}/api/v2/drops?**`, (route) => {
        const ids =
          new URL(route.request().url()).searchParams.get("ids")?.split(",") ??
          [];
        if (!ids.includes(DROP_ID)) return route.fallback();
        return route.fulfill({
          headers,
          json: { data: [drop], page: 1, next: false },
        });
      });
      await page.route(
        `${apiOrigin}/api/v3/waves/${memesWaveId}/drops/${DROP_ID}/competition-context`,
        (route) =>
          route.fulfill({ headers, json: { competition: null, entry: null } })
      );
      await page.route(`${apiOrigin}/api/v2/drops/${DROP_ID}`, (route) =>
        route.fulfill({ headers, json: { drop, wave: submissionWave } })
      );
      await page.route(
        `${apiOrigin}/api/v2/drops/${DROP_ID}/metadata`,
        (route) => route.fulfill({ headers, json: metadata })
      );
      await page.route(`${apiOrigin}/api/v2/waves/${WAVE_ID}/drops*`, (route) =>
        route.fulfill({ headers, json: { ...feed, drops: [drop] } })
      );
      await page.route("**/_next/image?**", (route) => {
        if (
          !new URL(route.request().url()).searchParams
            .get("url")
            ?.startsWith(MEDIA_ROOT)
        )
          return route.fallback();
        return route.fulfill({
          contentType: "image/png",
          path: path.resolve("public/test-wave-icon.png"),
        });
      });
      const directOriginalRequests: string[] = [];
      const rejectedAnimatedPreviews: string[] = [];
      let releaseOriginal: () => void = () => undefined;
      const originalGate = new Promise<void>((resolve) => {
        releaseOriginal = resolve;
      });
      let releaseGifPreviews: () => void = () => undefined;
      const gifPreviewGate = new Promise<void>((resolve) => {
        releaseGifPreviews = resolve;
      });
      await page.route(`${MEDIA_ROOT}**`, async (route) => {
        if (extension === "gif") await gifPreviewGate;
        if (animationUnavailable && route.request().url().includes("_gifv2/")) {
          rejectedAnimatedPreviews.push(route.request().url());
          return route.fulfill({
            status: 422,
            json: { error: "DECODED_IMAGE_TOO_LARGE" },
          });
        }
        const isOriginal = route.request().url() === original;
        if (isOriginal) directOriginalRequests.push(original);
        if (isOriginal && animationUnavailable) await originalGate;
        const animation = isOriginal && extension === "gif";
        return route.fulfill({
          contentType: animation ? "image/gif" : "image/png",
          path: path.resolve(
            animation
              ? "tests/media/fixtures/animation.gif"
              : "public/test-wave-icon.png"
          ),
        });
      });
      await page.goto(`/waves/${WAVE_ID}?drop=${DROP_ID}`, {
        waitUntil: "domcontentloaded",
      });
      await waitForRouteReady(page);
      await dismissNextDevTools(page);
      // Keep the artwork scope stable while HD hides its optimized preview.
      const hero = page
        .getByRole("img", {
          name: "Drop media",
          exact: true,
          includeHidden: true,
        })
        .locator("xpath=ancestor::*[@data-image-artwork]");
      const preview = hero.getByRole("img", {
        name: "Drop media",
        exact: true,
        includeHidden: true,
      });
      // Route readiness covers the shell; the submission panel fetches separately.
      // Keep previews gated until its artwork frame has mounted.
      try {
        await expect(hero).toBeVisible({ timeout: 30000 });
        if (extension === "gif") {
          await expectSubmissionGifLoadingLayout(hero);
        }
      } finally {
        releaseGifPreviews();
      }
      if (automaticOriginal) {
        try {
          await expect
            .poll(() => directOriginalRequests.length)
            .toBeGreaterThan(0);
          await expect(preview).toBeVisible();
          await expectSubmissionGifLoadingLayout(hero, "View optimized");
          await expect(
            hero.getByRole("status", {
              name: "Loading original GIF",
              exact: true,
            })
          ).toHaveCount(0);
        } finally {
          releaseOriginal();
        }
        await expect(
          hero.getByRole("img", { name: "Original GIF animation", exact: true })
        ).toBeVisible();
        await expect(preview).toBeHidden();
        expect(rejectedAnimatedPreviews).toEqual(
          expect.arrayContaining([
            `${MEDIA_ROOT}AUTOx1080_gifv2/artwork.gif`,
            `${MEDIA_ROOT}AUTOx450_gifv2/artwork.gif`,
          ])
        );
      } else {
        await expect(preview).toBeVisible();
      }
      await expect
        .poll(() =>
          preview.evaluate((img: HTMLImageElement) => img.naturalWidth)
        )
        .toBeGreaterThan(0);
      if (extension === "jpg") {
        const previewUrl = new URL(
          (await preview.getAttribute("src"))!,
          page.url()
        );
        expect(previewUrl.pathname).toMatch(/\/_next\/image$/);
        expect(previewUrl.searchParams.get("url")).toBe(original);
        expect(previewUrl.searchParams.get("q")).toBe("100");
        await expect(preview).toHaveAttribute("srcset", /w=1920/);
      } else if (!animationUnavailable) {
        await expect(preview).toHaveAttribute("src", /AUTOx1080_gifv2/);
      }
      if (automaticOriginal)
        expect(directOriginalRequests.length).toBeGreaterThan(0);
      else expect(directOriginalRequests).toEqual([]);
      await expect(
        hero.getByRole("status", { name: "Loading image", exact: true })
      ).toHaveCount(0);
      const paragraph = page
        .getByRole("paragraph")
        .filter({ hasText: "First photographic line" });
      await expect(paragraph).toHaveCSS("white-space", "pre-wrap");
      expect(await paragraph.textContent()).toBe(description);
      const qualityLabel = automaticOriginal
        ? "View optimized"
        : "View original";
      const inlineToggle = hero.getByRole("button", {
        name: qualityLabel,
        exact: true,
      });
      await expect(inlineToggle).toBeVisible();
      await expect(
        hero
          .getByRole("button", {
            name: qualityLabel,
            exact: true,
          })
          .locator("..")
          .getByRole("button")
          .first()
      ).toHaveAccessibleName(qualityLabel);
      if (!automaticOriginal) {
        await hero
          .getByRole("button", { name: "View original", exact: true })
          .click();
      }
      const originalAlt =
        extension === "gif" ? "Original GIF animation" : "Original image";
      const inlineOriginal = hero.getByRole("img", {
        name: originalAlt,
        exact: true,
      });
      await expect(inlineOriginal).toBeVisible();
      await expect(preview).toBeHidden();
      expect(directOriginalRequests.length).toBeGreaterThan(0);
      await hero
        .getByRole("button", { name: "Open image preview", exact: true })
        .click();
      const popupToggle = page
        .getByRole("button", { name: "View optimized", exact: true })
        .last();
      await expect(popupToggle).toBeVisible();
      await expect(popupToggle).toHaveAttribute("aria-pressed", "true");
      await expect(
        page
          .getByRole("button", { name: "View optimized", exact: true })
          .last()
          .locator("..")
          .getByRole("button")
          .first()
      ).toHaveAccessibleName("View optimized");
      await popupToggle.click();
      await expect(preview).toBeVisible();
      const popupPreview = page.getByRole("img", {
        name: "Expanded image preview",
        exact: true,
      });
      await expect(popupPreview).toBeVisible();
      if (extension === "jpg")
        await expect(popupPreview).toHaveAttribute("src", /q=100/);
      await page
        .getByRole("button", { name: "View original", exact: true })
        .last()
        .click();
      await expect(
        page.getByRole("img", { name: originalAlt, exact: true }).last()
      ).toBeVisible();
      await page
        .getByTestId("modal-backdrop")
        .click({ position: { x: 5, y: 5 } });
      await expect(inlineOriginal).toBeVisible();
      await hero
        .getByRole("button", { name: "View optimized", exact: true })
        .click();
      await expect(preview).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  }
}

export function defineWaveImagePreviewTests() {
  defineSubmissionArtworkPreviewTests();

  test("opens preview and additional images above the Memes drop detail view", async ({
    page,
    baseURL,
  }, testInfo) => {
    const { apiOrigin, feed, source } = await fetchSandboxDrop(page, baseURL);
    const images = [`${MEDIA_ROOT}preview.jpg`, `${MEDIA_ROOT}supporting.jpg`];
    const metadata = [
      {
        data_key: "additional_media",
        data_value: JSON.stringify({
          preview_image: images[0],
          artwork_commentary_media: [images[1]],
        }),
      },
    ];
    const drop: ApiDropV2 = {
      ...source,
      title: "Supplemental media fixture",
      drop_type: ApiDropMainType.Submission,
      priority_metadata: metadata,
    };
    const headers = { "access-control-allow-origin": "*" };
    await page.route(`${apiOrigin}/api/settings`, (route) =>
      route.fulfill({ headers, json: { memes_wave_id: WAVE_ID } })
    );
    await page.route(`${apiOrigin}/api/v2/drops/${DROP_ID}`, (route) =>
      route.fulfill({ headers, json: { drop, wave: feed.wave } })
    );
    await page.route(`${apiOrigin}/api/v2/drops/${DROP_ID}/metadata`, (route) =>
      route.fulfill({ headers, json: metadata })
    );
    await page.route(`${apiOrigin}/api/v2/waves/${WAVE_ID}/drops*`, (route) =>
      route.fulfill({ headers, json: { ...feed, drops: [drop] } })
    );
    await page.route(`${MEDIA_ROOT}**`, (route) =>
      route.fulfill({
        contentType: "image/png",
        path: path.resolve("public/test-wave-icon.png"),
      })
    );
    await page.goto(`/waves/${WAVE_ID}?drop=${DROP_ID}`, {
      waitUntil: "domcontentloaded",
    });
    await waitForRouteReady(page);
    await dismissNextDevTools(page);

    for (const heading of ["Preview Image", "Additional Media"]) {
      const section = page
        .getByRole("heading", { name: heading, exact: true })
        .locator("..");
      const trigger = section.getByRole("button", {
        name: /^Open (preview image|additional media \d+)$/,
      });
      await trigger.scrollIntoViewIfNeeded();
      await trigger.click();
      const expanded = page.getByRole("img", {
        name: "Expanded image preview",
      });
      await expect(expanded).toBeVisible();
      await expect(expanded).toHaveAttribute("src", /AUTOx1080/);
      await expect(
        page
          .getByRole("button", {
            name: downloadControlName(
              testInfo.project.name,
              "Download media",
              NATIVE_MEDIA_DOWNLOAD_CONTROL_NAME
            ),
          })
          .last()
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Open in new tab" }).last()
      ).toBeVisible();
      await page.getByRole("button", { name: "Close media" }).click();
      await expect(expanded).toBeHidden();
      // The image viewer must close without also closing its underlying drop.
      await expect(
        section.getByRole("heading", { name: heading, exact: true })
      ).toBeVisible();
    }
    await expectNoHorizontalOverflow(page);
  });

  test("keeps failed still and non-upload GIF previews off original files until requested", async ({
    page,
    baseURL,
  }, testInfo) => {
    const { apiOrigin, feed, source } = await fetchSandboxDrop(page, baseURL);
    const nonDropGifRoot = MEDIA_ROOT.replace("/drops/", "/images/");
    const originals = [`${MEDIA_ROOT}large.jpg`, `${nonDropGifRoot}long.gif`];
    const matchesPreview = (url: URL) =>
      url.href.startsWith(MEDIA_ROOT) || url.href.startsWith(nonDropGifRoot);
    const drop: ApiDropV2 = {
      ...source,
      title: "Preview safety fixture",
      content: "",
      drop_type: ApiDropMainType.Submission,
      wave: feed.wave,
      media: originals.map((url, index) => ({
        url,
        mime_type: index === 0 ? "image/jpeg" : "image/gif",
      })),
    };
    const headers = { "access-control-allow-origin": "*" };
    await page.route("**/api/open-graph", (route) =>
      route.fulfill({ headers, json: { results: {} } })
    );
    await page.route(`${apiOrigin}/api/settings`, (route) =>
      route.fulfill({
        headers,
        json: { memes_wave_id: composerSandboxConstants.linkedDropMemesWaveId },
      })
    );
    await page.route(`${apiOrigin}/api/v2/drops?**`, (route) => {
      const ids = new URL(route.request().url()).searchParams
        .get("ids")
        ?.split(",");
      if (!ids?.includes(DROP_ID)) return route.fallback();
      return route.fulfill({
        headers,
        json: { data: [drop], page: 1, next: false },
      });
    });
    await page.route(`${apiOrigin}/api/v2/drops/${DROP_ID}`, (route) =>
      route.fulfill({ headers, json: { drop, wave: feed.wave } })
    );
    await page.route(
      `${apiOrigin}/api/v3/waves/${WAVE_ID}/drops/${DROP_ID}/competition-context`,
      (route) =>
        route.fulfill({ headers, json: { competition: null, entry: null } })
    );
    await page.route(`${apiOrigin}/api/v2/drops/${DROP_ID}/metadata`, (route) =>
      route.fulfill({ headers, json: [] })
    );
    await page.route(`${apiOrigin}/api/v2/waves/${WAVE_ID}/drops*`, (route) =>
      route.fulfill({ headers, json: { ...feed, drops: [drop] } })
    );
    const requests: string[] = [];
    page.on("request", (request) => {
      if (matchesPreview(new URL(request.url()))) requests.push(request.url());
    });
    let releasePreviews = () => {};
    const previewResponseGate = new Promise<void>((resolve) => {
      releasePreviews = resolve;
    });
    await page.route(matchesPreview, async (route) => {
      await previewResponseGate;
      await route.fulfill({ status: 422, body: "Preview unavailable" });
    });
    // The submission's responsive still preview also falls back on optimizer
    // failure. Intercept it so this fixture never depends on a live CDN source.
    await page.route("**/_next/image?**", (route) => {
      if (
        !new URL(route.request().url()).searchParams
          .get("url")
          ?.startsWith(MEDIA_ROOT)
      )
        return route.fallback();
      return route.fulfill({ status: 422, body: "Preview unavailable" });
    });
    try {
      await page.goto(`/waves/${WAVE_ID}?drop=${DROP_ID}`, {
        waitUntil: "domcontentloaded",
      });
      await waitForRouteReady(page);
      await dismissNextDevTools(page);
      const inlineLoader = page
        .getByRole("status", {
          name: "Loading image",
          exact: true,
        })
        .last();
      await expect(inlineLoader).toBeVisible();
      const bounds = await inlineLoader.evaluate((element) => {
        const placeholder = element.getBoundingClientRect();
        const frame = element.parentElement!.getBoundingClientRect();
        const maxSize =
          16 *
          Number.parseFloat(
            getComputedStyle(document.documentElement).fontSize
          );
        return {
          width: placeholder.width,
          height: placeholder.height,
          maxWidth: Math.min(maxSize, frame.width),
          maxHeight: Math.min(maxSize, frame.height),
          x: placeholder.x - frame.x,
          y: placeholder.y - frame.y,
        };
      });
      expect(bounds.width).toBeGreaterThan(0);
      expect(bounds.height).toBeGreaterThan(0);
      expect(Math.abs(bounds.width - bounds.maxWidth)).toBeLessThanOrEqual(1);
      expect(Math.abs(bounds.height - bounds.maxHeight)).toBeLessThanOrEqual(1);
      expect(Math.abs(bounds.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(bounds.y)).toBeLessThanOrEqual(1);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(
        page
          .getByRole("status", { name: "Loading image", exact: true })
          .last()
          .locator('[aria-hidden="true"]')
      ).toHaveCSS("animation-name", "none");
      await expectNoHorizontalOverflow(page);
    } finally {
      releasePreviews();
    }
    const previewTrigger = page
      .getByRole("button", { name: /^Open (image preview|drop media)$/ })
      .first();
    await expect(previewTrigger).toHaveCSS("cursor", "zoom-in");
    await previewTrigger.click();
    await expect(page.getByTestId("image-gallery-counter")).toHaveText("1 / 2");
    await expect(
      page.getByRole("button", { name: "Retry preview" })
    ).toBeVisible();
    await expect(
      page
        .getByRole("button", {
          name: downloadControlName(
            testInfo.project.name,
            "Download media",
            NATIVE_MEDIA_DOWNLOAD_CONTROL_NAME
          ),
        })
        .last()
    ).toBeVisible();
    await page.getByRole("button", { name: "Next image", exact: true }).click();
    await expect(page.getByTestId("image-gallery-counter")).toHaveText("2 / 2");
    await expect(
      page.getByRole("button", { name: "Retry preview" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Retry preview" }).click();
    await expect(
      page.getByRole("button", { name: "Retry preview" })
    ).toBeVisible();
    expect(requests.some((url) => url.includes("AUTOx1080"))).toBe(true);
    expect(requests.some((url) => url.includes("AUTOx450"))).toBe(true);
    expect(requests.filter((url) => originals.includes(url))).toEqual([]);
    // This GIF is outside the uploaded drop media path.
    await page.route(originals[1]!, (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/gif",
        path: path.resolve("tests/media/fixtures/animation.gif"),
      })
    );
    const qualityToggle = page
      .getByRole("button", { name: "View original" })
      .last();
    await expect(qualityToggle).toHaveAttribute("title", "View original");
    await expect(qualityToggle).toHaveAttribute("aria-pressed", "false");
    const toggleBounds = await qualityToggle.boundingBox();
    expect(toggleBounds).not.toBeNull();
    expect(toggleBounds!.y).toBeLessThan(80);
    expect(toggleBounds!.x).toBeGreaterThan(page.viewportSize()!.width - 240);
    await qualityToggle.click();
    await expect(
      page.getByRole("button", { name: "View optimized" })
    ).toHaveAttribute("aria-pressed", "true");
    const originalImage = page.getByRole("img", {
      name: "Original GIF animation",
    });
    await expect(originalImage).toHaveAttribute("src", originals[1]!);
    await expect
      .poll(() =>
        originalImage.evaluate((img: HTMLImageElement) => img.naturalWidth)
      )
      .toBeGreaterThan(0);
    expect(requests.filter((url) => originals.includes(url))).toEqual([
      originals[1],
    ]);
    const firstFrame = await originalImage.screenshot();
    await expect.poll(() => originalImage.screenshot()).not.toEqual(firstFrame);
    await page.getByRole("button", { name: "View optimized" }).click();
    await expect(originalImage).toBeHidden();
    // Keyboard users must be able to identify a failed original without color.
    await page.route(originals[1]!, (route) => route.abort("failed"));
    await qualityToggle.focus();
    await page.keyboard.press("Enter");
    await expect(qualityToggle.getByTestId("gif-quality-error")).toBeVisible();
    await expect(qualityToggle).toBeFocused();
    await expect(qualityToggle).toHaveAccessibleDescription(
      "Couldn't load the original GIF. You can try again."
    );
    // A recovered preview must replace the error state without closing the
    // viewer, and navigation must reset the previous item's failed state.
    await page.route(matchesPreview, (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/png",
        path: path.resolve("public/test-wave-icon.png"),
      })
    );
    await page.getByRole("button", { name: "Retry preview" }).click();
    const preview = page.getByRole("img", { name: "Expanded image preview" });
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(
      page.getByRole("button", { name: "Retry preview" })
    ).toBeHidden();
    let releaseOriginal = () => {};
    const originalResponseGate = new Promise<void>((resolve) => {
      releaseOriginal = resolve;
    });
    await page.route(originals[1]!, async (route) => {
      await originalResponseGate;
      await route.fulfill({
        status: 200,
        contentType: "image/gif",
        path: path.resolve("tests/media/fixtures/animation.gif"),
      });
    });
    const loader = page.getByRole("status", { name: "Loading original GIF" });
    try {
      await qualityToggle.click();
      await expect(loader).toBeVisible();
      await expect(preview).toBeVisible();
      await expect(page.getByAltText("Original GIF animation")).toBeHidden();
    } finally {
      releaseOriginal();
    }
    await expect(
      page.getByRole("img", { name: "Original GIF animation" })
    ).toBeVisible();
    await expect(loader).toBeHidden();
    await expect(preview).toBeHidden();
    await page
      .getByRole("button", { name: "Previous image", exact: true })
      .click();
    await expect(page.getByTestId("image-gallery-counter")).toHaveText("1 / 2");
    await expect(preview).toBeVisible();
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    expect(requests.filter((url) => originals.includes(url))).toEqual([
      originals[1],
      originals[1],
      originals[1],
    ]);
    await expectNoHorizontalOverflow(page);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("image-gallery-counter")).toBeHidden();
  });
}
