import type { Page } from "@playwright/test";

import {
  expect,
  expectNoHorizontalOverflow,
  waitForRouteReady,
} from "../testHelpers";
import { gotoDocumentWithTransientRetry } from "./routeReadiness";
import { expectMuseumPath } from "./museumNavigation";

/**
 * Shared contract for the 6529 Network Museum at `/museum/network`, which is
 * computed from the verified records of the 6529 Provenance registry and
 * structured by the catalogue model: ten kinds, one page template each.
 *
 * Data-dependent assertions name subjects the catalog has held since its
 * first release, all in release 1 of the registry the Museum reads. Later
 * releases add works, artists, acquisitions and texts and never remove these,
 * so assertions check presence and structure, not counts.
 */

export const MUSEUM_NAME = "6529 Network Museum";

/** The registry can be read cold on the first request of a server process. */
export const MUSEUM_COLD_LOAD_TIMEOUT_MS = 120_000;

export const MUSEUM_RELEASE_ACCEPTANCE_VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 1000 },
  { name: "mobile-390", width: 390, height: 844 },
] as const;

export const MUSEUM_NAVIGATION_NAME = "Museum";

/** Collection · Artists · Acquisitions · Decisions · Essays · About. */
export const MUSEUM_NAVIGATION_LABELS = [
  "Collection",
  "Artists",
  "Acquisitions",
  "Decisions",
  "Essays",
  "About",
] as const;

export type MuseumNavigationLabel = (typeof MUSEUM_NAVIGATION_LABELS)[number];

export interface MuseumIndexRoute {
  readonly path: string;
  /** The H1: the Museum's name on the home page, the kind on an index. */
  readonly heading: string;
  /** The navigation item the index is, or null for the home page. */
  readonly navLabel: MuseumNavigationLabel | null;
  /** The document title, when it is not the H1: About opens on its idea. */
  readonly documentTitle?: string;
}

export const MUSEUM_INDEX_ROUTES: readonly MuseumIndexRoute[] = [
  { path: "/museum/network", heading: MUSEUM_NAME, navLabel: null },
  {
    path: "/museum/network/collection",
    heading: "Collection",
    navLabel: "Collection",
  },
  { path: "/museum/network/artists", heading: "Artists", navLabel: "Artists" },
  {
    path: "/museum/network/acquisitions",
    heading: "Acquisitions",
    navLabel: "Acquisitions",
  },
  {
    path: "/museum/network/decisions",
    heading: "Decisions",
    navLabel: "Decisions",
  },
  { path: "/museum/network/essays", heading: "Essays", navLabel: "Essays" },
  {
    path: "/museum/network/about",
    heading: "The museum of the network",
    navLabel: "About",
    documentTitle: "About",
  },
];

/** Subjects from the catalog's first release that every later release keeps. */
export const MUSEUM_SUBJECTS = {
  /** A work with a verified image, two artists, a series and an acquisition. */
  molnar: {
    path: "/museum/network/works/6529NM-W-0029",
    title: "Themes and Variations #210",
    artist: "Vera Molnár",
    objectNumber: "6529NM.2026.003.01",
    imageName: /cobalt blue and warm white/u,
    artistPath: "/museum/network/artists/vera-molnar",
    seriesPath: "/museum/network/series/themes-and-variations",
  },
  /** A single-artist work, accession 6529NM.2026.001.01. */
  century: {
    path: "/museum/network/works/6529NM-W-0001",
    title: "CENTURY #31",
    artist: "Casey Reas",
    objectNumber: "6529NM.2026.001.01",
    seriesPath: "/museum/network/series/century",
  },
} as const;

export type MuseumTemplate =
  | "home"
  | "index"
  | "work"
  | "artist"
  | "organization"
  | "acquisition"
  | "series"
  | "decision"
  | "policy"
  | "essay"
  | "about"
  | "search";

export interface MuseumTemplateRoute {
  readonly template: MuseumTemplate;
  readonly path: string;
  /** The H1 when the records fix it; null when only one H1 is required. */
  readonly heading: string | null;
  /** The navigation item the page sits under, or null. */
  readonly navLabel: MuseumNavigationLabel | null;
  /** Kind pages end with the Record block for their subject. */
  readonly endsWithRecord: boolean;
  /**
   * The page title when it names more than the H1: a decision titled after
   * its acquisition says what was decided ("Gift vote: …") above a heading
   * that names the subject.
   */
  readonly documentTitle?: string;
}

