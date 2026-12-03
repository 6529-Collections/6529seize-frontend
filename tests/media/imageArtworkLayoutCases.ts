import type { Locator, Page } from "@playwright/test";
import { expect, test, waitForRouteReady } from "../testHelpers";
import { LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS } from "../support/localSandbox";
import { installImageArtworkSandbox } from "../support/videoArtworkSandbox";

export async function expectContainedImage(image: Locator) {
  await expect(image).toBeVisible();
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.naturalWidth)
    )
    .toBeGreaterThan(0);
  const geometry = await image.evaluate((element: HTMLImageElement) => {
    const frame = element.closest<HTMLElement>("[data-artwork-image-frame]")!;
    const bounds = element.getBoundingClientRect();
    const outer = frame.getBoundingClientRect();
    const scale = Math.min(
      bounds.width / element.naturalWidth,
      bounds.height / element.naturalHeight
    );
    return {
      fit: getComputedStyle(element).objectFit,
      width: element.naturalWidth * scale,
      height: element.naturalHeight * scale,
      frameWidth: outer.width,
      frameHeight: outer.height,
      cap: Number.parseFloat(getComputedStyle(frame).maxHeight),
      x: bounds.x + bounds.width / 2 - outer.x - outer.width / 2,
      y: bounds.y + bounds.height / 2 - outer.y - outer.height / 2,
    };
  });
  expect(geometry.fit).toBe("contain");
  expect(geometry.height).toBeGreaterThan(0);
  expect(geometry.height).toBeLessThanOrEqual(geometry.cap + 2);
  expect(geometry.width).toBeLessThanOrEqual(geometry.frameWidth + 2);
  expect(
    Math.min(
      Math.abs(geometry.width - geometry.frameWidth),
      Math.abs(geometry.height - geometry.frameHeight)
    )
  ).toBeLessThanOrEqual(2);
  expect(Math.abs(geometry.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(geometry.y)).toBeLessThanOrEqual(2);
}

export async function expectMemeArtworkScrolling(page: Page) {
  const column = page.getByTestId("meme-artwork-column");
  const scrolling = await column.evaluate(async (element: HTMLElement) => {
    const details = element.nextElementSibling as HTMLElement;
    const originalStyle = details.getAttribute("style");
    const scrollTo = async (top: number) => {
      window.scrollTo({ top, behavior: "instant" });
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
    };
    try {
      await scrollTo(0);
      // Keep a deterministic scroll range when market data changes height.
      details.style.minHeight = `${element.offsetHeight + 400}px`;
      const start = element.getBoundingClientRect().top;
      await scrollTo(start + 48);
      const firstTop = element.getBoundingClientRect().top;
      await scrollTo(start + 128);
      const secondTop = element.getBoundingClientRect().top;
      const grid = element.parentElement!;
      await scrollTo(grid.getBoundingClientRect().bottom + window.scrollY - 50);
      const end = element.getBoundingClientRect();
      return {
        desktop: window.matchMedia("(min-width: 1024px)").matches,
        position: getComputedStyle(element).position,
        firstTop,
        secondTop,
        endTop: end.top,
        bottomGap: grid.getBoundingClientRect().bottom - end.bottom,
      };
    } finally {
      if (originalStyle === null) details.removeAttribute("style");
      else details.setAttribute("style", originalStyle);
      await scrollTo(0);
    }
  });
  if (scrolling.desktop) {
    expect(scrolling.position).toBe("sticky");
    expect(Math.abs(scrolling.firstTop - 24)).toBeLessThanOrEqual(2);
    expect(Math.abs(scrolling.secondTop - 24)).toBeLessThanOrEqual(2);
  } else {
    expect(scrolling.position).toBe("relative");
    expect(
      Math.abs(scrolling.secondTop - scrolling.firstTop + 80)
    ).toBeLessThanOrEqual(2);
  }
  expect(scrolling.endTop).toBeLessThan(24);
  expect(scrolling.bottomGap).toBeGreaterThanOrEqual(-2);
}

