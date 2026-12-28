import type { Locator, Page, Route, TestInfo } from "@playwright/test";
import { hideNextDevOverlay } from "../support/localSandbox";
import { PHONE_WAVES_LAYOUT_QUERY } from "../../constants/waves-layout";

import {
  expect,
  captureSafeScreenshot,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import { gotoDocumentWithTransientRetry } from "../support/routeReadiness";
import { expectUrlState } from "../support/urlState";
import {
  installComingUpFixture,
  installCompletedMintStatus,
  loadingTestArtwork,
} from "../home/homeDropFixtures";

const NAVIGATION_TIMEOUT_MS = 15000;
const usesMobileDiscovery = (page: Page) =>
  page.evaluate(() => window.matchMedia("(max-width: 639px)").matches);
const GLOBAL_SEARCH_QUERY = "wave score";
const GLOBAL_SEARCH_RESULT = /Wave Score.*Network/i;
const UNMATCHABLE_WAVE_QUERY = "zzzzzz-wave-e2e-no-match-6529";
const LOCAL_ACTIVE_WAVE_ID = "00000000-0000-4000-8000-000000000529";

const publicScope = { group: null };
const localFixtureProfile = {
  id: "00000000-0000-4000-8000-000000000001",
  handle: "playwright",
  pfp: null,
  banner1_color: null,
  banner2_color: null,
  cic: 0,
  rep: 0,
  tdh: 0,
  tdh_rate: 0,
  xtdh: 0,
  xtdh_rate: 0,
  level: 0,
  classification: "BOT",
  sub_classification: null,
  primary_address: "0x0000000000000000000000000000000000000000",
  subscribed_actions: [],
  archived: false,
  active_main_stage_submission_ids: [],
  winner_main_stage_drop_ids: [],
  artist_of_prevote_cards: [],
  profile_wave_id: null,
  is_wave_creator: false,
};
const localFixtureWaveMin = {
  id: LOCAL_ACTIVE_WAVE_ID,
  name: "Local Search Fixture Wave",
  picture: null,
  description_drop_id: "local-search-fixture-description-drop",
  last_drop_time: 1713744000000,
  authenticated_user_eligible_to_vote: false,
  authenticated_user_eligible_to_participate: false,
  authenticated_user_eligible_to_chat: false,
  authenticated_user_admin: false,
  visibility_group_id: null,
  participation_group_id: null,
  chat_group_id: null,
  voting_group_id: null,
  admin_group_id: null,
  voting_period_start: null,
  voting_period_end: null,
  voting_credit_type: "REP",
  admin_drop_deletion_enabled: false,
  forbid_negative_votes: false,
  pinned: false,
  identity_wave: false,
  submission_type: null,
  voting_credit_nfts: null,
  links_disabled: false,
  wave_author_handle: "playwright",
  voting_credit_scope: "WAVE",
};
const localFixtureWaveOverview = {
  id: LOCAL_ACTIVE_WAVE_ID,
  name: localFixtureWaveMin.name,
  pfp: null,
  last_drop_time: localFixtureWaveMin.last_drop_time,
  is_private: false,
  links_disabled: false,
  forbid_negative_votes: false,
  context_profile_context: {
    can_chat: false,
    pinned: false,
  },
};
const localFixtureWave = {
  id: LOCAL_ACTIVE_WAVE_ID,
  serial_no: 6529,
  author: localFixtureProfile,
  name: "Local Search Fixture Wave",
  picture: null,
  created_at: 1713744000000,
  last_drop_time: 1713744000000,
  description_drop: {
    id: localFixtureWaveMin.description_drop_id,
    serial_no: 1,
    drop_type: "CHAT",
    rank: null,
    wave: localFixtureWaveMin,
    author: localFixtureProfile,
    created_at: 1713744000000,
    updated_at: null,
    title: null,
    parts: [],
    parts_count: 1,
    referenced_nfts: [],
    mentioned_users: [],
    mentioned_groups: [],
    mentioned_waves: [],
    metadata: [],
    rating: 0,
    realtime_rating: 0,
    rating_prediction: 0,
    top_raters: [],
    raters_count: 0,
    context_profile_context: null,
    subscribed_actions: [],
    is_signed: false,
    reactions: [],
    boosts: 0,
    is_additional_action_promised: false,
    hide_link_preview: false,
  },
  voting: {
    scope: publicScope,
    credit_type: "REP",
    credit_scope: "WAVE",
    credit_category: null,
    credit_nfts: null,
    creditor: null,
    signature_required: false,
    authenticated_user_eligible: false,
    forbid_negative_votes: false,
  },
  visibility: { scope: publicScope },
  participation: {
    scope: publicScope,
    no_of_applications_allowed_per_participant: null,
    required_metadata: [],
    required_media: [],
    signature_required: false,
    authenticated_user_eligible: false,
    terms: null,
    submission_strategy: null,
  },
  chat: {
    scope: publicScope,
    enabled: true,
    links_disabled: false,
    authenticated_user_eligible: false,
  },
  wave: {
    type: "CHAT",
    winning_threshold: null,
    winning_threshold_min_duration_ms: null,
    max_winners: null,
    max_votes_per_identity_to_drop: null,
    time_lock_ms: null,
    admin_group: publicScope,
    authenticated_user_eligible_for_admin: false,
    decisions_strategy: null,
    next_decision_time: null,
    admin_drop_deletion_enabled: false,
    total_no_of_decisions: null,
    no_of_decisions_done: null,
    no_of_decisions_left: null,
  },
  contributors_overview: [],
  subscribed_actions: [],
  metrics: {},
  pauses: [],
  pinned: false,
  identity_wave: false,
};

async function gotoReady(page: Page, path: string) {
  await gotoDocumentWithTransientRetry(page, path);
  await waitForRouteReady(page);
  await expectNoHorizontalOverflow(page);
}

async function gotoHomeWithStableArtwork(page: Page) {
  // Search contracts should not depend on the current mint's interactive media.
  await installComingUpFixture(page);
  await installCompletedMintStatus(page);
  await gotoReady(page, "/");
  await expect(
    page
      .getByRole("main")
      .first()
      .getByRole("img", { name: loadingTestArtwork.name, exact: true })
  ).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
}

async function firstVisible(locator: Locator) {
  // Server-rendered content can precede the interactive navigation shell.
  const candidate = locator.filter({ visible: true }).first();
  await expect(candidate).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
  return candidate;
}

async function openHeaderSearch(page: Page) {
  const searchButton = await firstVisible(
    page.getByRole("button", { name: /^Search(?: 6529)?$/ })
  );
  await expect(searchButton).toBeEnabled({ timeout: NAVIGATION_TIMEOUT_MS });
  await searchButton.click();
  const searchInput = page.locator("#header-search-input");
  // The search modal loads on demand, so the first open waits for its chunk.
  await expect(searchInput).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
  await expect(searchInput).toBeFocused({ timeout: NAVIGATION_TIMEOUT_MS });
  return { searchButton, searchInput };
}

// DOM role queries alone can pass when Chromium exposes a plain link.
async function expectSelectedSearchOptionInChromium(page: Page) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Accessibility.enable");
    const { root } = await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector:
        '#header-search-results-listbox [role="option"][aria-selected="true"]',
    });
    expect(nodeId).toBeGreaterThan(0);
    const { nodes } = await session.send("Accessibility.getPartialAXTree", {
      nodeId,
      fetchRelatives: false,
    });
    const [option] = nodes;
    expect(option).toMatchObject({
      ignored: false,
      role: { value: "option" },
      name: { value: expect.stringMatching(/\S/) },
    });
    const selected = option?.properties?.find(
      ({ name }) => name === "selected"
    );
    expect(selected?.value.value).toBe(true);
  } finally {
    await session.detach();
  }
}