/**
 * One representative page per template. A policy has a page only once a
 * recorded decision adopts it, so the policy template has no fixed address
 * here; the IA gate reaches it from About's Policies list when one exists.
 */
export const MUSEUM_TEMPLATE_ROUTES: readonly MuseumTemplateRoute[] = [
  {
    template: "home",
    path: "/museum/network",
    heading: MUSEUM_NAME,
    navLabel: null,
    endsWithRecord: false,
  },
  {
    template: "index",
    path: "/museum/network/collection",
    heading: "Collection",
    navLabel: "Collection",
    endsWithRecord: false,
  },
  {
    template: "work",
    path: MUSEUM_SUBJECTS.molnar.path,
    heading: MUSEUM_SUBJECTS.molnar.title,
    navLabel: "Collection",
    endsWithRecord: true,
  },
  {
    template: "artist",
    path: "/museum/network/artists/casey-reas",
    heading: "Casey Reas",
    navLabel: "Artists",
    endsWithRecord: true,
  },
  {
    template: "organization",
    path: "/museum/network/organizations/magnum-photos",
    heading: "Magnum Photos",
    navLabel: "Artists",
    endsWithRecord: true,
  },
  {
    template: "acquisition",
    path: "/museum/network/acquisitions/the-system-in-seven-states",
    heading: "The System in Seven States",
    navLabel: "Acquisitions",
    endsWithRecord: true,
  },
  {
    template: "series",
    path: MUSEUM_SUBJECTS.century.seriesPath,
    heading: "CENTURY",
    navLabel: "Collection",
    endsWithRecord: true,
  },
  {
    // Release 2 titles this decision through its on-chain label, and a title
    // the record gives itself is the heading and the page title alike, with
    // no kind in front ("Gift vote" stays the eyebrow).
    template: "decision",
    path: "/museum/network/decisions/1296797",
    heading:
      "Gift of Themes and Variations #210 by Vera Molnár and Martin Grasser",
    navLabel: "Decisions",
    endsWithRecord: true,
  },
  {
    template: "essay",
    path: "/museum/network/essays/a-field-of-practice",
    heading: "A field of practice",
    navLabel: "Essays",
    endsWithRecord: true,
  },
  {
    template: "about",
    path: "/museum/network/about",
    heading: "The museum of the network",
    documentTitle: "About",
    navLabel: "About",
    endsWithRecord: false,
  },
  {
    template: "search",
    path: "/museum/network/search?q=Casey",
    heading: "Search",
    navLabel: null,
    endsWithRecord: false,
  },
];

/** "Title · 6529 Network Museum"; the home page's title is the Museum's name. */
export function museumDocumentTitle(name: string): string {
  return name === MUSEUM_NAME ? name : `${name} · ${MUSEUM_NAME}`;
}

// The footer's colophon, as the Museum language review worded it:
// "Drawn from 589 records on the 6529 Provenance registry, as of block …".
export const MUSEUM_COLOPHON_PATTERN =
  /^Drawn from (?:[\d,]+ records|one record) on the 6529 Provenance registry(?:, as of block [\d,]+)?\.$/u;

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

// Loading and fallback strings never belong on a Museum page; a page that
// still shows one has media that did not resolve.
const unresolvedMediaPatternSource = [
  "Loading image.",
  "Image displayed.",
  "Image unavailable.",
  "This image is temporarily unavailable.",
  "No public image is available for this record.",
  "The public record does not currently include an image for this work.",
]
  .map(escapeRegExp)
  .join("|");

/** Opens a Museum page and waits until its address has settled. */
export async function openMuseumAcceptanceRoute(page: Page, path: string) {
  const response = await gotoDocumentWithTransientRetry(page, path);
  expect(response?.status(), `${path} did not return a document response`).toBe(
    200
  );
  await waitForRouteReady(page, { timeout: MUSEUM_COLD_LOAD_TIMEOUT_MS });
  await expectMuseumPath(
    page,
    new URL(path, "https://museum.invalid").pathname
  );
  await expect(page.locator("main").first()).toBeVisible();
}