export function defineNftImageLayoutTests() {
  for (const width of [390, 1023]) {
    test(`homepage image uses natural height without gaps at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");
      await waitForRouteReady(page);
      const column = page
        .getByText(/^(Latest Drop|Next Drop)$/)
        .locator("..")
        .locator("[data-home-artwork-column]");
      await expect(column).toBeVisible();
      await expect(column).toHaveAttribute(
        "data-home-artwork-is-image",
        /^(true|false)$/
      );
      test.skip(
        (await column.getAttribute("data-home-artwork-is-image")) === "false",
        "Current homepage media data identifies a non-image drop"
      );
      const image = column
        .getByRole("img")
        .locator("xpath=self::*[ancestor::*[@data-artwork-image-frame]]")
        .first();
      await expect(image).toBeVisible();
      await expect(image).toHaveJSProperty("tagName", "IMG");
      await expect
        .poll(() =>
          image.evaluate((element: HTMLImageElement) => element.naturalWidth)
        )
        .toBeGreaterThan(0);
      const layout = await image.evaluate((element: HTMLImageElement) => {
        const column = element.closest("[data-home-artwork-column]");
        if (!column) {
          throw new Error("Homepage image is missing its artwork column");
        }
        const detailsElement = column.nextElementSibling;
        if (!detailsElement) {
          throw new Error(
            "Homepage artwork column is missing its details sibling"
          );
        }
        const artwork = column.getBoundingClientRect();
        const bounds = element.getBoundingClientRect();
        const details = detailsElement.getBoundingClientRect();
        return {
          width: bounds.width,
          columnHeight: artwork.height,
          availableWidth: artwork.width,
          height: bounds.height,
          naturalHeight:
            (bounds.width * element.naturalHeight) / element.naturalWidth,
          topGap: bounds.top - artwork.top,
          bottomGap: details.top - bounds.bottom,
        };
      });
      expect(layout.width).toBeGreaterThan(0);
      expect(layout.columnHeight).toBeGreaterThan(0);
      expect(Math.abs(layout.columnHeight - layout.height)).toBeLessThanOrEqual(
        2
      );
      expect(
        Math.abs(layout.width - layout.availableWidth)
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(layout.height - layout.naturalHeight)
      ).toBeLessThanOrEqual(2);
      expect(Math.abs(layout.topGap)).toBeLessThanOrEqual(2);
      expect(Math.abs(layout.bottomGap)).toBeLessThanOrEqual(2);
    });
  }

  for (const viewport of [
    { width: 390, height: 600 },
    { width: 1440, height: 1000 },
    { width: 1440, height: 600 },
  ]) {
    test(`fits Meme image without shifting as details grow at ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto("/the-memes/551");
      await waitForRouteReady(page);
      const image = page
        .getByRole("img")
        .locator("xpath=self::*[@data-artwork-image]");
      await expectContainedImage(image);
      const shift = await image.evaluate(async (element: HTMLImageElement) => {
        const column = element.closest("[data-image-artwork]")!.parentElement!;
        const before = element.getBoundingClientRect();
        const originalStyle = column.getAttribute("style");
        try {
          (column as HTMLElement).style.minHeight =
            `${column.getBoundingClientRect().height + 300}px`;
          await new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve())
          );
          const after = element.getBoundingClientRect();
          return {
            top: after.top - before.top,
            height: after.height - before.height,
            width: after.width - before.width,
          };
        } finally {
          if (originalStyle === null) column.removeAttribute("style");
          else column.setAttribute("style", originalStyle);
        }
      });
      for (const delta of Object.values(shift))
        expect(Math.abs(delta)).toBeLessThanOrEqual(2);

      await expectMemeArtworkScrolling(page);
    });
  }

  test("fits homepage image to details and the screen cap", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 600 });
    await page.goto("/");
    await waitForRouteReady(page);
    const column = page
      .getByText(/^(Latest Drop|Next Drop)$/)
      .locator("..")
      .locator("[data-home-artwork-column]");
    await expect(column).toBeVisible();
    await expect(column).toHaveAttribute(
      "data-home-artwork-is-image",
      /^(true|false)$/
    );
    test.skip(
      (await column.getAttribute("data-home-artwork-is-image")) === "false",
      "Current homepage media data identifies a non-image drop"
    );
    const image = column
      .getByRole("img")
      .locator("xpath=self::*[ancestor::*[@data-artwork-image-frame]]")
      .first();
    await expectContainedImage(image);
    const layout = await image.evaluate((element: HTMLImageElement) => {
      const column = element.closest("[data-home-artwork-column]")!;
      const frame = element.closest("[data-artwork-image-frame]")!;
      return {
        frame: frame.getBoundingClientRect().height,
        details: column.nextElementSibling!.getBoundingClientRect().height,
      };
    });
    expect(layout.frame).toBeLessThanOrEqual(layout.details + 2);
  });
}

