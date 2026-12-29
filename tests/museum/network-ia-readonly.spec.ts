import { writeFile } from "node:fs/promises";

import type { Page, TestInfo } from "@playwright/test";

import {
  expect,
  expectAxeClean,
  expectNoHorizontalOverflow,
  test,
} from "../testHelpers";
import { installLocalMuseumCountryCheck } from "../support/localMuseumCountryCheck";
import {
  expectMuseumColophon,
  expectMuseumGeometryAcceptance,
  expectMuseumHeading,
  expectMuseumNavigation,
  expectMuseumRecordAtFoot,
  expectNoDeadMuseumLinks,
  expectNoUnresolvedMuseumMedia,
  expectVerifiedMuseumArtwork,
  MUSEUM_COLD_LOAD_TIMEOUT_MS,
  MUSEUM_INDEX_ROUTES,
  MUSEUM_NAME,
  MUSEUM_NAVIGATION_NAME,
  MUSEUM_SUBJECTS,
  MUSEUM_TEMPLATE_ROUTES,
  museumDocumentTitle,
  museumLinksOnPage,
  openMuseumAcceptanceRoute,
  type MuseumNavigationLabel,
  type MuseumTemplateRoute,
} from "../support/museumReleaseAcceptance";

// The PR gate for the 6529 Network Museum, computed from the 6529 Provenance
// registry: six sections on every index, every kind within two clicks of the
// home page, a work with its tombstone and Record, and one page per template
// at the project's width (390 px on mobile, 1440 px on desktop).
const MOBILE_PROJECT = "web-mobile-chromium";
const MOBILE_VIEWPORT = { width: 390, height: 844 } as const;
const DESKTOP_VIEWPORT = { width: 1440, height: 1000 } as const;
const EVIDENCE_SCREENSHOT_TIMEOUT_MS = 15_000;
// A 4Ã—3 opaque PNG, so the lazy-image check needs no Museum asset on disk.
const LAZY_FIXTURE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR42mNocFCAIwacHADRZwqBjaeolwAAAABJRU5ErkJggg==",
  "base64"
);
/**
 * Address prefixes of the catalogue's kind pages. Policies are not listed: a
 * policy has a page only once a recorded decision adopts it, and when one
 * does, About (one click from home) lists it.
 */
const KIND_PREFIXES = [
  "/museum/network/works/",
  "/museum/network/artists/",
  "/museum/network/organizations/",
  "/museum/network/acquisitions/",
  "/museum/network/series/",
  "/museum/network/decisions/",
  "/museum/network/essays/",
] as const;
/** Where each index's items live; About has no items of its own. */
const INDEX_ITEM_PREFIX: Partial<Record<MuseumNavigationLabel, string>> = {
  Collection: "/museum/network/works/",
  Artists: "/museum/network/artists/",
  Acquisitions: "/museum/network/acquisitions/",
  Decisions: "/museum/network/decisions/",
  Essays: "/museum/network/essays/",
};

/**
 * XCOPY's MAX PAIN #4188/7394: the still of a flashing GIF. Until a registry
 * release records the animation's flash review, the page has no Play; once
 * it does, Play must follow the work's display rules.
 */
const FLASHING_WORK = {
  path: "/museum/network/works/6529NM-W-0036",
  gifCid: "QmTcTzTPgCyvF933oeFvB4GkPgaXtF6dKuQgvg32qqLYGF",
  label: "Still from the animation, frame 1 of 8",
  /** The label while it plays, with the size limit the record sets. */
  playingLabel:
    /^The animation, shown no larger than (\d+) pixels on each side$/u,
  /** The display record's outer limit; a larger size needs a new flash review. */
  reviewedCeilingPx: 512,
} as const;

/** Every request the page makes for the animated file, by its content ID. */
function gifRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes(FLASHING_WORK.gifCid)) {
      requests.push(request.url());
    }
  });
  return requests;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

async function retainScreenshot(page: Page, testInfo: TestInfo, name: string) {
  const cdpSession = await page.context().newCDPSession(page);
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const capture = await Promise.race([
      cdpSession.send("Page.captureScreenshot", {
        captureBeyondViewport: false,
        format: "png",
        fromSurface: true,
      }),
      new Promise<never>((_resolve, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(
              `Museum viewport evidence capture timed out after ${EVIDENCE_SCREENSHOT_TIMEOUT_MS}ms: ${name}`
            )
          );
        }, EVIDENCE_SCREENSHOT_TIMEOUT_MS);
      }),
    ]);

    await writeFile(
      testInfo.outputPath(`${name}.png`),
      Buffer.from(capture.data, "base64")
    );
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    await cdpSession.detach().catch(() => undefined);
  }
}

function isDetachedElementError(error: unknown): error is Error {
  return (
    error instanceof Error &&
    (error.message.includes("Element is not attached to the DOM") ||
      error.message.includes("Node is detached from document"))
  );
}

/** Museum addresses linked from a page's server-rendered document. */
async function museumLinksInDocument(
  page: Page,
  path: string
): Promise<string[]> {
  const response = await page.request.get(path, {
    timeout: MUSEUM_COLD_LOAD_TIMEOUT_MS,
  });
  expect(response.status(), `${path} did not return a document`).toBe(200);
  const origin = new URL(response.url()).origin;
  const html = await response.text();
  const links = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/gu)) {
    const href = (match[1] ?? "").replaceAll("&amp;", "&");
    const url = new URL(href, response.url());
    if (url.origin === origin && url.pathname.startsWith("/museum/network")) {
      links.add(url.pathname.replace(/\/+$/u, ""));
    }
  }
  return [...links];
}

