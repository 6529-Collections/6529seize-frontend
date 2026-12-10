import type { Page } from "@playwright/test";
import type { ApiProfileMin } from "../../generated/models/ApiProfileMin";
import type { ApiWaveOverview } from "../../generated/models/ApiWaveOverview";
import type { ApiWaveOverviewPage } from "../../generated/models/ApiWaveOverviewPage";
import { expect, test, waitForRouteReady } from "../testHelpers";
import {
  gotoDocumentWithTransientRetry,
  gotoReadyWithApiResponse,
  RESPONSE_TIMEOUT_MS,
} from "../support/routeReadiness";
import { fetchWaveDiscoveryPage } from "./waveDiscoveryPagination";

// A 6529.io URL can name a wave or an identity by its id on the 6529 chain.
// The page redirects it to the canonical URL and keeps the query string.
// This pack runs after a deploy only: the backend must accept chain ids and
// return `chain_id`, so it has no local or PR CI pack. Until the API returns
// `chain_id` there is nothing to redirect, and each test skips and says so.

// `chain_id` is typed here so the spec does not depend on when the generated
// models gain it from the backend contract.
type WithChainId = { readonly chain_id?: string | null | undefined };
type DiscoveredWave = ApiWaveOverview &
  WithChainId & { readonly creator: ApiProfileMin & WithChainId };

interface ChainTarget {
  /** The canonical path segment: a wave id or an identity handle. */
  readonly canonical: string;
  readonly chainId: string;
}

interface ChainTargets {
  readonly wave: ChainTarget | null;
  readonly competitionWave: ChainTarget | null;
  readonly identity: ChainTarget | null;
  /** Whether any listed wave or creator came back with a chain id. */
  readonly apiReturnsWaveChainIds: boolean;
  readonly apiReturnsIdentityChainIds: boolean;
}

const CHAIN_ID_PATTERN = /^0x[0-9a-f]{64}$/;
const MAX_DISCOVERY_PAGES = 10;
const QUERY_KEY = "chain-id-e2e";
const DEPLOYED_ENVIRONMENTS = new Set(["staging", "production"]);
const NO_CHAIN_IDS_YET = "The API does not return chain ids here yet";

const isChainId = (value: string | null | undefined): value is string =>
  typeof value === "string" && CHAIN_ID_PATTERN.test(value);

/** A public wave whose chain id differs from its id, so its URL redirects. */
function importedWaveTarget(wave: DiscoveredWave): ChainTarget | null {
  if (wave.is_private || wave.is_dm_wave || !isChainId(wave.chain_id)) {
    return null;
  }
  return wave.chain_id === wave.id
    ? null
    : { canonical: wave.id, chainId: wave.chain_id };
}

function identityTarget(wave: DiscoveredWave): ChainTarget | null {
  const { handle, chain_id: chainId } = wave.creator;
  return handle && isChainId(chainId) ? { canonical: handle, chainId } : null;
}

async function discoverChainTargets(page: Page): Promise<ChainTargets> {
  const response = await gotoReadyWithApiResponse(
    page,
    "/waves",
    (url) =>
      url.pathname === "/api/v2/waves" &&
      !url.searchParams.has("name") &&
      !url.searchParams.has("pinned") &&
      (!url.searchParams.has("page") || url.searchParams.get("page") === "1")
  );
  const stagingAccess = await response.request().headerValue("x-6529-auth");
  let overview = (await response.json()) as ApiWaveOverviewPage;
  let wave: ChainTarget | null = null;
  let competitionWave: ChainTarget | null = null;
  let identity: ChainTarget | null = null;
  let apiReturnsWaveChainIds = false;
  let apiReturnsIdentityChainIds = false;

  for (let scanned = 1; ; scanned++) {
    for (const candidate of overview.data as DiscoveredWave[]) {
      apiReturnsWaveChainIds ||= isChainId(candidate.chain_id);
      apiReturnsIdentityChainIds ||= isChainId(candidate.creator.chain_id);
      const target = importedWaveTarget(candidate);
      wave ??= target;
      if (candidate.has_competition) {
        competitionWave ??= target;
      }
      identity ??= identityTarget(candidate);
    }
    if (
      (wave && competitionWave && identity) ||
      !overview.next ||
      scanned >= MAX_DISCOVERY_PAGES
    ) {
      return {
        wave,
        competitionWave,
        identity,
        apiReturnsWaveChainIds,
        apiReturnsIdentityChainIds,
      };
    }
    const nextPage = overview.page + 1;
    const nextPageUrl = new URL(response.url());
    nextPageUrl.searchParams.set("page", String(nextPage));
    overview = await fetchWaveDiscoveryPage(
      page.context(),
      nextPageUrl,
      stagingAccess
    );
    expect(overview.page).toBe(nextPage);
  }
}

async function expectRedirect(page: Page, from: string, to: string) {
  await gotoDocumentWithTransientRetry(page, `${from}?${QUERY_KEY}=1`);
  await expect(page).toHaveURL(
    (url) =>
      decodeURIComponent(url.pathname).toLowerCase() === to.toLowerCase() &&
      url.searchParams.get(QUERY_KEY) === "1",
    { timeout: RESPONSE_TIMEOUT_MS }
  );
  await waitForRouteReady(page);
  await expect(page).not.toHaveTitle("404 | PAGE NOT FOUND");
}

test.describe("Chain id URL redirects @readonly", () => {
  test.skip(
    !DEPLOYED_ENVIRONMENTS.has(process.env["PLAYWRIGHT_ENV"] ?? ""),
    "Runs against a deployed site only"
  );

  test("sends a wave's chain id to its wave route", async ({ page }) => {
    const { wave, apiReturnsWaveChainIds } = await discoverChainTargets(page);
    test.skip(!apiReturnsWaveChainIds, NO_CHAIN_IDS_YET);
    expect(
      wave,
      "Wave discovery must list a public wave whose chain id differs from its id"
    ).not.toBeNull();
    const { canonical, chainId } = wave!;

    await expectRedirect(page, `/waves/${chainId}`, `/waves/${canonical}`);
    // A wave that is not a DM leaves the messages route in the same redirect.
    await expectRedirect(page, `/messages/${chainId}`, `/waves/${canonical}`);
  });

  test("sends a wave's chain id to its decisions route", async ({ page }) => {
    const { competitionWave } = await discoverChainTargets(page);
    test.skip(
      competitionWave === null,
      `No public competition wave with a chain id in the first ${MAX_DISCOVERY_PAGES} discovery pages`
    );
    const { canonical, chainId } = competitionWave!;

    await expectRedirect(
      page,
      `/waves/${chainId}/decisions`,
      `/waves/${canonical}/decisions`
    );
  });

  test("sends an identity's chain id to its handle", async ({ page }) => {
    const { identity, apiReturnsIdentityChainIds } =
      await discoverChainTargets(page);
    test.skip(!apiReturnsIdentityChainIds, NO_CHAIN_IDS_YET);
    expect(
      identity,
      "Wave discovery must list a creator with a handle and a chain id"
    ).not.toBeNull();
    const { canonical, chainId } = identity!;

    await expectRedirect(page, `/${chainId}`, `/${canonical}`);
    await expectRedirect(page, `/${chainId}/brain`, `/${canonical}/brain`);
  });
});