/** The six sections, in order, with the current section marked. */
export async function expectMuseumNavigation(
  page: Page,
  active: {
    readonly label: MuseumNavigationLabel | null;
    /** True on the index itself, false on a kind page under it. */
    readonly exact: boolean;
  }
) {
  const navigation = page.getByRole("navigation", {
    name: MUSEUM_NAVIGATION_NAME,
    exact: true,
  });
  await expect(navigation).toBeVisible();
  // Below lg the row ends with Search, the Museum's one search control there;
  // on the search page that link is the current one.
  const width = page.viewportSize()?.width ?? Number.POSITIVE_INFINITY;
  const narrow = width < MUSEUM_HEADER_SEARCH_OPEN_MIN_WIDTH;
  await expect(navigation.getByRole("link")).toHaveText(
    narrow
      ? [...MUSEUM_NAVIGATION_LABELS, MUSEUM_NAVIGATION_SEARCH]
      : [...MUSEUM_NAVIGATION_LABELS]
  );
  const onSearch = new URL(page.url()).pathname === "/museum/network/search";
  const current =
    active.label ?? (narrow && onSearch ? MUSEUM_NAVIGATION_SEARCH : null);
  // The links the role query reaches are the visible ones (the narrow-only
  // Search link is hidden from lg up); exactly the current one is marked.
  await expect
    .poll(() =>
      navigation
        .getByRole("link")
        .evaluateAll((links) =>
          links
            .filter((link) => link.hasAttribute("aria-current"))
            .map((link) => link.textContent?.trim() ?? "")
        )
    )
    .toEqual(current === null ? [] : [current]);
  if (current !== null) {
    await expect(
      navigation.getByRole("link", { name: current, exact: true })
    ).toHaveAttribute(
      "aria-current",
      active.exact || current === MUSEUM_NAVIGATION_SEARCH ? "page" : "true"
    );
  }
  await expectMuseumSearch(page);
}

/** Tailwind's `lg`: the header shows the search box open from here up. */
const MUSEUM_HEADER_SEARCH_OPEN_MIN_WIDTH = 1024;

const MUSEUM_SEARCH_LABEL = "Search the Museum";

/** The navigation's last link below lg: the Museum's search page. */
const MUSEUM_NAVIGATION_SEARCH = "Search";

/**
 * The header search. From `lg` up the box is open in the header. Below it the
 * header shows no box and no search button of its own (judge finding V-004:
 * one search control beside the site's); the navigation's last link, Search,
 * opens the Museum's search page.
 */
async function expectMuseumSearch(page: Page) {
  // The header's box is the page's one search landmark.
  const searchBox = page
    .getByRole("search")
    .getByRole("searchbox", { name: MUSEUM_SEARCH_LABEL, exact: true });
  const width = page.viewportSize()?.width ?? Number.POSITIVE_INFINITY;
  if (width >= MUSEUM_HEADER_SEARCH_OPEN_MIN_WIDTH) {
    await expect(searchBox.first()).toBeVisible();
    return;
  }
  await expect(searchBox).toBeHidden();
  const searchLink = page
    .getByRole("navigation", { name: MUSEUM_NAVIGATION_NAME, exact: true })
    .getByRole("link", { name: MUSEUM_NAVIGATION_SEARCH, exact: true });
  await expect(searchLink).toHaveAttribute("href", "/museum/network/search");
}

/** One H1, naming the page when the records fix its name. */
export async function expectMuseumHeading(page: Page, name: string | null) {
  const headings = page.getByRole("main").getByRole("heading", { level: 1 });
  await expect(headings).toHaveCount(1);
  if (name !== null) {
    await expect(
      page.getByRole("heading", { level: 1, name, exact: true })
    ).toBeVisible();
  } else {
    await expect(headings).toBeVisible();
  }
}

/** Every page shows what it was computed from in the footer colophon. */
export async function expectMuseumColophon(page: Page) {
  await expect(page.getByText(MUSEUM_COLOPHON_PATTERN)).toBeVisible();
}

/** The section under the page's last "Record" heading. */
export function museumRecordBlock(page: Page) {
  return page
    .getByRole("heading", { level: 2, name: "Record", exact: true })
    .last()
    .locator("xpath=ancestor::section[1]");
}

/**
 * The page ends with Record: the last section heading is "Record", and the
 * proof under it names the page's subject by its full registry identifier.
 */
