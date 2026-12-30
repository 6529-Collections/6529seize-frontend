import {
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import {
  isCapacitorSimulationProject,
  isMobileSurfaceProject,
} from "../support/surfaceSimulation";

test.describe("The Memes Page @smoke @medium @large", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/the-memes", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
  });

  test("should load with correct title and heading", async ({
    page,
  }, testInfo) => {
    await expect(page).toHaveTitle("The Memes | Collections");
    await expectNoHorizontalOverflow(page);

    if (isMobileSurfaceProject(testInfo.project.name)) {
      await expect(
        page.getByRole("button", { name: "Collection: The Memes" })
      ).toBeVisible();
      return;
    }

    await expect(page.locator("h1", { hasText: "The Memes" })).toBeVisible();
  });

  test("sort options use underlines on mobile, native apps and desktop web", async ({
    page,
  }, testInfo) => {
    const age = page.getByRole("button", { name: "Sort by Age", exact: true });
    const edition = page.getByRole("button", {
      name: "Sort by Edition Size",
      exact: true,
    });
    const volume = page.getByRole("button", {
      name: "Volume: All Time",
      exact: true,
    });
    // The initial URL normalization completes once the season filters are ready.
    await expect(page).toHaveURL(/sort=age/);
    const isNative = isCapacitorSimulationProject(testInfo.project.name);
    if (isNative) {
      await expect(page.locator("body")).toHaveClass(/capacitor-native/);
    }

    for (const width of [390, 1023, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.mouse.move(0, 0);
      const editorial = width >= 1024 && !isNative;
      for (const name of ["Year: All Years", "Season: All Seasons"]) {
        const filter = page.getByRole("button", { name, exact: true });
        await expect(filter).toHaveCSS("height", "40px");
        await expect(filter).toHaveCSS("font-size", "12px");
        await expect(filter).toHaveCSS("font-weight", "500");
        await expect(filter).toHaveCSS("border-radius", "8px");
        await expect(filter).toHaveCSS("background-color", "rgb(28, 28, 33)");
        expect(
          await filter.evaluate((element) => {
            const text = Array.from(element.childNodes).find(
              (node) =>
                node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
            );
            const chevron = element.querySelector("svg");
            if (!text || !chevron) return 0;
            const range = document.createRange();
            range.selectNodeContents(text);
            return (
              chevron.getBoundingClientRect().left -
              range.getBoundingClientRect().right
            );
          })
        ).toBeGreaterThanOrEqual(8);
      }
      for (const [name, icon] of [
        ["Sort ascending", "circle-chevron-up"],
        ["Sort descending", "circle-chevron-down"],
      ] as const) {
        const direction = page.getByRole("button", { name, exact: true });
        await expect(direction).toHaveCSS("height", "28px");
        await expect(direction).toHaveCSS("width", "24px");
        await expect(direction).toHaveCSS("border-radius", "9999px");
        await expect(
          page.getByRole("button", { name, exact: true }).locator("svg")
        ).toHaveAttribute("data-icon", icon);
      }
      const directionGroup = page.getByRole("group", {
        name: "Sort direction",
        exact: true,
      });
      await expect(directionGroup).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
      await expect(directionGroup).toHaveCSS("box-shadow", "none");
      await expect(age).toHaveAttribute("aria-pressed", "true");
      await expect(age).toHaveCSS("font-weight", "500");
      await expect(age).toHaveCSS("font-size", "14px");
      await expect(age).toHaveCSS("height", editorial ? "28px" : "32px");
      await expect(age).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(age).toHaveCSS("color", "rgb(255, 255, 255)");
      await expect(edition).toHaveCSS("color", "rgb(147, 147, 159)");
      await expect(volume).toHaveCSS("color", "rgb(147, 147, 159)");
      await expect(volume).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(edition).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect
        .poll(() =>
          age.evaluate(
            (element) => getComputedStyle(element, "::after").backgroundColor
          )
        )
        .toBe("rgb(82, 139, 255)");
      expect(
        await age.evaluate((element) => ({
          color: getComputedStyle(element, "::after").backgroundColor,
          height: getComputedStyle(element, "::after").height,
        }))
      ).toEqual({ color: "rgb(82, 139, 255)", height: "1px" });
      await expectNoHorizontalOverflow(page);
    }

    const descending = page.getByRole("button", {
      name: "Sort descending",
      exact: true,
    });
    const ascending = page.getByRole("button", {
      name: "Sort ascending",
      exact: true,
    });
    await descending.click();
    await expect(descending).toHaveAttribute("aria-pressed", "true");
    await expect(ascending).toHaveAttribute("aria-pressed", "false");
    await expect(page).toHaveURL(/sort_dir=desc/);
    await ascending.click();
    await expect(ascending).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/sort_dir=asc/);

    await edition.press("Enter");
    await expect(edition).toHaveAttribute("aria-pressed", "true");
    await expect(age).toHaveAttribute("aria-pressed", "false");
    await expect(page).toHaveURL(/sort=edition_size/);
    await expect(edition).toBeFocused();

    await volume.press("Enter");
    await page.getByRole("menuitem", { name: "7 Days", exact: true }).click();
    const selectedVolume = page.getByRole("button", {
      name: "Volume: 7 Days",
      exact: true,
    });
    await expect(selectedVolume).toHaveAttribute("aria-pressed", "true");
    await expect(selectedVolume).toHaveAttribute("aria-expanded", "false");
    // App Router can commit the URL after the sorting controls have updated.
    await expect(page).toHaveURL(/sort=volume_days_7/, { timeout: 20_000 });
    for (const width of [390, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(selectedVolume).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
      await expect
        .poll(() =>
          selectedVolume.evaluate(
            (element) => getComputedStyle(element, "::after").backgroundColor
          )
        )
        .toBe("rgb(82, 139, 255)");
    }
  });

  test("phone cards stay square and sorting stays reachable while browsing", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isMobileSurfaceProject(testInfo.project.name),
      "Phone layout contract"
    );
    const firstCard = page
      .getByRole("link", { name: /View .+, card #/ })
      .first();
    await expect(firstCard).toBeVisible();
    const frame = page
      .getByRole("link", { name: /View .+, card #/ })
      .first()
      .locator(":scope > div")
      .first();
    await expect
      .poll(async () => {
        const box = await frame.boundingBox();
        return box ? Math.abs(box.width - box.height) : Infinity;
      })
      .toBeLessThan(1);

    await page.evaluate(() => globalThis.scrollTo(0, 600));
    const sortBar = page.getByRole("region", { name: "Meme sorting" });
    await expect.poll(async () => (await sortBar.boundingBox())?.y).toBe(0);
    await expectNoHorizontalOverflow(page);

    // Selecting an offscreen option must bring it into the horizontal strip.
    const volume = page.getByRole("button", {
      name: "Volume: All Time",
      exact: true,
    });
    await volume.click();
    await page.getByRole("menuitem", { name: "7 Days", exact: true }).click();
    await expect(page).toHaveURL(/sort=volume_days_7/);
    await expect(
      page.getByRole("button", { name: "Volume: 7 Days", exact: true })
    ).toBeInViewport();

    const portraitViewport = page.viewportSize();
    if (!portraitViewport)
      throw new Error("Expected a configured phone viewport");
    for (const width of [640, 844, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 390 });
      await expect(sortBar).toHaveCSS("position", "static");
      await expect
        .poll(async () => {
          const direction = await page
            .getByRole("button", { name: "Sort ascending", exact: true })
            .boundingBox();
          const selectedSort = await page
            .getByRole("button", { name: "Volume: 7 Days", exact: true })
            .boundingBox();
          return direction && selectedSort
            ? Math.abs(
                direction.y +
                  direction.height / 2 -
                  (selectedSort.y + selectedSort.height / 2)
              )
            : Infinity;
        })
        .toBeLessThan(1);
      await expectNoHorizontalOverflow(page);
    }
    await page.setViewportSize(portraitViewport);
    await expect(
      page.getByRole("button", { name: "Volume: 7 Days", exact: true })
    ).toBeInViewport({ ratio: 1 });
  });

  test("desktop sort fades follow horizontal overflow", async ({
    page,
  }, testInfo) => {
    test.skip(
      isMobileSurfaceProject(testInfo.project.name),
      "Desktop scroll-driven fade contract"
    );
    const row = page
      .getByRole("button", { name: "Sort by Age", exact: true })
      .locator("..");
    const supportsScrollTimeline = await page.evaluate(() =>
      CSS.supports("animation-timeline", "scroll(self inline)")
    );
    const overflow = () =>
      row.evaluate((element) => element.scrollWidth - element.clientWidth);

    // Wait for URL normalization and fonts before testing manual scrolling.
    await expect(page).toHaveURL(/sort=age&sort_dir=asc/);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.setViewportSize({ width: 820, height: 900 });
    // Let resize observers finish keeping the selected option in view first.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        })
    );
    await expect.poll(overflow).toBeGreaterThan(0);
    await expect(row).toHaveCSS("--fade-l", "0px");
    await expect(row).toHaveCSS(
      "--fade-r",
      supportsScrollTimeline ? "32px" : "0px"
    );

    await row.evaluate((element) => element.scrollTo(element.scrollWidth, 0));
    await expect
      .poll(() => row.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0);
    await expect
      .poll(() =>
        row.evaluate((element) => {
          const style = getComputedStyle(element);
          return ["--fade-l", "--fade-r"].map((property) =>
            Math.round(Number.parseFloat(style.getPropertyValue(property)))
          );
        })
      )
      .toEqual([supportsScrollTimeline ? 32 : 0, 0]);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(overflow).toBe(0);
    await expect(row).toHaveCSS("--fade-l", "0px");
    await expect(row).toHaveCSS("--fade-r", "0px");
    await expectNoHorizontalOverflow(page);
  });

  test("phone collection filters use sheets and restore trigger focus", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isMobileSurfaceProject(testInfo.project.name),
      "Phone sheet contract"
    );
    await expect(page).toHaveURL(/sort=age&sort_dir=asc/);
    for (const [triggerName, title] of [
      ["Collection: The Memes", "Collection"],
      ["Year: All Years", "Year"],
      ["Season: All Seasons", "Season"],
      ["Volume: All Time", "Volume"],
    ] as const) {
      const trigger = page.getByRole("button", {
        name: triggerName,
        exact: true,
      });
      await trigger.click();
      const heading = page.getByRole("heading", { name: title, exact: true });
      await expect(heading).toBeVisible();
      const close = page.getByRole("button", {
        name: "Close panel",
        exact: true,
      });
      await expect(close).toBeVisible();
      // Measure both elements in one frame while the sheet is entering.
      await expect
        .poll(() =>
          heading.evaluate((element) => {
            const closeButton = element
              .closest('[role="dialog"]')
              ?.querySelector('[aria-label="Close panel"]');
            return closeButton
              ? Math.abs(
                  element.getBoundingClientRect().y -
                    closeButton.getBoundingClientRect().y
                )
              : Infinity;
          })
        )
        .toBeLessThan(24);
      await expect(
        page.getByRole("dialog").locator("[data-enter]")
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(heading).toBeHidden();
      await expect(trigger).toBeFocused();
    }
  });

  test("phone collection titles keep consistent type and collection-link spacing", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isMobileSurfaceProject(testInfo.project.name),
      "Phone collection header contract"
    );
    const measureHeader = async () => {
      const title = page.getByRole("button", { name: /^Collection:/ });
      await expect(title).toBeVisible();
      return title.evaluate((element) => {
        const link = element
          .closest("header")
          ?.querySelector('a[href^="/collect"]');
        const titleBox = element.getBoundingClientRect();
        const linkBox = link?.getBoundingClientRect();
        return {
          fontSize: getComputedStyle(element).fontSize,
          gap: linkBox ? linkBox.y - titleBox.bottom : null,
          leftOffset: linkBox ? linkBox.x - titleBox.x : null,
        };
      });
    };
    await expect(page).toHaveURL(/sort=age&sort_dir=asc/);
    const memesHeader = await measureHeader();
    const phoneViewport = page.viewportSize();
    if (!phoneViewport) throw new Error("Expected a configured phone viewport");
    const lfg = page.getByRole("button", {
      name: "LFG: Start the Show",
      exact: true,
    });
    const measureLfgGap = () =>
      lfg.evaluate((element) => {
        const link = element
          .closest("header")
          ?.querySelector('a[href^="/collect"]');
        return link
          ? element.getBoundingClientRect().y -
              link.getBoundingClientRect().bottom
          : Infinity;
      });
    await page.setViewportSize({ ...phoneViewport, width: 320 });
    await expect.poll(measureLfgGap).toBeGreaterThanOrEqual(0);
    await expect.poll(measureLfgGap).toBeLessThanOrEqual(8);
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize(phoneViewport);
    await expect.poll(measureLfgGap).toBeLessThan(0);
    await page.getByRole("button", { name: "Collection: The Memes" }).click();
    await page
      .getByRole("menuitem", { name: "6529 Gradient", exact: true })
      .click();
    await expect(page).toHaveURL(/\/6529-gradient/);
    await waitForRouteReady(page);
    expect(await measureHeader()).toEqual(memesHeader);
    expect(memesHeader).toEqual({ fontSize: "20px", gap: 0, leftOffset: 0 });
    await expectNoHorizontalOverflow(page);
  });
});