/** An index or the home page is the navigation item itself. */
function isSectionPage(route: MuseumTemplateRoute) {
  return (
    route.template === "home" ||
    route.template === "index" ||
    route.template === "about"
  );
}

/** Record data (subject IDs, digests, transactions, CIDs) stays in Record. */
async function expectRecordDataOnlyInRecord(page: Page) {
  const leaks = await page.evaluate((navigationName) => {
    const navigation = [...document.querySelectorAll("nav")].find(
      (element) => element.getAttribute("aria-label") === navigationName
    );
    const root = navigation?.closest(".tailwind-scope") ?? document.body;
    const recordSections = [...root.querySelectorAll("h2")]
      .filter((heading) => heading.textContent?.trim() === "Record")
      .map((heading) => heading.closest("section"))
      .filter((section): section is HTMLElement => section !== null);
    const pattern =
      /\b0x[0-9a-f]{64}\b|\b(?:bafy|bafk)[a-z2-7]{20,}|\bQm[1-9A-HJ-NP-Za-km-z]{40,}/iu;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found: string[] = [];
    for (
      let node = walker.nextNode();
      node !== null;
      node = walker.nextNode()
    ) {
      const parent = node.parentElement;
      if (parent === null) continue;
      if (recordSections.some((section) => section.contains(parent))) continue;
      if (parent.closest("footer, script, style") !== null) continue;
      const match = pattern.exec(node.textContent ?? "");
      if (match !== null) found.push(match[0]);
    }
    return found;
  }, MUSEUM_NAVIGATION_NAME);
  expect(leaks, "Record data must appear only in the Record block").toEqual([]);
}

test.beforeEach(async ({ page, baseURL }) => {
  await installLocalMuseumCountryCheck(page, baseURL);
});

test("settles an offscreen lazy image remounted with the same source @surface @readonly", async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 1000 });
  await page.route("https://museum-lazy-fixture.invalid/**", (route) =>
    route.fulfill({ contentType: "image/png", body: LAZY_FIXTURE_PNG })
  );
  await page.setContent(
    `<main>${Array.from(
      { length: 10 },
      (_, index) =>
        `<article style="height:1500px"><img loading="lazy" width="400" height="300" alt="Work ${index}" src="https://museum-lazy-fixture.invalid/image.png?index=${index}"></article>`
    ).join("")}</main>`
  );
  await page
    .getByRole("img")
    .last()
    .evaluate((last) => {
      last.addEventListener(
        "load",
        () => {
          const first = document.querySelector("img");
          if (first === null) throw new Error("Missing initial lazy image");
          // Hydration/remounts may replace a node without changing alt or src.
          first.replaceWith(first.cloneNode());
          document.body.dataset["museumImageRemounted"] = "true";
        },
        { once: true }
      );
    });
  await expectNoUnresolvedMuseumMedia(page);
  expect(
    await page.evaluate(() => document.body.dataset["museumImageRemounted"])
  ).toBe("true");
});