function isLocalBaseURL(baseURL: string | undefined) {
  if (!baseURL) {
    return false;
  }

  try {
    const hostname = new URL(baseURL).hostname;
    return (
      hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
    );
  } catch {
    return false;
  }
}

async function installLocalActiveWaveSearchFixture(page: Page) {
  await page.route(`**/api/waves/${LOCAL_ACTIVE_WAVE_ID}**`, async (route) => {
    await fulfillLocalReadOnlyFixture(route, {
      contentType: "application/json",
      json: localFixtureWave,
      status: 200,
    });
  });

  await page.route(
    `**/api/v2/waves/${LOCAL_ACTIVE_WAVE_ID}/search**`,
    async (route) => {
      await fulfillLocalReadOnlyFixture(route, {
        contentType: "application/json",
        json: {
          data: [],
          next: false,
          page: 1,
        },
        status: 200,
      });
    }
  );

  await page.route(
    `**/api/v2/waves/${LOCAL_ACTIVE_WAVE_ID}/drops**`,
    async (route) => {
      await fulfillLocalReadOnlyFixture(route, {
        contentType: "application/json",
        json: {
          drops: [],
          wave: localFixtureWaveOverview,
        },
        status: 200,
      });
    }
  );
}

const OTHER_SEARCH_WAVE_ID = "00000000-0000-4000-8000-000000000530";
const OTHER_SEARCH_WAVE_NAME = "Another Search Wave";

async function installAdvancedSearchFixture(page: Page) {
  await page.route("**/api/profile-cms/assets?**", (route) => {
    const assetUrl = new URL(route.request().url()).searchParams.get("url");
    if (assetUrl?.endsWith("/6529-emoji/emoji-list.json")) {
      return fulfillLocalReadOnlyFixture(route, { json: ["el_fafo_angy"] });
    }
    if (assetUrl?.endsWith("/6529-emoji/el_fafo_angy.webp")) {
      return fulfillLocalReadOnlyFixture(route, {
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="9" fill="#ffcc00"/></svg>',
      });
    }
    return route.fallback();
  });
  const overview = {
    ...localFixtureWaveOverview,
    id: OTHER_SEARCH_WAVE_ID,
    name: OTHER_SEARCH_WAVE_NAME,
    is_dm_wave: false,
  };
  await page.route(
    `**/api/v2/waves/${LOCAL_ACTIVE_WAVE_ID}/search-authors**`,
    (route) =>
      fulfillLocalReadOnlyFixture(route, {
        json: [
          { id: "search-author", handle: "alice", pfp: null },
          ...Array.from({ length: 9 }, (_, index) => ({
            id: `search-author-${index + 1}`,
            handle: `ali${index + 1}`,
            pfp: null,
          })),
        ],
      })
  );
  await page.route("**/api/waves?**", (route) => {
    const url = new URL(route.request().url());
    if (!url.searchParams.has("name")) return route.fallback();
    return fulfillLocalReadOnlyFixture(route, {
      json: [
        {
          ...localFixtureWave,
          id: OTHER_SEARCH_WAVE_ID,
          name: OTHER_SEARCH_WAVE_NAME,
        },
      ],
    });
  });
  await page.route(`**/api/waves/${OTHER_SEARCH_WAVE_ID}**`, (route) =>
    fulfillLocalReadOnlyFixture(route, {
      json: {
        ...localFixtureWave,
        id: OTHER_SEARCH_WAVE_ID,
        name: OTHER_SEARCH_WAVE_NAME,
      },
    })
  );
  await page.route(`**/api/v2/waves/${OTHER_SEARCH_WAVE_ID}/drops**`, (route) =>
    fulfillLocalReadOnlyFixture(route, { json: { wave: overview, drops: [] } })
  );
  await page.route(
    `**/api/v2/waves/${OTHER_SEARCH_WAVE_ID}/search**`,
    (route) =>
      fulfillLocalReadOnlyFixture(route, {
        json: { data: [], next: false, page: 1 },
      })
  );
  await page.route("**/api/v2/drops/search**", (route) => {
    const pageNumber = Number(
      new URL(route.request().url()).searchParams.get("page")
    );
    return fulfillLocalReadOnlyFixture(route, {
      json: {
        data: [
          {
            id: `advanced-search-drop-${pageNumber}`,
            serial_no: 42 + pageNumber,
            wave: overview,
            author: { ...localFixtureProfile, handle: "alice", badges: {} },
            created_at: 1713744000000,
            content:
              "hello **from :el_fafo_angy:** another wave :smile: :unknown_search_emoji: `:el_fafo_angy:`\n\n- List :el_fafo_angy:\n\n#### Heading :el_fafo_angy:",
            parts_count: 1,
            media: [],
            attachments: [],
            metadata: [],
            mentioned_users: [],
            mentioned_waves: [],
            reactions: [],
            referenced_nfts: [],
            context_profile_context: {},
            type: "CHAT",
            drop_type: "CHAT",
            main_type: "CHAT",
          },
        ],
        page: pageNumber,
        cursor: `fixture-cursor-${pageNumber}`,
        next: pageNumber === 1,
      },
    });
  });
}

async function expectSearchResultEmojis(result: Locator) {
  const emojis = result.getByRole("img", {
    name: "Emoji :el_fafo_angy:",
    exact: true,
  });
  await expect(emojis).toHaveCount(3);
  for (const emoji of await emojis.all()) {
    await expect(emoji).toBeVisible();
    await expect(emoji).toHaveJSProperty("complete", true);
    await expect(emoji).toHaveJSProperty("naturalWidth", 20);
    await expect(emoji).toHaveCSS("width", "20px");
    await expect(emoji).toHaveCSS("height", "20px");
  }
  await expect(
    result
      .getByRole("strong")
      .getByRole("img", { name: "Emoji :el_fafo_angy:" })
  ).toHaveCount(2);
  await expect(
    result
      .getByRole("listitem")
      .getByRole("img", { name: "Emoji :el_fafo_angy:" })
  ).toBeVisible();
  await expect(result.getByText("hello", { exact: true })).toHaveJSProperty(
    "tagName",
    "MARK"
  );
  await expect(result).toContainText("😄");
  await expect(result).toContainText(":unknown_search_emoji:");
  await expect(result.getByRole("code")).toHaveText(":el_fafo_angy:");
  await expect(result.getByRole("code").getByRole("img")).toHaveCount(0);
}