test("slideshow controls stay reachable by keyboard and return focus @smoke", async ({
  page,
}) => {
  await page.route(
    /\/nfts\/0x33fd426905f149f8376e227d0c9d3340aad17af1\/media(?:\?|$)/i,
    async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      await route.fulfill({ json: [{ image: "/6529.png", animation: "" }] });
    }
  );
  await page.goto("/the-memes", { waitUntil: "domcontentloaded" });
  await waitForRouteReady(page);
  const name = "LFG: Start the Show";
  const start = page.getByRole("button", { name, exact: true });
  await start.focus();
  await start.press("Enter");
  const viewer = page.getByRole("dialog", { name, exact: true });
  const close = viewer.getByRole("button", { name: "Close", exact: true });
  await expect(close).toBeFocused();
  const pause = viewer.getByRole("button", {
    name: "Pause slideshow",
    exact: true,
  });
  await expect(pause).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(pause).toBeFocused();
  await page.keyboard.press("Space");
  await expect(
    viewer.getByRole("button", { name: "Play slideshow", exact: true })
  ).toBeFocused();
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(start).toBeFocused();
});

test("a valid distribution has its heading in the initial HTML @smoke", async ({
  page,
}) => {
  const response = await page.goto("/the-memes/550/distribution", {
    waitUntil: "domcontentloaded",
  });

  expect(response?.status()).toBe(200);
  const html = await response?.text();
  expect(html).toMatch(/<h1[^>]*>The Memes Card #550 Distribution<\/h1>/);
  expect(html).not.toContain("404 | DISTRIBUTION NOT FOUND");
});