async function expectZoomDialogFits(page: Page) {
  const dialog = page.getByRole("dialog");
  const caption = dialog.getByRole("region");
  const stage = dialog.getByRole("group");
  await expect(caption).toBeInViewport({ ratio: 1 });
  await expect(stage).toBeInViewport({ ratio: 1 });
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("Expected a sized viewport");
  // A squeezed column of single letters can push the entire image off screen.
  expect((await caption.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(
    Math.min(320, viewport.width * 0.8)
  );
  expect((await stage.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(
    viewport.height / 2
  );
  expect(
    await caption.evaluate((node) => node.scrollWidth - node.clientWidth)
  ).toBeLessThanOrEqual(1);
  const buttons = dialog.getByRole("button");
  await expect(buttons).toHaveCount(4);
  for (const button of await buttons.all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
    const box = await button.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await expect(dialog.getByRole("status")).toBeInViewport({ ratio: 1 });
}

test.describe("Museum catalogue IA @surface @readonly", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "Retained Museum evidence uses the Chromium CDP in the exact desktop/mobile matrix."
  );
  test.setTimeout(300_000);

  test.beforeEach(async ({ page }, testInfo) => {
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    const viewport =
      testInfo.project.name === MOBILE_PROJECT
        ? MOBILE_VIEWPORT
        : DESKTOP_VIEWPORT;
    await page.setViewportSize(viewport);
    expect(page.viewportSize()).toEqual(viewport);
  });

  test("finds Alexandria below Figures and checks a trial fingerprint locally", async ({
    page,
  }) => {
    await openMuseumAcceptanceRoute(page, "/museum/network");
    const entry = page.getByRole("link", { name: "Explore Alexandria" });
    const figures = page.getByRole("region", { name: "Figures", exact: true });
    await expect(figures).toBeVisible();
    expect(
      await entry.evaluate((el) => el.getBoundingClientRect().top)
    ).toBeGreaterThan(
      await figures.evaluate((el) => el.getBoundingClientRect().bottom)
    );
    await expect(
      page.getByRole("img", { name: /FILES NOT FOUND/ })
    ).toBeVisible();
    await entry.click();
    await expectMuseumHeading(page, "Alexandria");
    await page.getByRole("button", { name: "Pause updates" }).click();
    await expect(page.getByText("Updates paused.")).toBeVisible();
    await page.getByRole("button", { name: "Resume updates" }).click();
    await expect(
      page.getByRole("link", { name: "Full history on GitHub" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Use a sample" }).click();
    await page.getByRole("button", { name: "Check fingerprint" }).click();
    await expect(page.getByText("Found in Lost Landscapes.")).toBeVisible();
    await page
      .getByRole("searchbox", { name: "Search the census" })
      .fill("223");
    await expect(
      page.getByText("Geography and Map Division", { exact: true })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
  });

  test("keeps the six sections, the catalogue title and one H1 on the home page and every index", async ({
    page,
  }, testInfo) => {
    for (const route of MUSEUM_INDEX_ROUTES) {
      await openMuseumAcceptanceRoute(page, route.path);
      await expectMuseumNavigation(page, {
        label: route.navLabel,
        exact: true,
      });
      await expectMuseumHeading(page, route.heading);
      await expect(page).toHaveTitle(
        museumDocumentTitle(route.documentTitle ?? route.heading)
      );
      await expectMuseumColophon(page);
      await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
      await expectNoDeadMuseumLinks(page);
      const name = route.navLabel?.toLowerCase() ?? "home";
      await retainScreenshot(page, testInfo, `museum-network-${name}`);
    }
  });

  test("uses the saved language for Museum navigation and collection headings after reload", async ({
    page,
  }) => {
    await openMuseumAcceptanceRoute(page, "/museum/network");
    await expectMuseumNavigation(page, { label: null, exact: true });
    await page.evaluate(() =>
      localStorage.setItem("6529-language-preference", "de-DE")
    );
    await page.reload({ waitUntil: "domcontentloaded" });

    const navigation = page.getByRole("navigation", {
      name: "Museum",
      exact: true,
    });
    const collection = navigation.getByRole("link", {
      name: "Sammlung",
      exact: true,
    });
    await expect(collection).toHaveAttribute(
      "href",
      "/museum/network/collection"
    );
    await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
    await collection.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/museum\/network\/collection$/u);
    await expect(collection).toHaveAttribute("aria-current", "page");
    const heading = page.getByRole("heading", {
      name: "Sammlung",
      exact: true,
      level: 1,
    });
    await expect(heading).toBeVisible();
    await expect
      .poll(() =>
        heading.evaluate((node) => node.closest("[lang]")?.getAttribute("lang"))
      )
      .toBe("de-DE");
    await expectNoHorizontalOverflow(page, { tolerancePx: 1 });

    if (page.viewportSize()?.width === MOBILE_VIEWPORT.width) {
      await openMuseumAcceptanceRoute(page, "/museum/network/search?q=Casey");
      const query = page.getByRole("searchbox", {
        name: "Museum durchsuchen",
        exact: true,
      });
      await expect(query).toHaveValue("Casey");
      await page.evaluate(async () => {
        document.documentElement.style.fontSize = "200%";
        await document.fonts.ready;
      });
      await expect
        .poll(() =>
          query.evaluate((input) => input.scrollWidth - input.clientWidth)
        )
        .toBeLessThanOrEqual(1);
      const terms = page.getByRole("link", {
        name: "Nutzungsbedingungen",
        exact: true,
      });
      await expect(terms).toBeVisible();
      const footer = page
        .getByRole("link", { name: "Nutzungsbedingungen", exact: true })
        .locator("xpath=ancestor::footer");
      const links = footer.getByRole("link");
      await expect(links).toHaveCount(12);
      await expect
        .poll(() =>
          links.evaluateAll((items) =>
            items
              .filter(
                (link) =>
                  link.scrollWidth > link.clientWidth + 1 ||
                  link.scrollHeight > link.clientHeight + 1
              )
              .map((link) => link.textContent)
          )
        )
        .toEqual([]);
      await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
    }
  });

  test("keeps artist names and reduced-motion artwork links usable at narrow widths", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openMuseumAcceptanceRoute(page, "/museum/network/artists");
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
    });
    const names = page
      .getByRole("main")
      .locator('a[href^="/museum/network/artists/"]');
    await expect(names.first()).toBeVisible();
    for (const width of [320, 820]) {
      await page.setViewportSize({ width, height: 844 });
      const clipped = await names.evaluateAll((links) =>
        links
          .filter((link) => link.scrollWidth > link.clientWidth + 1)
          .map((link) => link.textContent)
      );
      expect(clipped).toEqual([]);
    }
    await page.setViewportSize(MOBILE_VIEWPORT);
    await openMuseumAcceptanceRoute(page, "/museum/network/acquisitions");
    const artwork = page
      .getByRole("main")
      .locator(`a[href="${MUSEUM_SUBJECTS.century.path}"]`);
    const play = page.getByRole("button", { name: /^Play .*CENTURY #31/u });
    await expect(play).toBeVisible();
    await expect(artwork).toBeVisible();
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const size of ["100%", "200%"]) {
        await page.evaluate(async (fontSize) => {
          document.documentElement.style.fontSize = fontSize;
          await document.fonts.ready;
        }, size);
        await play.scrollIntoViewIfNeeded();
        const linkBox = await artwork.boundingBox();
        const controlBox = await play.boundingBox();
        if (!linkBox || !controlBox)
          throw new Error("Missing thumbnail bounds");
        expect(controlBox.y - linkBox.y).toBeGreaterThanOrEqual(24);
        expect(controlBox.width).toBeGreaterThanOrEqual(24);
        expect(controlBox.height).toBeGreaterThanOrEqual(24);
        await artwork.click({
          trial: true,
          position: { x: linkBox.width / 2, y: 12 },
        });
        await play.click({ trial: true });
      }
    }
  });

  test("reaches every kind of page within two clicks of the home page", async ({
    page,
  }) => {
    await openMuseumAcceptanceRoute(page, "/museum/network");
    const firstClick = await museumLinksOnPage(page);
    for (const route of MUSEUM_INDEX_ROUTES.slice(1)) {
      expect(firstClick, `The home page must link ${route.path}`).toContain(
        route.path
      );
    }

    // Second clicks: every Museum link on every page the home page links.
    const reachable = new Set(firstClick);
    const pending = firstClick.filter(
      (path) => path !== "/museum/network" && path !== "/museum/network/search"
    );
    while (pending.length > 0) {
      const batch = pending.splice(0, 4);
      const results = await Promise.all(
        batch.map(async (path) => ({
          path,
          links: await museumLinksInDocument(page, path),
        }))
      );
      for (const { path, links } of results) {
        // Each index lists the items of its kind.
        const route = MUSEUM_INDEX_ROUTES.find((index) => index.path === path);
        const itemPrefix =
          route === undefined || route.navLabel === null
            ? undefined
            : INDEX_ITEM_PREFIX[route.navLabel];
        if (itemPrefix !== undefined) {
          expect(
            links.some((href) => href.startsWith(itemPrefix)),
            `${path} must list its items`
          ).toBe(true);
        }
        for (const href of links) reachable.add(href);
      }
    }

    const all = [...reachable];
    for (const prefix of KIND_PREFIXES) {
      expect(
        all.some((href) => href.startsWith(prefix)),
        `No ${prefix} page is within two clicks of the home page`
      ).toBe(true);
    }
    for (const route of MUSEUM_TEMPLATE_ROUTES) {
      const path = new URL(route.path, "https://museum.invalid").pathname;
      if (route.template === "search") continue;
      expect(
        all,
        `${route.template} page ${path} must be within two clicks of the home page`
      ).toContain(path);
    }
  });

  test("presents a work with its image, tombstone, links and Record", async ({
    page,
  }, testInfo) => {
    const work = MUSEUM_SUBJECTS.molnar;
    await openMuseumAcceptanceRoute(page, work.path);
    await expectMuseumNavigation(page, { label: "Collection", exact: false });
    await expectMuseumHeading(page, work.title);
    await expect(page).toHaveTitle(
      new RegExp(
        `^${escapeRegExp(work.title)}, ${escapeRegExp(work.artist)}.* Â· ${escapeRegExp(MUSEUM_NAME)}$`,
        "u"
      )
    );
    await expectVerifiedMuseumArtwork(page, work.imageName);
    await page.evaluate(() => window.scrollTo(0, 0));
    await retainScreenshot(page, testInfo, "museum-work-themes-and-variations");

    // Tombstone: object number and status word.
    await expect(
      page.getByText(`Object number ${work.objectNumber}`, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("In the Collection", { exact: true }).first()
    ).toBeVisible();
    const links = await museumLinksOnPage(page);
    for (const href of [work.artistPath, work.seriesPath]) {
      expect(links, `The work page must link ${href}`).toContain(href);
    }
    // The acquisition's address follows its title, which a records release
    // may change, so the page need only link one acquisition.
    expect(
      links.some((href) =>
        /^\/museum\/network\/acquisitions\/[^/#?]+$/u.test(href)
      ),
      "The work page must link its acquisition"
    ).toBe(true);
    expect(
      links.some((href) => href.startsWith("/museum/network/decisions/")),
      "The work page must link the decision that brought it"
    ).toBe(true);

    await expectRecordDataOnlyInRecord(page);
    await expectMuseumRecordAtFoot(page);
    await expectMuseumColophon(page);
    await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
    await expectNoDeadMuseumLinks(page);
    if (testInfo.project.name === MOBILE_PROJECT) {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.evaluate(async () => {
        document.documentElement.style.fontSize = "200%";
        await document.fonts.ready;
      });
      const terms = page
        .getByRole("region", { name: "In museum standards", exact: true })
        .getByRole("definition");
      await expect(terms.first()).toBeVisible();
      const squeezed = await terms.evaluateAll((items) =>
        items
          .filter(
            (item) =>
              item.clientWidth <
              5 * Number.parseFloat(getComputedStyle(item).fontSize)
          )
          .map((item) => item.textContent)
      );
      expect(squeezed).toEqual([]);
      await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
    }
  });

  test("names a single-artist work as Title, Artist", async ({ page }) => {
    const work = MUSEUM_SUBJECTS.century;
    await openMuseumAcceptanceRoute(page, work.path);
    await expectMuseumHeading(page, work.title);
    await expect(page).toHaveTitle(
      museumDocumentTitle(`${work.title}, ${work.artist}`)
    );
    await expect(
      page.getByText(`Object number ${work.objectNumber}`, { exact: true })
    ).toBeVisible();
    await expectMuseumRecordAtFoot(page);
  });

  test("keeps the home page still around its slideshow as the works change", async ({
    page,
  }) => {
    await openMuseumAcceptanceRoute(page, "/museum/network");
    const show = page.getByRole("region", {
      name: "Works from the Collection",
      exact: true,
    });
    const slide = show.getByRole("group");
    const below = page.getByRole("heading", {
      level: 2,
      name: "Artists",
      exact: true,
    });
    // Under automation the show starts stopped, so only Next moves it.
    await expect(
      show.getByRole("button", { name: "Play the slideshow", exact: true })
    ).toBeVisible();
    // Full screen appears once the shown image has passed its check.
    await expect(
      show.getByRole("button", { name: "Full screen", exact: true })
    ).toBeVisible({ timeout: 60_000 });
    const pageTop = (locator: typeof show) =>
      locator.evaluate(
        (element) => element.getBoundingClientRect().top + window.scrollY
      );
    const height = (locator: typeof show) =>
      locator.evaluate((element) => element.getBoundingClientRect().height);
    const before = { show: await height(show), below: await pageTop(below) };
    for (let step = 0; step < 2; step += 1) {
      const label = await slide.getAttribute("aria-label");
      await show
        .getByRole("button", { name: "Next work", exact: true })
        .click();
      await expect(slide).not.toHaveAttribute("aria-label", label ?? "", {
        timeout: 60_000,
      });
      expect(await height(show)).toBe(before.show);
      expect(await pageTop(below)).toBe(before.below);
    }
    await expectNoHorizontalOverflow(page, { tolerancePx: 1 });

    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
    });
    const fullScreen = show.getByRole("button", {
      name: "Full screen",
      exact: true,
    });
    await fullScreen.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const close = dialog.getByRole("button", { name: "Close", exact: true });
    await expect(close).toBeFocused();
    await expectZoomDialogFits(page);
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("group")).toBeFocused();
    await page.keyboard.press("=");
    await expect(dialog.getByRole("status")).toHaveText("150%");
    await page.keyboard.press("Shift+Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(
      dialog.getByRole("button", { name: "Fit to screen", exact: true })
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("status")).toHaveText("100%");
    await page.setViewportSize({ width: 820, height: 1000 });
    await expectZoomDialogFits(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(fullScreen).toBeFocused();
    const previous = show.getByRole("button", {
      name: "Previous work",
      exact: true,
    });
    await previous.focus();
    for (const name of ["Previous work", "Play the slideshow", "Next work"]) {
      const button = show.getByRole("button", { name, exact: true });
      await expect(button).toBeFocused();
      await expect(button).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Tab");
    }
  });

  test("keeps the tour and vote results readable with enlarged text", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openMuseumAcceptanceRoute(page, "/museum/network");
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
    });
    const choices = page.getByRole("group", {
      name: "Choose a way in",
      exact: true,
    });
    await expect(choices).toBeVisible();
    const play = page.getByRole("button", {
      name: "Play the tour",
      exact: true,
    });
    await play.focus();
    await expect(play).toBeInViewport({ ratio: 1 });
    const clipped = await choices.getByRole("button").evaluateAll((buttons) =>
      buttons
        .filter((button) => {
          const { left, right } = button.getBoundingClientRect();
          return left < 0 || right > window.innerWidth;
        })
        .map((button) => button.textContent)
    );
    expect(clipped).toEqual([]);

    await page.setViewportSize({ width: 820, height: 1000 });
    const rows = page
      .getByRole("region", { name: "Latest decisions", exact: true })
      .getByRole("listitem");
    await expect(rows.first()).toBeVisible();
    const collisions = await rows.evaluateAll((items) =>
      items
        .filter((item) => {
          const cells = Array.from(item.children, (cell) =>
            cell.getBoundingClientRect()
          );
          return cells.some(
            (cell, i) =>
              cell.left < 0 ||
              cell.right > window.innerWidth ||
              cells
                .slice(i + 1)
                .some(
                  (other) =>
                    other.width > 0 &&
                    cell.width > 0 &&
                    cell.right > other.left &&
                    cell.left < other.right &&
                    cell.bottom > other.top &&
                    cell.top < other.bottom
                )
          );
        })
        .map((item) => item.textContent)
    );
    expect(collisions).toEqual([]);

    await page.setViewportSize({ width: 320, height: 640 });
    await page.addStyleTag({
      content:
        "main, main * { letter-spacing: .12em !important; word-spacing: .16em !important; line-height: 1.5 !important; }",
    });
    const clippedResults = await rows.evaluateAll((items) =>
      items
        .filter((item) =>
          Array.from(item.children).some(
            (cell) => cell.scrollWidth > cell.clientWidth + 1
          )
        )
        .map((item) => item.textContent)
    );
    expect(clippedResults).toEqual([]);

    const figures = page.getByRole("region", { name: "Figures", exact: true });
    await expect(
      figures.getByText("Acquisitions", { exact: true })
    ).toBeVisible();
    const clippedFigures = await figures.evaluate((section) =>
      Array.from(section.querySelectorAll("dt, dd"))
        .filter((cell) => cell.scrollWidth > cell.clientWidth + 1)
        .map((cell) => cell.textContent)
    );
    expect(clippedFigures).toEqual([]);
  });

  test("does not play the home page's slideshow under reduced motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openMuseumAcceptanceRoute(page, "/museum/network");
    const show = page.getByRole("region", {
      name: "Works from the Collection",
      exact: true,
    });
    await expect(
      show.getByRole("button", { name: "Play the slideshow", exact: true })
    ).toBeVisible();
    await expect(
      show.getByRole("button", { name: "Full screen", exact: true })
    ).toBeVisible({ timeout: 60_000 });
    const label = await show.getByRole("group").getAttribute("aria-label");
    // Past one dwell of the playing show, the same work is still shown.
    await page.waitForTimeout(10_000);
    await expect(show.getByRole("group")).toHaveAttribute(
      "aria-label",
      label ?? ""
    );
  });

  test("moves the home page's tour station by station without moving the page", async ({
    page,
  }) => {
    await openMuseumAcceptanceRoute(page, "/museum/network");
    const tour = page.getByRole("region", {
      name: "The museum of the network",
      exact: true,
    });
    const chooser = tour.getByRole("group", {
      name: "Choose a way in",
      exact: true,
    });
    const headline = tour.getByRole("heading", { level: 2 });
    const below = page.getByRole("heading", {
      level: 2,
      name: "Artists",
      exact: true,
    });
    await tour.scrollIntoViewIfNeeded();
    await expect(headline).toHaveText("The museum of the network");
    await expect(
      chooser.getByRole("button", { name: "Surprise me", exact: true })
    ).toBeVisible();
    // Under automation the tour does not play by itself, even in view.
    await page.waitForTimeout(6_000);
    await expect(headline).toHaveText("The museum of the network");
    const pageTop = (locator: typeof tour) =>
      locator.evaluate(
        (element) => element.getBoundingClientRect().top + window.scrollY
      );
    const height = (locator: typeof tour) =>
      locator.evaluate((element) => element.getBoundingClientRect().height);
    const next = tour.getByRole("button", {
      name: "Next station",
      exact: true,
    });
    // On wide screens the tour keeps one height, so nothing below it moves;
    // on phones it follows its content, and Previous and Next, beside the
    // counter, stay where the visitor's thumb is.
    const wide = (page.viewportSize()?.width ?? 0) >= 1024;
    const before = {
      tour: await height(tour),
      below: await pageTop(below),
      next: await pageTop(next),
    };
    const seen: string[] = [];
    for (let station = 1; station <= 7; station += 1) {
      await next.click();
      await expect(
        tour.getByText(`Station ${station} of 7`, { exact: true })
      ).toBeVisible();
      seen.push((await headline.textContent()) ?? "");
      if (wide) {
        expect(await height(tour)).toBe(before.tour);
        expect(await pageTop(below)).toBe(before.below);
      } else if (station < 7) {
        expect(await pageTop(next)).toBe(before.next);
      }
    }
    expect(seen[0]).toBe("This work lives on Ethereum as a token.");
    // The work is drawn at random; a Meme Card purchase names the card.
    expect(seen[1]).toMatch(/^The network chose (it|its Meme Card)\.$/u);
    expect(seen[6]).toBe(
      "Every museum in history has had an owner. This one has a network."
    );
    // The arrow keys move it too, from any of its controls. On the last
    // station Next becomes "Start again", so the key goes to Previous.
    await tour
      .getByRole("button", { name: "Previous station", exact: true })
      .press("ArrowLeft");
    await expect(
      tour.getByText("Station 6 of 7", { exact: true })
    ).toBeVisible();
    await tour
      .getByRole("button", { name: "Switch off 6529.io", exact: true })
      .click();
    await expect(
      tour.getByText(
        "Without 6529.io, the record is still in the registry on Ethereum and its image is still on IPFS, where any other site or program can read and check them.",
        { exact: true }
      )
    ).toBeVisible();
    await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
  });

  test("shows a flashing animation's still first and fetches the GIF only on Play", async ({
    page,
  }) => {
    const requests = gifRequests(page);
    await openMuseumAcceptanceRoute(page, FLASHING_WORK.path);
    await expect(
      page.getByText(FLASHING_WORK.label, { exact: true })
    ).toBeVisible();
    const fullScreen = page.getByRole("button", {
      name: "Full screen",
      exact: true,
    });
    await expect(fullScreen).toBeVisible({ timeout: 60_000 });
    expect(requests, "Nothing may load the GIF before Play").toEqual([]);

    const play = page.getByRole("button", {
      name: "Play flashing animation",
      exact: true,
    });
    if ((await play.count()) === 0) {
      // The record still holds the animation back: the still alone.
      await expect(page.getByText(/^Flashing imagery\./u)).toHaveCount(0);
      return;
    }
    // The warning is on the page, beside Play, and describes it before use.
    await expect(play).toHaveAccessibleDescription(/^Flashing imagery\./u);
    await play.click();
    const stage = page.getByRole("main").locator("[data-animation-stage]");
    await expect(stage).toBeVisible({ timeout: 90_000 });
    // The limit shown is the record's; the frame holds to it.
    const playingLabel = page.getByText(FLASHING_WORK.playingLabel);
    await expect(playingLabel).toBeVisible();
    const limit = Number(
      FLASHING_WORK.playingLabel.exec(
        (await playingLabel.textContent()) ?? ""
      )?.[1]
    );
    expect(limit).toBeGreaterThan(0);
    expect(limit).toBeLessThanOrEqual(FLASHING_WORK.reviewedCeilingPx);
    const box = await stage.boundingBox();
    expect(box?.width ?? Infinity).toBeLessThanOrEqual(limit);
    expect(box?.height ?? Infinity).toBeLessThanOrEqual(limit);
    await expect(fullScreen).toHaveCount(0);
    expect(requests.length).toBeGreaterThan(0);
    for (const url of requests) {
      expect(new URL(url).pathname).toContain(`/ipfs/${FLASHING_WORK.gifCid}`);
    }
    await page
      .getByRole("button", { name: "Stop the animation", exact: true })
      .click();
    await expect(stage).toHaveCount(0);
    await expect(fullScreen).toBeVisible();
    await expect(play).toBeFocused();
  });

  test("offers only the still of a flashing animation under reduced motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const requests = gifRequests(page);
    await openMuseumAcceptanceRoute(page, FLASHING_WORK.path);
    await expect(
      page.getByText(FLASHING_WORK.label, { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Full screen", exact: true })
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      page.getByRole("button", { name: "Play flashing animation" })
    ).toHaveCount(0);
    await expect(page.getByText(/^Flashing imagery\./u)).toHaveCount(0);
    expect(requests).toEqual([]);
  });

  test("opens a work from its card's image", async ({ page }) => {
    const work = MUSEUM_SUBJECTS.molnar;
    await openMuseumAcceptanceRoute(page, work.seriesPath);
    const card = page
      .getByRole("main")
      .getByRole("article")
      .filter({
        has: page.getByRole("link", {
          name: new RegExp(escapeRegExp(work.title), "u"),
        }),
      })
      .first();
    // Until the image passes its hash check the card holds a placeholder
    // with the same name, which the verified <img> then replaces; wait for
    // that <img>, loaded, so the click never meets a node about to go.
    const image = card.getByRole("img", { name: work.imageName });
    await expect(image).toBeVisible({ timeout: 60_000 });
    await expect
      .poll(
        () =>
          image.evaluate(
            (element) =>
              element instanceof HTMLImageElement &&
              element.complete &&
              element.naturalWidth > 0
          ),
        { timeout: 60_000 }
      )
      .toBe(true);
    // Bounded, so an image gone by now fails here, not at the test timeout.
    await image.scrollIntoViewIfNeeded({ timeout: 10_000 });
    const box = await image.boundingBox();
    if (box === null) throw new Error("The card's image must be on screen");
    // A click on the image itself, where a visitor clicks, not on the caption.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    // The click starts a navigation, so it has the time every navigation in
    // this spec has, not expect's five seconds: the gate serves from a dev
    // server, where the work page can take longer than that to arrive.
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegExp(work.path)}$`, "u"),
      { timeout: MUSEUM_COLD_LOAD_TIMEOUT_MS }
    );
  });

  test("keeps representative Museum templates free of automated WCAG A and AA violations", async ({
    page,
  }) => {
    for (const path of [
      "/museum/network",
      "/museum/network/collection",
      MUSEUM_SUBJECTS.molnar.path,
      "/museum/network/acquisitions/the-system-in-seven-states",
    ]) {
      await openMuseumAcceptanceRoute(page, path);
      await expectAxeClean(page, { route: path });
    }
  });

  test("keeps Museum section navigation keyboard-visible and touch-sized", async ({
    page,
  }) => {
    await openMuseumAcceptanceRoute(page, "/museum/network");
    const links = page
      .getByRole("navigation", { name: MUSEUM_NAVIGATION_NAME, exact: true })
      .getByRole("link");

    await expect
      .poll(
        async () => {
          const firstLink = links.first();
          const secondLink = links.nth(1);
          const [firstBefore, secondBefore] = await Promise.all([
            firstLink.elementHandle(),
            secondLink.elementHandle(),
          ]);
          if (firstBefore === null || secondBefore === null) {
            return false;
          }

          try {
            await firstBefore.focus();
            await page.keyboard.press("Tab");
            if (
              await secondBefore.evaluate(
                (link) => link === document.activeElement
              )
            ) {
              return true;
            }

            const [firstAfter, secondAfter] = await Promise.all([
              firstLink.elementHandle(),
              secondLink.elementHandle(),
            ]);
            const linksWereReplaced =
              firstAfter === null ||
              secondAfter === null ||
              !(await firstBefore.evaluate(
                (before, after) => before === after,
                firstAfter
              )) ||
              !(await secondBefore.evaluate(
                (before, after) => before === after,
                secondAfter
              ));
            if (linksWereReplaced) {
              return false;
            }

            throw new Error(
              "Museum navigation Tab order failed without DOM replacement"
            );
          } catch (error) {
            if (isDetachedElementError(error)) {
              return false;
            }
            throw error;
          }
        },
        { timeout: 20_000 }
      )
      .toBe(true);

    const focusAndTarget = await links.nth(1).evaluate((link) => {
      const style = getComputedStyle(link);
      const bounds = link.getBoundingClientRect();
      return {
        hasVisibleFocus:
          style.outlineStyle !== "none" || style.boxShadow !== "none",
        height: bounds.height,
      };
    });
    expect(focusAndTarget.hasVisibleFocus).toBe(true);
    expect(focusAndTarget.height).toBeGreaterThanOrEqual(44);

    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
      window.scrollTo({ top: 0, behavior: "instant" });
    });
    await expectMuseumNavigation(page, { label: null, exact: true });
    const search = page.getByRole("search");
    if (page.viewportSize()?.width === DESKTOP_VIEWPORT.width) {
      await expect(search.getByRole("button")).toBeVisible();
    }
    const targets = links
      .or(search.getByRole("searchbox"))
      .or(search.getByRole("button"));
    const collisions = await targets.evaluateAll((controls) => {
      const boxes = controls.map((control) => control.getBoundingClientRect());
      return controls.flatMap((control, index) => {
        const box = boxes[index]!;
        const center = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2
        );
        const overlaps = boxes.some(
          (other) =>
            other !== box &&
            other.left < box.right &&
            other.right > box.left &&
            other.top < box.bottom &&
            other.bottom > box.top
        );
        if (!overlaps && control.contains(center)) return [];
        return [control.textContent?.trim() || control.tagName];
      });
    });
    expect(collisions).toEqual([]);
  });
});

// A clipped ancestor can mask overflow in page-level geometry checks.
// Measure the visible text of the summaries and every rendered vote cell.
async function expectVotesToFit(page: Page) {
  const section = page.getByRole("region", {
    name: "How the 6529 Network voted",
    exact: true,
  });
  await expect(
    page
      .getByRole("region", { name: "How the 6529 Network voted", exact: true })
      .locator("#vote-table")
  ).toBeVisible();
  await expect(section.getByRole("table").first()).toBeVisible();
  await expect(section.getByRole("definition").first()).toBeVisible();
  await page.evaluate(async () => {
    document.documentElement.style.fontSize = "200%";
    await document.fonts.ready;
  });
  for (const viewport of [
    MOBILE_VIEWPORT,
    { width: 320, height: 640 },
    { width: 820, height: 1000 },
  ]) {
    await page.setViewportSize(viewport);
    const first = section.getByRole("table").first();
    const row = first.getByRole("row").nth(1);
    await expect(row.getByRole("rowheader")).toBeVisible();
    await expect(row.getByRole("cell")).toHaveCount(2);
    await expect(first.getByRole("columnheader")).toHaveCount(3);
    const clipped = await page
      .getByRole("region", { name: "How the 6529 Network voted", exact: true })
      .locator("dd, th, td")
      .filter({ visible: true })
      .evaluateAll((cells) =>
        cells
          .filter((cell) => {
            const range = document.createRange();
            range.selectNodeContents(cell);
            return Array.from(range.getClientRects()).some(
              (rect) =>
                rect.width > 0 &&
                (rect.left < -1 || rect.right > window.innerWidth + 1)
            );
          })
          .map((cell) => cell.textContent)
      );
    expect(clipped).toEqual([]);
    // Check the digits separately. A cast label can wrap to another
    // line, but a TDH amount must remain readable as one number.
    const splits = await page
      .getByRole("region", { name: "How the 6529 Network voted", exact: true })
      .locator("tbody td:nth-child(3):visible")
      .evaluateAll((cells) => {
        const broken: string[] = [];
        for (const cell of cells) {
          const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            for (const match of (node.textContent ?? "").matchAll(
              /\p{Nd}[\p{Nd},.\u202f\u00a0]*/gu
            )) {
              const range = document.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              if (range.getClientRects().length > 1) broken.push(match[0]);
            }
          }
        }
        return broken;
      });
    expect(splits).toEqual([]);
  }
}

test.describe("Museum catalogue templates at 390 and 1440 px @surface @readonly", () => {
  test.setTimeout(180_000);

  test.beforeEach(async ({ page }, testInfo) => {
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    const viewport =
      testInfo.project.name === MOBILE_PROJECT
        ? MOBILE_VIEWPORT
        : DESKTOP_VIEWPORT;
    await page.setViewportSize(viewport);
    expect(page.viewportSize()).toEqual(viewport);
  });

  for (const route of MUSEUM_TEMPLATE_ROUTES) {
    test(`renders the ${route.template} template without cut-off content`, async ({
      page,
    }) => {
      await openMuseumAcceptanceRoute(page, route.path);
      await expectMuseumNavigation(page, {
        label: route.navLabel,
        exact: isSectionPage(route),
      });
      await expectMuseumHeading(page, route.heading);
      if (route.heading !== null && route.template !== "work") {
        await expect(page).toHaveTitle(
          museumDocumentTitle(route.documentTitle ?? route.heading)
        );
      } else {
        await expect(page).toHaveTitle(
          new RegExp(`. Â· ${escapeRegExp(MUSEUM_NAME)}$`, "u")
        );
      }
      await expectMuseumColophon(page);
      await expectMuseumGeometryAcceptance(page);
      if (route.endsWithRecord) {
        await expectMuseumRecordAtFoot(page);
      }
      await expectNoDeadMuseumLinks(page);
      if (
        route.template === "search" &&
        page.viewportSize()?.width === MOBILE_VIEWPORT.width
      ) {
        await page.setViewportSize({ width: 320, height: 640 });
        await page.evaluate(async () => {
          document.documentElement.style.fontSize = "200%";
          await document.fonts.ready;
        });
        const field = page
          .getByRole("main")
          .getByRole("searchbox", { name: "Search the Museum", exact: true });
        await expect(field).toHaveValue("Casey");
        await field.press("End");
        const space = await field.evaluate((el) => {
          const style = getComputedStyle(el);
          return (
            (el.clientWidth -
              Number.parseFloat(style.paddingLeft) -
              Number.parseFloat(style.paddingRight)) /
            Number.parseFloat(style.fontSize)
          );
        });
        expect(space).toBeGreaterThanOrEqual(4);
        await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
      }
      if (
        route.template === "decision" &&
        page.viewportSize()?.width === MOBILE_VIEWPORT.width
      ) {
        await expectVotesToFit(page);
      }
    });
  }

  test("renders the policy template without cut-off content", async ({
    page,
  }) => {
    // A policy has a page only once a recorded decision adopts it, so its
    // address comes from About's Policies list rather than a fixed slug.
    await openMuseumAcceptanceRoute(page, "/museum/network/about");
    const policiesHeading = page
      .getByRole("main")
      .getByRole("heading", { level: 3, name: "Policies", exact: true });
    test.skip(
      (await policiesHeading.count()) === 0,
      "No recorded decision adopts a policy yet, so no policy page exists."
    );
    const policyLink = page
      .getByRole("main")
      .getByRole("heading", { level: 3, name: "Policies", exact: true })
      .locator("xpath=..")
      .getByRole("link")
      .first();
    const name = (await policyLink.innerText()).trim();
    const href = await policyLink.getAttribute("href");
    expect(href).toMatch(/^\/museum\/network\/policies\/[^/]+$/u);
    await openMuseumAcceptanceRoute(page, href ?? "");
    await expectMuseumNavigation(page, { label: "Decisions", exact: false });
    await expectMuseumHeading(page, name);
    await expect(page).toHaveTitle(museumDocumentTitle(name));
    await expectMuseumColophon(page);
    await expectMuseumGeometryAcceptance(page);
    await expectMuseumRecordAtFoot(page);
    await expectNoDeadMuseumLinks(page);
  });
});