async function exerciseAdvancedSearch(
  page: Page,
  searchInput: Locator,
  testInfo: TestInfo
) {
  await installAdvancedSearchFixture(page);
  const waveChip = page.getByRole("button", {
    name: `Remove wave filter ${localFixtureWave.name}`,
  });
  await expect(waveChip).toBeVisible();
  await searchInput.fill("from: ali");
  await expect(page.getByRole("option", { name: "@ alice" })).toBeVisible();
  await searchInput.press("ArrowUp");
  const lastAuthor = page.getByRole("option", { name: "@ ali9", exact: true });
  await expect(lastAuthor).toHaveAttribute("aria-selected", "true");
  await expect(lastAuthor).toBeInViewport({ ratio: 0.9 });
  await expect(searchInput).toBeFocused();
  await searchInput.press("ArrowDown");
  await expect(
    page.getByRole("option", { name: "@ alice", exact: true })
  ).toBeInViewport({ ratio: 0.9 });
  const authorOnly = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname.endsWith(`/${LOCAL_ACTIVE_WAVE_ID}/search`) &&
      url.searchParams.get("author_id") === "search-author" &&
      !url.searchParams.has("term")
    );
  });
  await searchInput.press("Enter");
  await authorOnly;
  await expect(
    page.getByRole("button", { name: "Remove author filter alice" })
  ).toBeVisible();
  await searchInput.fill("hello");
  const globalSearch = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname.endsWith("/v2/drops/search") &&
      url.searchParams.get("author_id") === "search-author" &&
      url.searchParams.get("term") === "hello"
    );
  });
  await waveChip.click();
  await globalSearch;
  await expect(
    page.getByRole("button", {
      name: `Open message 43 by alice in ${OTHER_SEARCH_WAVE_NAME}`,
    })
  ).toContainText(OTHER_SEARCH_WAVE_NAME);
  await expectSearchResultEmojis(
    page.getByRole("button", {
      name: `Open message 43 by alice in ${OTHER_SEARCH_WAVE_NAME}`,
    })
  );
  const continuation = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return (
      url.pathname.endsWith("/v2/drops/search") &&
      url.searchParams.get("cursor") === "fixture-cursor-1"
    );
  });
  await page.getByRole("button", { name: "Load more", exact: true }).click();
  await continuation;
  await expect(
    page.getByRole("button", {
      name: `Open message 44 by alice in ${OTHER_SEARCH_WAVE_NAME}`,
    })
  ).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await captureSafeScreenshot(
    page,
    testInfo,
    "advanced-message-search-cross-wave"
  );
  await searchInput.fill("hello in: Another");
  await page
    .getByRole("option", { name: `# ${OTHER_SEARCH_WAVE_NAME}` })
    .click();
  await expect(
    page.getByRole("button", {
      name: `Remove wave filter ${OTHER_SEARCH_WAVE_NAME}`,
    })
  ).toBeVisible();
  await expect(searchInput).toHaveValue("hello ");
  await expect(
    page.getByRole("status").getByText("No messages found", { exact: true })
  ).toBeVisible();
  await captureSafeScreenshot(
    page,
    testInfo,
    "advanced-message-search-both-chips"
  );
  await page
    .getByRole("button", {
      name: `Remove wave filter ${OTHER_SEARCH_WAVE_NAME}`,
    })
    .click();
  // Chat consumes the serial target and removes it from the URL after opening.
  await Promise.all([
    page.waitForURL(new RegExp(`/waves/${OTHER_SEARCH_WAVE_ID}\\?serialNo=43`)),
    page
      .getByRole("button", {
        name: `Open message 43 by alice in ${OTHER_SEARCH_WAVE_NAME}`,
      })
      .click(),
  ]);
}

async function installSidebarScoreFixture(
  page: Page,
  votesReady?: Promise<void>
) {
  await page.route("**/api/v2/waves/active-votes**", async (route) => {
    await votesReady;
    await fulfillLocalReadOnlyFixture(route, {
      contentType: "application/json",
      status: 200,
      json: {
        page: 1,
        next: false,
        count: 3,
        data: [0, 1, 2].map((index) => ({
          wave: {
            ...localFixtureWaveOverview,
            id: `00000000-0000-4000-8000-00000000053${index}`,
            name: `Search score fixture ${index + 1}`,
            wave_score: {
              visibility_score: 83,
              quality_score: 78,
              hotness_score: 92,
              rep_sort_score: 41,
            },
          },
          voting_ends_at: null,
          next_decision_at: null,
        })),
      },
    });
  });
}

async function fulfillLocalReadOnlyFixture(
  route: Route,
  response: Parameters<Route["fulfill"]>[0]
) {
  const method = route.request().method().toUpperCase();

  if (method !== "GET" && method !== "HEAD") {
    const pathname = new URL(route.request().url()).pathname;
    throw new Error(
      `Local read-only wave fixture refused ${method} ${pathname}.`
    );
  }

  await route.fulfill(response);
}

async function openLocalWaveSearchModal(page: Page) {
  await installLocalActiveWaveSearchFixture(page);
  await gotoReady(page, `/waves?wave=${LOCAL_ACTIVE_WAVE_ID}`);

  const searchAction = await getWaveSearchAction(page, NAVIGATION_TIMEOUT_MS);
  if (!searchAction)
    throw new Error("Expected search in the local fixture wave.");
  await searchAction.click();
  const searchInput = page.locator("#wave-drops-search-input");
  // The search modal loads on demand, so the first open waits for its chunk.
  await expect(searchInput).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
  await expect(searchInput).toBeFocused({ timeout: NAVIGATION_TIMEOUT_MS });

  return {
    expectedQueryWaveId: LOCAL_ACTIVE_WAVE_ID,
    expectedPath: `/waves/${LOCAL_ACTIVE_WAVE_ID}`,
    searchInput,
  };
}

async function getRecentPublicWavePaths(page: Page) {
  await gotoReady(page, "/waves");

  const waveList = page.getByRole("region", {
    name: /All recent waves list|Regular waves list/,
  });
  await expect(waveList).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });

  const hrefs = await waveList
    .locator('a[href^="/waves/"]')
    .evaluateAll((links) =>
      links
        .map((link) => link.getAttribute("href"))
        .filter((href): href is string => Boolean(href))
    );

  const paths = Array.from(
    new Set(
      hrefs
        .map((href) => new URL(href, page.url()).pathname)
        .filter((pathname) => /^\/waves\/[0-9a-f-]{36}$/i.test(pathname))
    )
  );

  expect(
    paths.length,
    "Expected at least one public wave detail link"
  ).toBeGreaterThan(0);
  return paths;
}

async function getWaveActionsTrigger(page: Page) {
  const phone = await page.evaluate(
    (query) => globalThis.matchMedia(query).matches,
    PHONE_WAVES_LAYOUT_QUERY
  );
  const trigger = page.getByRole("button", {
    exact: true,
    name: phone ? "More wave actions" : "Search messages in this wave",
  });
  return { phone, trigger };
}

async function getWaveSearchAction(page: Page, timeout = 5000) {
  const { phone, trigger } = await getWaveActionsTrigger(page);
  const hasTrigger = await trigger
    .waitFor({ state: "visible", timeout })
    .then(() => true)
    .catch(() => false);
  if (!hasTrigger) return null;
  if (!phone) return trigger;

  await trigger.click();
  const sheet = page.getByRole("dialog", {
    name: "More wave actions",
    exact: true,
  });
  await expect(
    sheet.getByRole("heading", { name: "More wave actions", exact: true })
  ).toBeVisible();
  return sheet.getByRole("button", { name: "Search messages", exact: true });
}

async function openSearchOnFirstWaveWithSearch(page: Page) {
  const candidateWavePaths = await getRecentPublicWavePaths(page);

  for (const wavePath of candidateWavePaths.slice(0, 6)) {
    await gotoReady(page, wavePath);

    const searchMessagesButton = await getWaveSearchAction(page);
    if (searchMessagesButton) {
      await searchMessagesButton.click();
      const searchInput = page.locator("#wave-drops-search-input");
      await expect(searchInput).toBeVisible({
        timeout: NAVIGATION_TIMEOUT_MS,
      });
      await expect(searchInput).toBeFocused({
        timeout: NAVIGATION_TIMEOUT_MS,
      });
      return { searchInput, wavePath };
    }
  }

  throw new Error(
    "Expected at least one public wave detail route with wave search."
  );
}