export async function expectMuseumRecordAtFoot(page: Page) {
  const record = page.getByRole("heading", {
    level: 2,
    name: "Record",
    exact: true,
  });
  await expect(record.first()).toBeVisible();
  const sectionHeadings = await page.evaluate((navigationName) => {
    const navigation = [...document.querySelectorAll("nav")].find(
      (element) => element.getAttribute("aria-label") === navigationName
    );
    const root = navigation?.closest(".tailwind-scope") ?? document.body;
    return [...root.querySelectorAll("h2")]
      .filter((heading) => heading.getClientRects().length > 0)
      .map((heading) => heading.textContent?.replace(/\s+/gu, " ").trim());
  }, MUSEUM_NAVIGATION_NAME);
  expect(
    sectionHeadings.at(-1),
    `Record must be the last section; found ${JSON.stringify(sectionHeadings)}`
  ).toBe("Record");
  const block = museumRecordBlock(page);
  await expect(
    // The full record ID, given to screen readers beside its short form; the
    // label is the judged copy's "Record ID" (formerly "Subject").
    block.getByText(/^Record ID: 0x[0-9a-f]{64}$/iu).first()
  ).toBeAttached();
  // Records about the subject sit collapsed above the subject's own proof.
  await expect(
    block
      .getByText("Version", { exact: true })
      .filter({ visible: true })
      .first()
  ).toBeVisible();
}

/** No link without a destination. */
export async function expectNoDeadMuseumLinks(page: Page) {
  const deadLinks = await page.evaluate(() =>
    [...document.querySelectorAll("a")]
      .map((anchor) => anchor.getAttribute("href"))
      .filter(
        (href) => href === null || href.trim().length === 0 || href === "#"
      )
  );
  expect(deadLinks).toEqual([]);
}

/** Same-site Museum addresses linked from the current page. */
export async function museumLinksOnPage(page: Page): Promise<string[]> {
  const hrefs = await page.evaluate(() =>
    [...document.querySelectorAll("a[href]")].map(
      (anchor) => (anchor as HTMLAnchorElement).href
    )
  );
  const origin = new URL(page.url()).origin;
  return [
    ...new Set(
      hrefs.flatMap((href) => {
        const url = new URL(href);
        return url.origin === origin &&
          url.pathname.startsWith("/museum/network")
          ? [url.pathname.replace(/\/+$/u, "")]
          : [];
      })
    ),
  ];
}

/**
 * A work's image: fetched by CID, checked against its SHA-256, then shown.
 * The full-screen control appears only once the check has passed.
 */