export function defineWaveImageLayoutTests() {
  for (const viewport of [
    { width: 390, height: 600 },
    { width: 1440, height: 600 },
  ]) {
    for (const dimensions of [
      { width: 700, height: 1000 },
      { width: 1000, height: 1000 },
      { width: 1600, height: 900 },
    ]) {
      test(`fits ${dimensions.width}x${dimensions.height} submission image at ${viewport.width}x${viewport.height}`, async ({
        page,
        baseURL,
      }) => {
        await page.setViewportSize(viewport);
        const route = await installImageArtworkSandbox(
          page,
          baseURL,
          dimensions
        );
        await page.goto(route);
        await waitForRouteReady(page);
        const close = page.getByRole("button", {
          name: "Close panel",
          exact: true,
        });
        await expect(close).toBeVisible();
        const image = page
          .getByRole("button", { name: "Close panel", exact: true })
          .locator("xpath=ancestor::*[@data-video-viewport]")
          .locator("[data-image-artwork]")
          .getByRole("img");
        await expectContainedImage(image);
        const layout = await image.evaluate((element: HTMLImageElement) => {
          const frame = element.closest<HTMLElement>(
            "[data-artwork-image-frame]"
          )!;
          const hero = element.closest<HTMLElement>("[data-image-artwork]")!;
          const overlay = element.closest<HTMLElement>(
            "[data-video-viewport]"
          )!;
          const header = Number.parseFloat(
            getComputedStyle(overlay).getPropertyValue("--video-header-reserve")
          );
          const paddingStyle = getComputedStyle(hero.firstElementChild!);
          const padding =
            Number.parseFloat(paddingStyle.paddingTop) +
            Number.parseFloat(paddingStyle.paddingBottom);
          return {
            cap: frame.getBoundingClientRect().height,
            padding,
            header: Number.isFinite(header)
              ? header
              : 4 *
                Number.parseFloat(
                  getComputedStyle(document.documentElement).fontSize
                ),
            available: Math.min(
              window.innerHeight,
              overlay.getBoundingClientRect().height
            ),
          };
        });
        expect(layout.cap).toBeLessThanOrEqual(
          (layout.available - layout.header - layout.padding) * 0.95 + 2
        );
      });
    }
  }
}

export function definePhoneSubmissionArtworkFitTests() {
  for (const dimensions of [
    { width: 400, height: 400 },
    { width: 200, height: 400 },
    { width: 100, height: 450 },
    { width: 480, height: 200 },
  ]) {
    test(`reclaims phone stage space for ${dimensions.width}x${dimensions.height} submission artwork`, async ({
      page,
      baseURL,
    }) => {
      await page.setViewportSize({ width: 390, height: 780 });
      let releaseImage = () => {};
      const waitForImage = new Promise<void>((resolve) => {
        releaseImage = resolve;
      });
      const route = await installImageArtworkSandbox(page, baseURL, {
        ...dimensions,
        raster: true,
        waitForImage,
      });
      const artwork = page
        .getByRole("button", { name: "Close panel", exact: true })
        .locator("xpath=ancestor::*[@data-video-viewport]")
        .locator("[data-image-artwork]");
      const frameHeight = () =>
        artwork.evaluate(
          (element) =>
            element
              .querySelector("[data-artwork-image-frame]")!
              .getBoundingClientRect().height
        );
      let reservedHeight: number;
      try {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await expect(artwork).toBeVisible({
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
        });
        await expect(artwork).not.toHaveAttribute(
          "data-mobile-fit-artwork",
          "true"
        );
        reservedHeight = await frameHeight();
      } finally {
        releaseImage();
      }
      const image = artwork.getByRole("img", { name: "Drop media" });
      await expect(artwork).toHaveAttribute("data-mobile-fit-artwork", "true", {
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      });
      await expectContainedImage(image);
      expect(await frameHeight()).toBeLessThanOrEqual(reservedHeight);

      async function expectFitAtWidth(width: number) {
        await page.setViewportSize({ width, height: 780 });
        const layout = await image.evaluate((img, width) => {
          const image = img as HTMLImageElement;
          const frame = image.closest("[data-artwork-image-frame]")!;
          const artwork = frame.closest<HTMLElement>("[data-image-artwork]")!;
          const loaded = frame.getBoundingClientRect();
          const stageHeight = artwork.getBoundingClientRect().height;
          delete artwork.dataset["mobileFitArtwork"];
          const reserved = frame.getBoundingClientRect();
          const reservedStageHeight = artwork.getBoundingClientRect().height;
          artwork.dataset["mobileFitArtwork"] = "true";
          const ratio = image.naturalWidth / image.naturalHeight;
          const padding = getComputedStyle(artwork.firstElementChild!);
          const expectedHeight = Math.min(
            reserved.height,
            loaded.width / ratio
          );
          return {
            actual: loaded.height,
            expected: width < 640 ? expectedHeight : reserved.height,
            stageHeight,
            expectedStage:
              width < 640
                ? expectedHeight +
                  Number.parseFloat(padding.paddingTop) +
                  Number.parseFloat(padding.paddingBottom)
                : reservedStageHeight,
          };
        }, width);
        expect(Math.abs(layout.actual - layout.expected)).toBeLessThan(2);
        expect(
          Math.abs(layout.stageHeight - layout.expectedStage)
        ).toBeLessThan(2);
      }
      await expectFitAtWidth(390);
      await expectFitAtWidth(360);
      await expectFitAtWidth(640);
    });
  }
}
