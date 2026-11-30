import type { Page } from "@playwright/test";

import {
  expect,
  expectKeyboardFocusVisibleWithinTabs,
  expectNoHorizontalOverflow,
  test,
} from "../testHelpers";
import {
  assertNoConsoleErrors,
  assertNoFailedResponses,
  attachPageDiagnostics,
} from "../support/pageAssertions";
import { installLocalMuseumCountryCheck } from "../support/localMuseumCountryCheck";
import { installLocalMuseumAppKitConfig } from "../support/localMuseumAppKitConfig";
import {
  expectMuseumColophon,
  expectMuseumHeading,
  expectMuseumNavigation,
  expectMuseumRecordAtFoot,
  MUSEUM_COLD_LOAD_TIMEOUT_MS,
  museumDocumentTitle,
  museumLinksOnPage,
  openMuseumAcceptanceRoute,
} from "../support/museumReleaseAcceptance";
import { MUSEUM_SENSOR_POLICY_ERROR_PATTERN } from "../support/museumConsoleDiagnostics";

// The institutional-practice study ("A field of practice", its adjacent
// practice study and twenty-seven museum profiles) is published as essays.
const ESSAYS_PATH = "/museum/network/essays";
const MOBILE_PROJECT = "web-mobile-chromium";
const MOBILE_VIEWPORT = { width: 390, height: 844 } as const;
const CASEY_WORK_HREFS = Array.from(
  { length: 7 },
  (_, index) =>
    `/museum/network/works/6529NM-W-${String(index + 1).padStart(4, "0")}`
);
const LOCAL_SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS = [
  /^Analytics SDK: TypeError: Failed to fetch(?:\n|$)/,
  MUSEUM_SENSOR_POLICY_ERROR_PATTERN,
];

interface EssayRoute {
  readonly path: string;
  readonly title: string;
}

const FIELD_OF_PRACTICE: EssayRoute = {
  path: `${ESSAYS_PATH}/a-field-of-practice`,
  title: "A field of practice",
};

const ADJACENT_PRACTICE: EssayRoute = {
  path: `${ESSAYS_PATH}/adjacent-chain-native-practice`,
  title:
    "Adjacent practice: platforms, archives, festivals, and chain-native systems",
};

const PROFILES = [
  ["met", "The Metropolitan Museum of Art"],
  ["getty", "Getty"],
  ["moma", "The Museum of Modern Art"],
  ["whitney", "Whitney Museum of American Art"],
  ["tate", "Tate"],
  ["centre-pompidou", "Centre Pompidou"],
  ["sfmoma", "San Francisco Museum of Modern Art"],
  ["guggenheim", "Solomon R. Guggenheim Museum"],
  ["zkm", "ZKM | Center for Art and Media"],
  ["ars-electronica", "Ars Electronica"],
  ["rhizome-new-museum", "Rhizome and the New Museum"],
  ["serpentine-arts-technologies", "Serpentine Arts Technologies"],
  ["v-and-a", "Victoria and Albert Museum"],
  ["lacma", "Los Angeles County Museum of Art"],
  ["hek-basel", "HEK Basel"],
  ["li-ma", "LI-MA"],
  ["v2", "V2"],
  ["transmediale", "transmediale"],
  ["acmi", "ACMI — Collecting and Preserving Screen Culture"],
  ["m-plus", "M+ — Collecting Digital and Moving-Image Culture"],
  [
    "nam-june-paik-art-center",
    "Nam June Paik Art Center — Collection, Archive, and Media-Art Scholarship",
  ],
  [
    "ntt-icc",
    "NTT InterCommunication Center [ICC] — Media-Art Collection and Archive",
  ],
  [
    "centro-multimedia",
    "Centro Multimedia, CENART — Research and Production Center",
  ],
  [
    "laboratorio-arte-alameda",
    "Laboratorio Arte Alameda — Research and Documentation Center",
  ],
  ["dia", "Dia Art Foundation"],
  ["walker-art-center", "Walker Art Center"],
  ["mca-chicago", "Museum of Contemporary Art Chicago"],
] as const;

const PROFILE_ROUTES: readonly EssayRoute[] = PROFILES.map(([slug, title]) => ({
  path: `${ESSAYS_PATH}/${slug}`,
  title,
}));