export async function expectVerifiedMuseumArtwork(
  page: Page,
  name: string | RegExp
) {
  const image = page.getByRole("img", { name }).first();
  // The page can swap the image element while it settles, which detaches it
  // mid-scroll; scroll again until the element in place stays attached.
  await expect(async () => {
    await image.scrollIntoViewIfNeeded({ timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
  await expect
    .poll(
      () =>
        image.evaluate(
          (element) =>
            element instanceof HTMLImageElement &&
            element.complete &&
            element.naturalWidth > 0
        ),
      {
        timeout: 60_000,
        message: "The work's image must pass its SHA-256 check and decode",
      }
    )
    .toBe(true);
  // The image viewer's own control (it opens a dialog), not a live
  // generator's, which a generative work shows above its still.
  await expect(
    page
      .getByRole("button", { name: "Full screen", exact: true })
      .locator('xpath=self::*[@aria-haspopup="dialog"]')
  ).toBeVisible();
}

async function waitForLazyImageFrame(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );
}

async function settleImages(
  page: Page,
  selector: string,
  navigationName?: string
) {
  const images = page.locator(selector);
  const expected = new Map<string, { count: number; label: string }>();
  let stableSince = Date.now();
  let geometryIssues: string[] = [];

  // A verified blob can replace a placeholder between any two samples.
  // Retain each occurrence even if a later render removes or reorders it.
  const remember = (
    inventory: ReturnType<typeof sampleMuseumImages>["inventory"]
  ) => {
    for (const image of inventory) {
      if (image.occurrence <= (expected.get(image.key)?.count ?? 0)) continue;
      expected.set(image.key, {
        count: image.occurrence,
        label: image.label,
      });
      stableSince = Date.now();
    }
  };

  await expect
    .poll(
      async () => {
        const { inventory } = await images.evaluateAll(sampleMuseumImages);
        remember(inventory);
        // Keep the next unresolved lazy image in view until the browser finishes
        // it. A two-frame visit followed by scrolling to the bottom can leave
        // native lazy loading (or a newly selected responsive source) deferred.
        const pending = inventory.find(
          (image) => !image.loaded && !image.failed
        );
        if (pending !== undefined) {
          await images.evaluateAll((elements, identity) => {
            const matches = elements.filter((element) => {
              const image = element as HTMLImageElement;
              return (
                `${image.alt} (${image.getAttribute("src") ?? ""})` ===
                identity.key
              );
            });
            matches[identity.occurrence - 1]?.scrollIntoView({
              block: "center",
            });
          }, pending);
          await waitForLazyImageFrame(page);
        }
        const readyToMeasure =
          navigationName === undefined || Date.now() - stableSince >= 500;
        const { inventory: current, issues } =
          readyToMeasure && navigationName !== undefined
            ? await page.evaluate(sampleMuseumImages, {
                selector,
                navigationName,
              })
            : await images.evaluateAll(sampleMuseumImages);
        remember(current);
        geometryIssues = issues;
        const problems: string[] = [];
        for (const [key, { count, label }] of expected) {
          const matches = current.filter((image) => image.key === key);
          if (matches.length < count)
            problems.push(`Media disappeared or was replaced: ${label}`);
          for (const image of matches) {
            if (image.failed) problems.push(`Image failed to decode: ${label}`);
            else if (!image.loaded)
              problems.push(`Image still loading: ${label}`);
          }
        }
        if (!readyToMeasure || Date.now() - stableSince < 500)
          problems.push("Media inventory is still settling");
        return problems;
      },
      {
        timeout: 30_000,
        intervals: [100, 250],
        message:
          "Every observed Museum image must remain present and decode successfully",
      }
    )
    .toEqual([])
    .catch(async (error: unknown) => {
      const state = await images.evaluateAll((elements) => {
        const safeUrl = (value: string | null) => {
          if (!value) return value;
          try {
            const base =
              typeof document === "undefined"
                ? "https://example.invalid"
                : document.baseURI;
            const url = new URL(value, base);
            if (!["https:", "http:"].includes(url.protocol))
              return "[non-HTTP URL]";
            return `${url.origin}${url.pathname}`;
          } catch {
            return "[invalid URL]";
          }
        };
        return elements.map((element) => {
          const image = element as HTMLImageElement;
          return {
            alt: image.alt,
            src: safeUrl(image.getAttribute("src")),
            currentSrc: safeUrl(image.currentSrc),
            // Data URLs contain commas that are not candidate separators. Drop
            // the entire field before splitting so no inline payload is logged.
            srcSet: /(?:^|[\s,])data:/iu.test(
              image.getAttribute("srcset") ?? ""
            )
              ? "[inline srcset redacted]"
              : (image.getAttribute("srcset") ?? "")
                  .split(",")
                  .map((candidate) => {
                    const [url, descriptor] = candidate.trim().split(/\s+/u);
                    return { url: safeUrl(url ?? null), descriptor };
                  }),
            sizes: image.getAttribute("sizes"),
            loading: image.loading,
            complete: image.complete,
            naturalWidth: image.naturalWidth,
            naturalHeight: image.naturalHeight,
          };
        });
      });
      throw new Error(
        `${error instanceof Error ? error.message : String(error)}\nBrowser media state: ${JSON.stringify(state)}`,
        { cause: error }
      );
    });
  return geometryIssues;
}

export async function expectNoUnresolvedMuseumMedia(
  page: Page,
  root = "main",
  imageSelector = "img"
) {
  await settleImages(page, `${root} ${imageSelector}`);
  // Image bytes may finish before hydration clears the rendered loading state.
  // Wait for the same empty-problems contract instead of taking one snapshot.
  const readProblems = () =>
    page.locator(root).evaluateAll(
      (roots, options) => {
        const unresolvedMediaPattern = new RegExp(options.patternSource, "iu");
        const isVisible = (element: Element) => {
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            rect.width > 0 &&
            rect.height > 0
          );
        };
        const failures: string[] = [];
        for (const root of roots) {
          for (const element of root.querySelectorAll(options.imageSelector)) {
            if (!isVisible(element)) continue;
            if (!(element instanceof HTMLImageElement)) continue;
            if (!element.complete || element.naturalWidth === 0) {
              failures.push(
                `unresolved image: ${element.alt || "Unnamed image"}`
              );
            }
          }
          for (const element of root.querySelectorAll(
            "[role=alert], p, span"
          )) {
            if (!isVisible(element)) continue;
            const text =
              element.textContent?.replace(/\s+/gu, " ").trim() ?? "";
            if (unresolvedMediaPattern.test(text)) failures.push(text);
          }
        }
        return [...new Set(failures)];
      },
      { imageSelector, patternSource: unresolvedMediaPatternSource }
    );
  await expect.poll(readProblems).toEqual([]);
}

/**
 * Nothing is cut off at the edge of the viewport and no image overflows its
 * frame. The Museum frame clips horizontal overflow, so a document scroll
 * width check alone would not see content lost at the right edge.
 */
export async function expectMuseumGeometryAcceptance(page: Page) {
  const issues = await settleImages(page, "main img", MUSEUM_NAVIGATION_NAME);
  await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
  expect(issues, issues.join("\n")).toEqual([]);
}

// Playwright can resolve a locator before its callback runs. Query the live
// collection inside the geometry sample so both checks see the same elements.
function sampleMuseumImages(
  input: Element[] | { selector: string; navigationName: string }
) {
  const elements = Array.isArray(input)
    ? input
    : [...document.querySelectorAll(input.selector)];
  const counts = new Map<string, number>();
  const inventory = elements.map((element) => {
    const image = element as HTMLImageElement;
    const key = `${image.alt} (${image.getAttribute("src") ?? ""})`;
    const occurrence = (counts.get(key) ?? 0) + 1;
    counts.set(key, occurrence);
    return {
      key,
      // Keep the full source only as an internal identity. Assertion text
      // uses alternative text; sanitized URLs are in Browser media state.
      label: image.alt || "Unnamed image",
      occurrence,
      loaded: image.complete && image.naturalWidth > 0,
      failed: image.complete && image.naturalWidth === 0,
    };
  });
  const allIssues: string[] = [];
  if (Array.isArray(input) || inventory.some((image) => !image.loaded)) {
    return { inventory, issues: allIssues };
  }

  const navigation = [...document.querySelectorAll("nav")].find(
    (element) => element.getAttribute("aria-label") === input.navigationName
  );
  const root = navigation?.closest(".tailwind-scope") ?? document.body;
  const viewportWidth = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > viewportWidth + 1) {
    allIssues.push("The document overflows the viewport horizontally");
  }
  const visible = (element: Element) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      rect.width > 1 &&
      rect.height > 1
    );
  };
  const insideScroller = (element: Element) => {
    for (
      let ancestor = element.parentElement;
      ancestor !== null && ancestor !== root;
      ancestor = ancestor.parentElement
    ) {
      const overflowX = getComputedStyle(ancestor).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") return true;
    }
    return false;
  };
  // A closed disclosure's content is not shown, but Chromium still lays
  // it out inside the summary's box; only the summary is on screen.
  const insideClosedDetails = (element: Element) => {
    const details = element.parentElement?.closest("details:not([open])");
    if (details === null || details === undefined) return false;
    const summary = details.querySelector(":scope > summary");
    return summary === null || !summary.contains(element);
  };

  for (const element of root.querySelectorAll("*")) {
    if (!visible(element) || insideScroller(element)) continue;
    if (insideClosedDetails(element)) continue;
    if (element.closest("dialog, [role=dialog]") !== null) continue;
    const rect = element.getBoundingClientRect();
    if (rect.left < -1 || rect.right > viewportWidth + 1) {
      allIssues.push(
        `cut off at the viewport edge: ${element.tagName.toLowerCase()} ${Math.round(rect.left)}..${Math.round(rect.right)}`
      );
    }
  }

  for (const image of root.querySelectorAll("img")) {
    if (!visible(image) || !(image instanceof HTMLImageElement)) continue;
    if (!image.complete || image.naturalWidth === 0) {
      allIssues.push(`unresolved image: ${image.alt || "Unnamed image"}`);
    }
    const frame = image.closest("figure, [class*='tw-overflow-hidden']");
    if (frame === null) continue;
    const imageRect = image.getBoundingClientRect();
    const frameRect = frame.getBoundingClientRect();
    if (
      imageRect.left < frameRect.left - 1 ||
      imageRect.right > frameRect.right + 1 ||
      imageRect.top < frameRect.top - 1 ||
      imageRect.bottom > frameRect.bottom + 1
    ) {
      allIssues.push(`image overflows its frame: ${image.alt}`);
    }
  }
  return { inventory, issues: [...new Set(allIssues)] };
}