test.describe("Search and wave-detail read-only coverage @surface @medium @large @readonly", () => {
  test("discovery keeps Wave order, descriptions, full counts and destinations", async ({
    page,
  }, testInfo) => {
    await installLocalActiveWaveSearchFixture(page);
    const first = {
      ...localFixtureWaveOverview,
      id: OTHER_SEARCH_WAVE_ID,
      name: "First Wave",
      creator: localFixtureProfile,
      is_dm_wave: false,
      total_drops_count: 104390,
      wave_rep: { total_rep: 2110529 },
      description_drop: {
        contents: "Original **Wave** description",
        media: [],
      },
      wave_score: {
        visibility_score: 97,
        hotness_score: 89,
        rep_sort_score: 77,
      },
    };
    const rowDescription =
      "Another description long enough to wrap across several lines on a phone while keeping the full Wave text available.";
    const second = {
      ...first,
      name: localFixtureWave.name,
      id: localFixtureWave.id,
      description_drop: { contents: rowDescription, media: [] },
    };
    let discoverRequests = 0;
    await page.route("**/api/v2/waves?*", async (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (
        params.get("page_size") === "20" &&
        params.get("score_sort") === "BALANCED"
      ) {
        discoverRequests += 1;
      }
      await fulfillLocalReadOnlyFixture(route, {
        status: 200,
        json: { page: 1, next: false, count: 2, data: [first, second] },
      });
    });
    await gotoReady(page, "/discover");
    const waves = page
      .getByRole("tabpanel")
      .getByRole("link")
      .filter({ hasText: /First Wave|Local Search Fixture Wave/ });
    await expect(waves).toHaveCount(2);
    await expect(waves.first()).toHaveAttribute("href", "/waves/" + first.id);
    await expect(waves.last()).toHaveAttribute("href", "/waves/" + second.id);
    await expect(waves.first()).toContainText("Original Wave description");
    const preview = waves.last().getByText(rowDescription, { exact: true });
    await expect(preview).toBeVisible();
    await expect(waves.first()).toContainText("104,390 drops");
    const open = waves.first().getByText("Open wave", { exact: true });
    const scores = page.getByRole("button", { name: "Scores", exact: true });
    const phone = await usesMobileDiscovery(page);
    await expect
      .poll(() =>
        preview.evaluate((text) => {
          const block = text.parentElement;
          if (!block) throw new Error("Missing Wave description");
          return (
            block.getBoundingClientRect().height /
            Number.parseFloat(getComputedStyle(block).lineHeight)
          );
        })
      )
      .toBeCloseTo(phone ? 1 : 2);
    if (phone) {
      await expect(open).toBeVisible();
      await expect(waves.first()).toHaveAccessibleName(
        /^Open wave.*First Wave/
      );
      await expect(scores).toHaveAttribute("aria-pressed", "false");
      await scores.click();
      await expect(scores).toHaveAttribute("aria-pressed", "true");
    } else {
      await expect(open).not.toBeAttached();
      await expect(scores).not.toBeAttached();
      await expect(waves.first()).toContainText("+2,110,529");
      const firstCard = waves.first();
      const heading = page
        .getByRole("tabpanel")
        .getByRole("heading", { level: 1 });
      const sort = page.getByRole("button", {
        name: "Wave discovery sort: Balanced",
      });
      await page.setViewportSize({ width: 768, height: 900 });
      await expect(sort).toBeVisible();
      const titleBox = await heading.boundingBox();
      const sortBox = await sort.boundingBox();
      if (!titleBox || !sortBox) throw new Error("Missing discovery header");
      expect(sortBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height);
      expect(sortBox.x).toBeCloseTo(titleBox.x, 0);
      const threshold = page.getByRole("radio", { name: "All", exact: true });
      for (const [width, height, columns] of [
        [1024, 768, 2],
        [1440, 900, 3],
      ] as const) {
        await page.setViewportSize({ width, height });
        await expect(threshold).toHaveCSS("border-radius", "8px");
        const inlineTitle = await heading.boundingBox();
        const inlineFilter = await threshold.boundingBox();
        if (!inlineTitle || !inlineFilter)
          throw new Error("Missing discovery header");
        expect(inlineFilter.y).toBeCloseTo(inlineTitle.y, 0);
        expect(inlineFilter.x).toBeGreaterThan(
          inlineTitle.x + inlineTitle.width
        );
        await expect
          .poll(() =>
            firstCard.evaluate((card) => {
              const section = card.closest("section");
              if (!section) throw new Error("Missing Wave section");
              return Math.round(
                section.clientWidth / card.getBoundingClientRect().width
              );
            })
          )
          .toBe(columns);
        await expectNoHorizontalOverflow(page);
      }
    }
    for (const card of [waves.first(), waves.last()]) {
      await expect(card.getByText("97", { exact: true })).toBeVisible();
    }
    await expectNoHorizontalOverflow(page);

    expect(discoverRequests).toBe(1);
    const discussion = waves.last();
    if (testInfo.project.use.hasTouch) await discussion.tap();
    else await discussion.click();
    const { trigger } = await getWaveActionsTrigger(page);
    await expect(trigger).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    await expect(page).toHaveURL(`/waves/${second.id}`);
  });

  test("discovery active votes show scores immediately and keep direct wave links", async ({
    page,
  }, testInfo) => {
    await hideNextDevOverlay(page.context());
    await installLocalActiveWaveSearchFixture(page);
    let requests = 0;
    const wave = {
      ...localFixtureWaveOverview,
      name: localFixtureWave.name,
      id: localFixtureWave.id,
      creator: localFixtureProfile,
      is_dm_wave: false,
      wave_rep: { total_rep: 2110529 },
      wave_score: {
        visibility_score: 97,
        hotness_score: 89,
        rep_sort_score: 77,
      },
      description_drop: {
        contents:
          "Original **Wave** description that continues well beyond one line on the smallest screen.",
        media: [],
      },
    };
    await page.route("**/api/v2/waves/active-votes**", async (route) => {
      requests++;
      await fulfillLocalReadOnlyFixture(route, {
        status: 200,
        json: {
          page: 1,
          next: false,
          count: 2,
          data: [
            {
              wave,
              active_submission_count: 0,
              voting_ends_at: null,
              next_decision_at: null,
            },
            {
              wave: { ...wave, id: OTHER_SEARCH_WAVE_ID, name: "Timed vote" },
              voting_ends_at: null,
              next_decision_at: Date.UTC(2032, 0, 3),
            },
          ],
        },
      });
    });
    await gotoReady(page, "/discover?view=active-votes");
    const panel = page.getByRole("tabpanel", { name: "Active Votes" });
    const links = panel.getByRole("link");
    await expect(links).toHaveCount(2, { timeout: NAVIGATION_TIMEOUT_MS });
    const first = links.first();
    await expect(first).toHaveAttribute("href", `/waves/${wave.id}`);
    await expect(first).toContainText("Original Wave description");
    await expect(first).toContainText("0 active submissions");
    await expect(links.last()).toContainText("Next result");
    const scores = panel.getByRole("button", { name: "Scores", exact: true });
    await expect(scores).not.toBeAttached();
    await expect(first.getByText("97", { exact: true })).toBeVisible();
    await expect(first.getByText("89", { exact: true })).toBeVisible();
    const countHeading = panel.getByRole("heading", {
      level: 1,
      name: "2 waves open for voting",
      exact: true,
    });
    const phone = await usesMobileDiscovery(page);
    const activate = (item: Locator) =>
      testInfo.project.use.hasTouch ? item.tap() : item.click();
    if (phone) {
      await page.setViewportSize({ width: 320, height: 680 });
      await expect(first).toHaveAccessibleDescription(/0 active submissions/);
      for (const card of [first, links.last()]) {
        await expect(
          card.getByText("+2,110,529", { exact: true })
        ).toBeVisible();
      }
    }
    await expect(countHeading).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expect(countHeading.getByRole("button")).not.toBeAttached();
    await expect(
      panel.getByRole("heading", { level: 1 }).locator("svg")
    ).not.toBeAttached();
    if (phone) {
      await page.setViewportSize({ width: 640, height: 800 });
      await expect(countHeading).toHaveCSS("font-size", "24px");
      await page.setViewportSize({ width: 639, height: 800 });
      await expect(countHeading).toHaveCSS("font-size", "18px");
    }
    await expect(scores).not.toBeAttached();
    await expect(links.last().getByText("97", { exact: true })).toBeVisible();
    await expect(links).toHaveCount(2);
    expect(requests).toBe(1);
    await activate(first);
    await expect(page).toHaveURL(`/waves/${wave.id}`, {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
  });

  test("discovery filters preserve URL state and the compact sort sheet restores focus", async ({
    page,
  }, testInfo) => {
    const activate = (control: Locator) =>
      testInfo.project.use.hasTouch ? control.tap() : control.click();
    await page.route("**/api/v2/waves?*", async (route) => {
      await fulfillLocalReadOnlyFixture(route, {
        status: 200,
        json: { page: 1, next: false, count: 0, data: [] },
      });
    });
    await gotoReady(page, "/discover?filter=SCORE_50");
    await expect(
      page.getByText("No waves match these filters.", { exact: true }).last()
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    const threshold = page.getByRole("radiogroup", {
      name: "Wave score threshold",
    });
    const formula = page.getByRole("link", {
      name: "Score formula",
      exact: true,
    });
    await expect(formula).toBeVisible();
    const formulaUrl = new URL(
      (await formula.getAttribute("href"))!,
      page.url()
    );
    expect(formulaUrl.pathname).toBe("/network/wave-score");
    expect(formulaUrl.searchParams.get("returnTo")).toBe(
      "/discover?filter=SCORE_50"
    );
    const phone = await usesMobileDiscovery(page);
    const recommendations = page.getByRole("tab", {
      name: "Worth Checking Out",
      exact: true,
    });
    const votes = page.getByRole("tab", { name: "Active Votes", exact: true });
    const tabPositions = async () =>
      Promise.all([recommendations.boundingBox(), votes.boundingBox()]);
    await expect(recommendations).toHaveText("Worth Checking Out");
    const compactSort = page.getByRole("button", {
      name: /^Wave discovery sort: /,
    });
    const openThreshold = async (label: string) => {
      if (phone) {
        await activate(compactSort);
        await expect(
          page.getByRole("heading", { name: "Wave discovery sort" })
        ).toBeFocused();
      }
      const selected = threshold.getByRole("radio", { name: label });
      await expect(selected).toBeChecked();
      // Wait for initial focus and the slide animation before sending keys.
      if (phone) await selected.click({ trial: true });
      return selected;
    };
    const checkThreshold = async (label: string) => {
      await openThreshold(label);
      if (phone) {
        await page.keyboard.press("Escape");
        await expect(threshold).not.toBeVisible();
        await expect(compactSort).toBeFocused();
      }
    };
    await checkThreshold("Score 50+");
    if (testInfo.project.use.isMobile) {
      await expect(compactSort).toBeVisible();
    }
    if (await compactSort.isVisible()) {
      await activate(compactSort);
      const sheet = page.getByRole("dialog", { name: "Wave discovery sort" });
      await expect(
        sheet.getByRole("heading", { name: "Wave discovery sort" })
      ).toBeVisible();
      for (const name of [
        "Balanced",
        "Quality",
        "Hot",
        "REP",
        "Newest",
        "Latest Posts",
      ]) {
        const option = sheet.getByRole("button", { name, exact: true });
        await expect(option).toBeVisible();
        await expect(option).toBeInViewport();
        // Wait for the shared sheet animation to settle without selecting.
        await option.click({ trial: true });
        expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(48);
      }
      await expect(
        sheet.getByRole("heading", { name: "Wave discovery sort" })
      ).toBeFocused();
      // The shared dialog must be outside the transformed page main.
      expect(
        await sheet.evaluate((element) => element.closest("main"))
      ).toBeNull();
      await page.keyboard.press("Escape");
      await expect(sheet).not.toBeAttached();
      await expect(compactSort).toBeFocused();
      await activate(compactSort);
      await expect(
        sheet.getByRole("heading", { name: "Wave discovery sort" })
      ).toBeFocused();
      if (testInfo.project.use.hasTouch) await page.touchscreen.tap(10, 10);
      else await page.mouse.click(10, 10);
      await expect(sheet).not.toBeAttached();
      await expect(compactSort).toBeFocused();
      await activate(compactSort);
      await activate(
        sheet.getByRole("button", { name: "Quality", exact: true })
      );
      await expect(sheet).not.toBeAttached();
      await expect(compactSort).toBeFocused();
      await expect(compactSort).toHaveAccessibleName(
        "Wave discovery sort: Quality"
      );
      if (phone)
        await expect(compactSort).toHaveAccessibleDescription("Score 50+");
    } else {
      const sorts = page.getByRole("tablist", {
        name: "Wave discovery sort",
        exact: true,
      });
      await expect(sorts.getByRole("tab")).toHaveCount(6);
      await sorts
        .getByRole("tab", { name: "Balanced", exact: true })
        .press("ArrowRight");
      await expect(
        sorts.getByRole("tab", { name: "Quality", exact: true })
      ).toBeFocused();
    }
    await expect(page).toHaveURL(/filter=SCORE_50&sort=QUALITY/);
    const scoreThreshold = await openThreshold("Score 50+");
    await scoreThreshold.press("End");
    await expect(
      threshold.getByRole("radio", { name: "REP 60+" })
    ).toBeChecked();
    await expect(page).toHaveURL(/filter=REP_60&sort=QUALITY/);
    await expect(
      threshold.getByRole("radio", { name: "REP 60+" })
    ).toBeFocused();
    await expect(
      threshold.getByRole("radio", { name: "REP 60+" })
    ).toBeInViewport({ ratio: 1 });
    if (phone) {
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("dialog", { name: "Wave discovery sort" })
      ).not.toBeAttached();
      await expect(compactSort).toBeFocused();
      await expect(compactSort).toContainText("REP 60+");
    }
    const before = await tabPositions();
    expect(before[0]).not.toBeNull();
    expect(before[1]).not.toBeNull();
    await activate(votes);
    await expect(page).toHaveURL(
      /filter=REP_60&sort=QUALITY&view=active-votes/
    );
    await expect(votes).toHaveAttribute("aria-selected", "true");
    await expect(recommendations).toHaveText("Worth Checking Out");
    expect(await tabPositions()).toEqual(before);
    await activate(recommendations);
    await expect(recommendations).toHaveAttribute("aria-selected", "true");
    expect(await tabPositions()).toEqual(before);
    await checkThreshold("REP 60+");
    await expectNoHorizontalOverflow(page);

    const discoverUrl = page.url();
    await activate(formula);
    await expect(
      page.getByRole("heading", {
        name: "Wave score transparency",
        exact: true,
      })
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    if (testInfo.project.name === "capacitor-ios-sim") {
      await activate(page.getByRole("button", { name: "Back", exact: true }));
    } else {
      await activate(
        page.getByRole("link", { name: "Back to previous page", exact: true })
      );
    }
    await expect(page).toHaveURL(discoverUrl);
    await checkThreshold("REP 60+");
    await expect(formula).toBeVisible();
  });

  test("mobile wave shortcuts keep generous touch areas around compact buttons", async ({
    page,
  }, testInfo) => {
    // Desktop keeps its smaller controls; 44px targets apply to touch input.
    test.skip(
      !testInfo.project.use.hasTouch,
      "Touch target geometry is mobile-only"
    );
    await gotoReady(page, "/waves");
    // The server shell is replaced as the mobile list hydrates. Measure the
    // interactive controls only after a data row confirms that it has mounted.
    await expect(
      page
        .getByRole("region", {
          name: /All recent waves list|Regular waves list/,
        })
        .getByRole("link")
        .first()
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    const shortcuts = [
      page.getByRole("link", { name: "Profile Waves Feed", exact: true }),
      page.getByRole("button", { name: "Find a wave…", exact: true }),
    ];
    for (const shortcut of shortcuts) {
      const visibleShortcut = shortcut.filter({ visible: true });
      await visibleShortcut.scrollIntoViewIfNeeded();
      const geometry = await visibleShortcut.evaluate((element) => {
        const target = element.getBoundingClientRect();
        const surface = element.firstElementChild?.getBoundingClientRect();
        const icon = element.querySelector("svg")?.getBoundingClientRect();
        const corners = [
          [target.left + 1, target.top + 1],
          [target.right - 1, target.top + 1],
          [target.left + 1, target.bottom - 1],
          [target.right - 1, target.bottom - 1],
        ] as const;
        return {
          target: [target.width, target.height],
          surface: [surface?.width, surface?.height],
          icon: [icon?.width, icon?.height],
          cornersReachTarget: corners.every(([x, y]) =>
            element.contains(document.elementFromPoint(x, y))
          ),
        };
      });
      expect(geometry).toEqual({
        target: [44, 44],
        surface: [40, 40],
        icon: [16, 16],
        cornersReachTarget: true,
      });
    }
    await page.screenshot({
      path: testInfo.outputPath("mobile-shortcuts.png"),
    });
  });

  test("sidebar score details close while wave search is open and return afterwards", async ({
    page,
  }, testInfo) => {
    await installSidebarScoreFixture(page);
    await gotoReady(page, "/waves");
    const votes = page
      .getByRole("region", { name: "Active voting waves" })
      .filter({ visible: true });
    const score = votes.getByRole("button", { name: /^Wave score / }).first();
    await expect(score).toBeEnabled({ timeout: NAVIGATION_TIMEOUT_MS });
    await expect(score).toHaveCSS("color", "rgb(147, 147, 159)");
    await score.scrollIntoViewIfNeeded();
    const target = await score.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const x = left + width / 2;
      return {
        width,
        height,
        topHitsScore: element.contains(document.elementFromPoint(x, top + 1)),
        bottomHitsScore: element.contains(
          document.elementFromPoint(x, top + height - 1)
        ),
      };
    });
    expect(target.width).toBeGreaterThanOrEqual(24);
    expect(target.height).toBeGreaterThanOrEqual(24);
    expect(target.topHitsScore).toBe(true);
    expect(target.bottomHitsScore).toBe(true);
    await expect(
      page
        .getByRole("region", { name: "Active voting waves" })
        .filter({ visible: true })
        .getByRole("button", { name: /^Wave score / })
        .first()
        .locator("svg")
    ).toBeVisible();
    await score.click();
    const details = page.getByRole("dialog", { name: "Wave score details" });
    await expect(details).toBeVisible();
    await score.hover();
    if (await page.evaluate(() => matchMedia("(any-hover: hover)").matches)) {
      await expect(score).toHaveCSS("color", "rgb(206, 207, 212)");
    }
    const searchToggle = page
      .getByRole("button", { name: "Find a wave…", exact: true })
      .filter({ visible: true });
    await searchToggle.focus();
    await searchToggle.press("Enter");
    const search = page
      .getByRole("searchbox", { name: "Find a wave…" })
      .filter({ visible: true });
    await expect(search).toBeFocused();
    await expect(details).toHaveCount(0);
    await expect(score).toBeDisabled();
    await score.hover();
    await search.fill(UNMATCHABLE_WAVE_QUERY);
    await expect(
      page
        .getByRole("region", { name: "Search results · All waves" })
        .filter({ visible: true })
        .getByRole("status")
    ).toHaveText(`No waves found for “${UNMATCHABLE_WAVE_QUERY}”.`, {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
    await expect(details).toHaveCount(0);
    await expect(score).toBeDisabled();
    await captureSafeScreenshot(
      page,
      testInfo,
      "wave-search-score-details-suppressed"
    );
    await page
      .getByRole("button", { name: "Close wave search" })
      .filter({ visible: true })
      .click();
    await expect(search).toHaveCount(0);
    await expect(score).toBeEnabled();
    await score.click();
    await expect(details).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(details).toHaveCount(0);
  });

  test("late-loading vote scores cannot obstruct closing an empty wave search", async ({
    page,
  }) => {
    let releaseVotes!: () => void;
    const votesReleased = new Promise<void>((resolve) => {
      releaseVotes = resolve;
    });
    await installSidebarScoreFixture(page, votesReleased);
    try {
      await gotoReady(page, "/waves");
      await page
        .getByRole("button", { name: "Find a wave…", exact: true })
        .filter({ visible: true })
        .click();
      const search = page
        .getByRole("searchbox", { name: "Find a wave…" })
        .filter({ visible: true });
      await expect(search).toBeFocused();
      await expect(search).toHaveValue("");
      releaseVotes();
      const score = page
        .getByRole("region", { name: "Active voting waves" })
        .filter({ visible: true })
        .getByRole("button", { name: /^Wave score / })
        .first();
      await expect(score).toBeDisabled({ timeout: NAVIGATION_TIMEOUT_MS });
      await score.hover();
      await expect(
        page.getByRole("dialog", { name: "Wave score details" })
      ).toHaveCount(0);
      await page
        .getByRole("button", { name: "Close wave search" })
        .filter({ visible: true })
        .click();
      await expect(search).toHaveCount(0);
      await expect(score).toBeEnabled();
      await score.click();
      await expect(
        page.getByRole("dialog", { name: "Wave score details" })
      ).toBeVisible();
    } finally {
      releaseVotes();
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("sidebar discovery and cross-collection search remain directly accessible", async ({
    page,
  }) => {
    await gotoReady(page, "/waves");
    const searchToggle = page
      .getByRole("button", { name: "Find a wave…", exact: true })
      .filter({ visible: true });
    const publicListLabel = page
      .getByText("All Waves", { exact: true })
      .filter({ visible: true });
    await expect(publicListLabel).toBeVisible();
    await searchToggle.click();
    const search = page
      .getByRole("searchbox", { name: "Find a wave…" })
      .filter({ visible: true });
    await expect(search).toBeEnabled();
    await expect(search).toBeFocused();
    await search.fill("xx");
    await expect(search).toHaveValue("xx");
    await expect(
      page
        .getByRole("button", { name: "Close wave search" })
        .filter({ visible: true })
    ).toHaveCount(1);
    await expect(page.getByText("Search results · All waves")).toHaveCount(0);
    await expect(
      page.getByText("Type at least 3 characters to search all waves.").first()
    ).toBeVisible();
    const searchFeedback = page
      .getByRole("region", { name: "Search results · All waves" })
      .filter({ visible: true })
      .getByRole("status");
    await expect(searchFeedback).toHaveAttribute("aria-live", "polite");
    await search.fill(UNMATCHABLE_WAVE_QUERY);
    await expect(searchFeedback).toHaveText(
      `No waves found for “${UNMATCHABLE_WAVE_QUERY}”.`,
      { timeout: NAVIGATION_TIMEOUT_MS }
    );
    await expect(search).toHaveAttribute("aria-busy", "false");
    await (
      await firstVisible(
        page.getByRole("button", { name: "Close wave search" })
      )
    ).click();
    await expect(search).toHaveCount(0);
    await expect(publicListLabel).toBeVisible();
    const discovery = page
      .getByRole("region", { name: "Wave discovery", exact: true })
      .filter({ visible: true });
    const activeToggle = discovery.getByRole("button", {
      name: /(?:Expand|Collapse) Active Votes/,
    });
    const recommendationsToggle = discovery.getByRole("button", {
      name: /(?:Expand|Collapse) Worth Checking Out/,
    });
    if ((await activeToggle.getAttribute("aria-expanded")) === "false")
      await activeToggle.click();
    if ((await recommendationsToggle.getAttribute("aria-expanded")) === "false")
      await recommendationsToggle.click();
    // A successfully empty section has only its empty message; descriptions
    // accompany real content, never initial loading or an empty result.
    for (const [description, empty] of [
      ["Community decisions powered by TDH.", "No active TDH votes right now."],
      ["Highly rated waves you don’t follow.", "No recommendations right now."],
    ] as const) {
      await expect(
        discovery
          .getByText(description, { exact: true })
          .or(discovery.getByText(empty, { exact: true }))
      ).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
      if (await discovery.getByText(empty, { exact: true }).isVisible()) {
        await expect(
          discovery.getByText(description, { exact: true })
        ).toHaveCount(0);
      }
    }
    const voteList = discovery.getByRole("region", {
      name: "Active voting waves",
    });
    await expect(voteList).toBeVisible();
    expect((await voteList.boundingBox())!.height).toBeLessThanOrEqual(145);
    await activeToggle.click();
    await expect(
      discovery.getByRole("link", { name: "View all active votes" })
    ).toBeVisible();
    await expect(
      discovery.getByRole("link", { name: "View all recommendations" })
    ).toBeVisible();
    await searchToggle.click();
    await search.fill("refresh query");
    await page.reload();
    await expect(searchToggle).toBeEnabled();
    await expect(search).toHaveCount(0);
    await expect(activeToggle).toHaveAttribute("aria-expanded", "false");
    await expect(recommendationsToggle).toHaveAttribute(
      "aria-expanded",
      "true"
    );
    await activeToggle.click();
    const allVotes = discovery.getByRole("link", {
      name: "View all active votes",
    });
    await expect(allVotes).toHaveAttribute(
      "href",
      "/discover?view=active-votes"
    );
    await allVotes.click();
    await expect(page).toHaveURL(/\/discover\?view=active-votes$/, {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
    await expect(
      page
        .getByRole("tabpanel", { name: "Active Votes" })
        .getByRole("heading", { level: 1, name: /waves? open for voting$/ })
    ).toBeVisible();
    const voteCards = page.getByRole("link", { name: /^View wave / });
    if ((await voteCards.count()) > 0) {
      await expect(
        voteCards
          .first()
          .getByText(
            /^(Next result |Voting ends |Voting open$|[\d,.]+ active submissions?$)/
          )
      ).toBeVisible();
    }
    await expectNoHorizontalOverflow(page);
    await page.getByRole("tab", { name: "Worth Checking Out" }).click();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Active discussions",
        exact: true,
      })
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    await expectNoHorizontalOverflow(page);
  });

  test("delegation page search discovers the Safe Collecting family without legacy titles", async ({
    page,
  }) => {
    await gotoHomeWithStableArtwork(page);
    const { searchInput } = await openHeaderSearch(page);
    await searchInput.fill("delegation");
    await page.getByRole("tab", { name: /^Pages/ }).click();
    for (const [title, path] of [
      ["Safe Collecting", "/safe-collecting"],
      ["TAP Guide", "/safe-collecting/tap-guide"],
      ["FAQ", "/safe-collecting/faq"],
      ["Consolidation Use Cases", "/safe-collecting/consolidation-use-cases"],
      ["Wallet Checker", "/safe-collecting/wallet-checker"],
    ] as const) {
      // Options that are themselves links to this path.
      const result = page
        .getByRole("option")
        .locator(`xpath=self::a[@href="${path}"]`);
      await expect(result).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
      await expect(result).toContainText(title);
    }
    await expect(
      page
        .getByRole("option")
        .locator('xpath=self::a[starts-with(@href, "/delegation/")]')
    ).toHaveCount(0);
    await expect(
      page
        .getByRole("option")
        .locator('xpath=self::a[@href="/about/nft-delegation"]')
    ).toHaveCount(0);
  });

  test("Pages search keeps Validator out of newcomer navigation", async ({
    page,
  }) => {
    await gotoReady(page, "/about/6529-apps");
    const { searchInput } = await openHeaderSearch(page);
    await searchInput.fill("validator");
    await page.getByRole("tab", { name: /^Pages/ }).click();
    const validator = page
      .getByRole("option")
      .locator('xpath=self::a[@href="/validator"]');
    await expect(
      page.getByText('No matches in Pages for "validator"', { exact: true })
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    await expect(validator).toHaveCount(0);

    await searchInput.fill("Join 6529");
    const join = page.getByRole("option", { name: /^Join 6529/ });
    await expect(join).toContainText("Join 6529");
    await expect(join).toHaveAttribute("href", "/join-6529");
    await join.click();
    await expect(page).toHaveURL(/\/join-6529$/);
  });

  test("finds the new Desktop app from the Apps page and site search", async ({
    page,
  }) => {
    await gotoReady(page, "/about/6529-apps");
    await expect(
      page.getByRole("link", { name: "6529 Desktop", exact: true })
    ).toHaveAttribute("href", "/desktop");
    await expect(
      page.getByRole("heading", { name: "6529 Desktop Classic", exact: true })
    ).toBeVisible();

    const { searchInput } = await openHeaderSearch(page);
    await searchInput.fill("6529 Desktop");
    await page.getByRole("tab", { name: /^Pages/ }).click();
    const desktop = page.getByRole("option", { name: /^6529 Desktop\b/ });
    await expect(desktop).toHaveAttribute("href", "/desktop");
    await desktop.click();
    await expectUrlState(page, (url) => url.pathname === "/desktop");
    await expect(
      page.getByRole("heading", { level: 1, name: "6529 Desktop", exact: true })
    ).toBeVisible();
  });

  test("global header search preserves keyboard flow and page navigation", async ({
    browserName,
    page,
  }) => {
    await gotoHomeWithStableArtwork(page);

    const { searchButton, searchInput } = await openHeaderSearch(page);
    const resultTypes = page.getByRole("tablist", { name: "Result type" });
    await expect(resultTypes).toBeVisible();
    const allResults = resultTypes.getByRole("tab", {
      name: /^All/,
      selected: true,
    });
    await expect(allResults).toBeVisible();
    await expect(
      page.getByText(/Start typing to search 6529\.io/)
    ).toBeVisible();

    await searchInput.fill("wa");
    await expect(page.getByText(/1 more character/)).toBeVisible();

    await searchInput.fill(GLOBAL_SEARCH_QUERY);
    // Settling the query must not remove a category tab that gained focus.
    await allResults.focus();
    const waveScoreResult = page
      .getByRole("option", { name: GLOBAL_SEARCH_RESULT })
      .first();
    await expect(waveScoreResult).toBeVisible({
      timeout: NAVIGATION_TIMEOUT_MS,
    });
    const searchPanel = page.getByRole("tabpanel", { name: "All results" });
    await expect(allResults).toBeFocused();
    await searchInput.focus();
    const results = searchPanel.getByRole("listbox", { name: "all results" });
    await expect(results.getByRole("group", { name: "Pages" })).toBeVisible();
    await expect(results.getByRole("button")).toHaveCount(0);
    await expect(results.getByRole("heading")).toHaveCount(0);
    await expect(searchPanel.getByRole("status")).toContainText(
      /\d+ results? for "wave score"/
    );
    const selectedOption = results.getByRole("option", { selected: true });
    await expect(selectedOption).toBeVisible();
    await expect(searchInput).toHaveAttribute("aria-activedescendant", /\S/);
    await expect(selectedOption).toHaveAttribute(
      "id",
      (await searchInput.getAttribute("aria-activedescendant")) ?? ""
    );
    await expect(searchInput).toBeFocused();
    if (browserName === "chromium") {
      await expectSelectedSearchOptionInChromium(page);
    }

    await page.keyboard.press("Escape");
    await expect(searchInput).toBeHidden();
    await expect(searchButton).toBeFocused();

    await searchButton.click();
    const reopenedInput = page.locator("#header-search-input");
    await expect(reopenedInput).toBeVisible();
    await reopenedInput.fill(GLOBAL_SEARCH_QUERY);
    await page
      .getByRole("option", { name: GLOBAL_SEARCH_RESULT })
      .first()
      .click();

    await expect(page).toHaveURL(/\/network\/wave-score$/, {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
    await waitForRouteReady(page);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Wave score transparency",
      })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("global Messages search supports filters and keeps matches out of All", async ({
    page,
    baseURL,
  }, testInfo) => {
    const local = isLocalBaseURL(baseURL);
    if (local) {
      await installLocalActiveWaveSearchFixture(page);
      await installAdvancedSearchFixture(page);
      await page.route("**/api/identities?**", (route) =>
        fulfillLocalReadOnlyFixture(route, {
          json: [
            {
              id: "search-author",
              handle: "alice",
              primary_wallet: localFixtureProfile.primary_address,
              consolidation_key: localFixtureProfile.primary_address,
              display: "alice",
              level: 0,
              pfp: null,
            },
          ],
        })
      );
    }
    await gotoReady(page, "/waves");
    await openHeaderSearch(page);
    await page.getByRole("tab", { name: /^Messages/ }).click();
    const messagesTab = page.getByRole("tab", { name: /^Messages/ });
    const input = page.getByRole("combobox", {
      name: "Search messages",
      exact: true,
    });
    // Establish the initial selection and its lazily loaded panel before
    // exercising keyboard navigation; clicking the tab is not panel readiness.
    await expect(messagesTab).toHaveAttribute("aria-selected", "true");
    await expect(input).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    await messagesTab.focus();
    await expect(messagesTab).toBeFocused();
    await page.keyboard.press(
      testInfo.project.use.isMobile ? "ArrowLeft" : "ArrowUp"
    );
    const wavesTab = page.getByRole("tab", { name: /^Waves/ });
    await expect(wavesTab).toBeFocused();
    await expect(wavesTab).toHaveAttribute("aria-selected", "true");
    // Exercise real keyboard input on the verified focus target, rather than
    // letting Locator.press move focus on the test's behalf.
    await page.keyboard.press(
      testInfo.project.use.isMobile ? "ArrowRight" : "ArrowDown"
    );
    await expect(messagesTab).toBeFocused();
    await expect(messagesTab).toHaveAttribute("aria-selected", "true");
    await expect(input).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Remove wave filter/ })
    ).toHaveCount(0);
    await input.fill(local ? "hello" : "6529");
    const results = page.getByRole("tabpanel", { name: "Messages results" });
    const firstResult = results
      .getByRole("button", { name: /^Open message / })
      .first();
    await expect(firstResult).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    await expect(firstResult).toContainText("#");
    if (local) await expectSearchResultEmojis(firstResult);
    await expect(page.getByRole("tab", { name: /^Messages/ })).toBeInViewport({
      ratio: 0.99,
    });
    await expectNoHorizontalOverflow(page);
    await captureSafeScreenshot(
      page,
      testInfo,
      "global-messages-search-results"
    );
    await input.fill(local ? "hello from: ali" : "6529 from: 6529");
    const author = page.getByRole("option").first();
    await expect(author).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    await input.press("Enter");
    await expect(
      page.getByRole("button", { name: /^Remove author filter/ })
    ).toBeVisible();
    await input.fill(local ? "hello in: Another" : "6529 in: Memes");
    await page.getByRole("option").first().click();
    const wave = page.getByRole("button", { name: /^Remove wave filter/ });
    await expect(wave).toBeVisible();
    await expect(input).toBeFocused();
    await expect(results).toHaveAttribute("aria-busy", "false", {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
    await expect(page.getByRole("tab", { name: /^Messages/ })).toBeInViewport({
      ratio: 0.99,
    });
    await captureSafeScreenshot(
      page,
      testInfo,
      "global-messages-search-filters"
    );
    await wave.click();
    await page.getByRole("button", { name: /^Remove author filter/ }).click();
    await expect(firstResult).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
    await page.getByRole("tab", { name: /^All / }).click();
    await expect(
      page.getByRole("button", { name: /^Open message / })
    ).toHaveCount(0);
    await expect(
      page.getByRole("combobox", { name: "Search 6529", exact: true })
    ).toHaveValue(local ? "hello " : "6529 ");
    await page.getByRole("tab", { name: /^Messages/ }).click();
    // The result's name comes from `aria-label` or from the element(s) it
    // is labelled by; read whichever names it.
    const resultName = await firstResult.evaluate((element) => {
      const direct = element.getAttribute("aria-label");
      if (direct) return direct;
      return (element.getAttribute("aria-labelledby") ?? "")
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" ")
        .trim();
    });
    const serialNo = /^Open message (\d+)/.exec(resultName)?.[1];
    const targetWaveId = await firstResult.getAttribute("data-wave-id");
    expect(serialNo).toBeTruthy();
    expect(targetWaveId).toBeTruthy();
    const jumpRequest = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return (
        url.pathname.endsWith(`/v2/waves/${targetWaveId}/drops`) &&
        url.searchParams.get("serial_no_limit") === serialNo &&
        url.searchParams.get("search_strategy") === "FIND_BOTH"
      );
    });
    await firstResult.click();
    await jumpRequest;
    await expect
      .poll(() => new URL(page.url()).pathname, {
        timeout: NAVIGATION_TIMEOUT_MS,
      })
      .toMatch(new RegExp(`/(waves|messages)/${targetWaveId}$`));
  });

  test("wave search exposes read-only message search safely", async ({
    baseURL,
    page,
  }, testInfo) => {
    const { expectedPath, expectedQueryWaveId, searchInput } = isLocalBaseURL(
      baseURL
    )
      ? await openLocalWaveSearchModal(page)
      : await openSearchOnFirstWaveWithSearch(page).then(
          ({ searchInput, wavePath }) => ({
            expectedPath: wavePath,
            expectedQueryWaveId: null,
            searchInput,
          })
        );

    // The search dialog is ready; pending media must not make the URL check
    // wait for the unrelated page load event.
    await expect
      .poll(
        () => {
          const url = new URL(page.url());
          return (
            url.pathname === expectedPath ||
            (expectedQueryWaveId !== null &&
              url.searchParams.get("wave") === expectedQueryWaveId)
          );
        },
        { message: "Wave search must remain on the selected wave route" }
      )
      .toBe(true);
    await expect(searchInput).toHaveAttribute("placeholder", "Search messages");
    await expect(searchInput).toHaveAttribute("role", "combobox");
    await expect(
      page.getByRole("button", { name: /^Remove wave filter/ })
    ).toBeVisible();
    const minimumQueryMessage = page
      .locator("#wave-drops-search-idle-status")
      .getByText(
        "Type at least 3 characters or add a filter to search this wave.",
        { exact: true }
      );
    await expect(minimumQueryMessage).toBeVisible();

    await searchInput.fill("xx");
    await expect(minimumQueryMessage).toBeVisible();

    await searchInput.fill(UNMATCHABLE_WAVE_QUERY);
    await expect(searchInput).toHaveValue(UNMATCHABLE_WAVE_QUERY);
    await expect(
      page
        .locator("#wave-drops-search-empty-status")
        .getByText("No messages found", { exact: true })
    ).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });

    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(searchInput).toHaveValue("");
    if (isLocalBaseURL(baseURL)) {
      await expect(searchInput).toHaveAttribute("role", "combobox");
      await exerciseAdvancedSearch(page, searchInput, testInfo);
    }
    await expectNoHorizontalOverflow(page);
  });
});