async function expectSafeLinks(page: Page) {
  const problems = await page.evaluate(() =>
    [...document.querySelectorAll("a[href]")].flatMap((anchor) => {
      const href = anchor.getAttribute("href") ?? "";
      const target = anchor.getAttribute("target") ?? "";
      const rel = new Set(
        (anchor.getAttribute("rel") ?? "").toLowerCase().split(/\s+/u)
      );
      const linkProblems: string[] = [];
      if (/^javascript:/iu.test(href)) {
        linkProblems.push(`javascript URL: ${href}`);
      }
      if (/^http:/iu.test(href)) {
        linkProblems.push(`insecure external URL: ${href}`);
      }
      if (/^https?:/iu.test(href)) {
        const url = new URL(href);
        if (url.username || url.password) {
          linkProblems.push(`credential-bearing URL: ${url.origin}`);
        }
      }
      if (
        target === "_blank" &&
        (!rel.has("noopener") || !rel.has("noreferrer"))
      ) {
        linkProblems.push(`unsafe target=_blank link: ${href}`);
      }
      return linkProblems;
    })
  );
  expect(problems, problems.join("\n")).toEqual([]);
}

async function withDiagnostics(page: Page, run: () => Promise<void>) {
  const diagnostics = attachPageDiagnostics(page);
  try {
    await run();
  } finally {
    assertNoConsoleErrors(diagnostics, {
      allowedConsoleErrorPatterns: LOCAL_SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS,
    });
    assertNoFailedResponses(diagnostics);
  }
}

/** An essay page: one H1, the catalogue title, safe links, Record at the foot. */
async function expectEssay(page: Page, essay: EssayRoute) {
  await expectMuseumNavigation(page, { label: "Essays", exact: false });
  await expectMuseumHeading(page, essay.title);
  await expect(page).toHaveTitle(museumDocumentTitle(essay.title));
  await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
  await expectSafeLinks(page);
  await expectMuseumRecordAtFoot(page);
  await expectMuseumColophon(page);
}

test.describe("Museum institutional-practice essays @surface @large @readonly", () => {
  test.setTimeout(180_000);

  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    await installLocalMuseumCountryCheck(page, baseURL);
    await installLocalMuseumAppKitConfig(page, baseURL);
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    if (testInfo.project.name === MOBILE_PROJECT) {
      await page.setViewportSize(MOBILE_VIEWPORT);
      expect(page.viewportSize()).toEqual(MOBILE_VIEWPORT);
    }
  });

  test("lists A field of practice, its adjacent study and all twenty-seven profiles among the essays", async ({
    page,
  }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, ESSAYS_PATH);
      await expectMuseumNavigation(page, { label: "Essays", exact: true });
      await expectMuseumHeading(page, "Essays");
      await expect(
        page.getByText(FIELD_OF_PRACTICE.title, { exact: true }).first()
      ).toBeVisible();
      const links = await museumLinksOnPage(page);
      expect(links).toContain(FIELD_OF_PRACTICE.path);
      expect(links).toContain(ADJACENT_PRACTICE.path);
      for (const profile of PROFILE_ROUTES) {
        expect(links, `The essays index must link ${profile.title}`).toContain(
          profile.path
        );
      }
    });
  });

  test("opens A field of practice from the essays index", async ({ page }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, ESSAYS_PATH);
      await expectMuseumNavigation(page, { label: "Essays", exact: true });
      await page.evaluate(() => document.fonts.ready);
      await page
        .getByRole("link", { name: FIELD_OF_PRACTICE.title, exact: true })
        .first()
        .click();
      await expect
        .poll(() => new URL(page.url()).pathname, {
          timeout: MUSEUM_COLD_LOAD_TIMEOUT_MS,
        })
        .toBe(FIELD_OF_PRACTICE.path);
      await expectEssay(page, FIELD_OF_PRACTICE);
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      });
      await expectKeyboardFocusVisibleWithinTabs(page, { maxTabs: 12 });
    });
  });

  test("publishes an institutional profile as an essay", async ({ page }) => {
    const moma = PROFILE_ROUTES.find((profile) =>
      profile.path.endsWith("/moma")
    );
    if (moma === undefined) throw new Error("Missing the MoMA profile route");
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, moma.path);
      await expectEssay(page, moma);
    });
  });

  test("keeps the Casey artist and gift linked to all seven works", async ({
    page,
  }) => {
    await withDiagnostics(page, async () => {
      for (const path of [
        "/museum/network/artists/casey-reas",
        "/museum/network/acquisitions/the-system-in-seven-states",
      ]) {
        await openMuseumAcceptanceRoute(page, path);
        const links = await museumLinksOnPage(page);
        for (const href of CASEY_WORK_HREFS) {
          expect(links, `${path} must link ${href}`).toContain(href);
        }
        await expectMuseumRecordAtFoot(page);
      }
    });
  });

  test("publishes the Keys and Gates acquisition with its works", async ({
    page,
  }) => {
    const acquisition = "/museum/network/acquisitions/keys-and-gates";
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, acquisition);
      await expectMuseumNavigation(page, {
        label: "Acquisitions",
        exact: false,
      });
      await expectMuseumHeading(page, "Keys and Gates");
      const links = await museumLinksOnPage(page);
      expect(links).toContain("/museum/network/works/6529NM-W-0008");
      await expectMuseumRecordAtFoot(page);
    });
  });
});
