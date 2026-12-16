import type { Page, Route } from "@playwright/test";
import competitionRuleDefaults from "../support/competitionRuleDefaults.json";
import { useLocalSandboxMutationGuard } from "../support/localSandbox";
import { expect, test } from "../testHelpers";

const WAVE = "00000000-0000-4000-8000-000000000529";
const GATEWAY = "http://localhost:4398";
/** The gateway is another origin: its answers carry the CORS header. */
const CORS = { "access-control-allow-origin": "*" };
/** The sandbox's connected wallet, which the `playwright` identity holds. */
const WALLET = (
  process.env["DEV_MODE_WALLET_ADDRESS"] ??
  "0x0000000000000000000000000000000000000529"
).toLowerCase();
const ME = `0x${"52".repeat(32)}`;
/** The decision on the 6529 Network, which 6529.io's API names. */
const DECISION = `0x${"d4".repeat(32)}`;
const COUNT_TX = `0x${"7d".repeat(32)}`;
const STORAGE_KEY = "6529.chainWaves.inBlock.v1";
const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const;

const answer = (route: Route, data: unknown) =>
  route.fulfill({ headers: CORS, json: { data } });

const pageResult = (data: unknown[]) => ({
  data,
  next_cursor: null,
  has_more: false,
});

/** A published decision of the wave, its chain id given by the API. */
const competition = () => ({
  id: "alpha",
  chain_id: DECISION,
  wave_id: WAVE,
  type: "RANK",
  title: "Parallel Alpha",
  description: "Independent entries and voting in the same wave.",
  lifecycle: "PUBLISHED",
  computed_phase: "VOTING_OPEN",
  config_version: 1,
  your_active_entries_count: 0,
  ...structuredClone(competitionRuleDefaults),
  decisions: {
    strategy: null,
    next_decision_time: null,
    winning_min_threshold: null,
    winning_max_threshold: null,
    winning_threshold_min_duration_ms: 0,
    max_winners: null,
    time_lock_ms: null,
  },
  winners: {
    max_winners: null,
    winning_min_threshold: null,
    winning_max_threshold: null,
    winning_threshold_min_duration_ms: 0,
  },
  outcome_config: [],
  presentation: [],
  capabilities: [],
  permissions: {
    view: true,
    submit: true,
    vote: true,
    administer: true,
    edit_rules_after_activity: false,
    edit_credit_rules: false,
  },
  created_at: 1,
  updated_at: 1,
  published_at: 1,
  ended_at: null,
  cancelled_at: null,
  archived_at: null,
});

function configuration(selected: ReturnType<typeof competition>) {
  return {
    title: selected.title,
    description: selected.description,
    participation: {
      scope: { group_id: selected.participation.group_id },
      signature_required: selected.participation.signature_required,
      no_of_applications_allowed_per_participant:
        selected.participation.max_entries_per_participant,
      required_metadata: selected.participation.required_metadata,
      required_media: selected.participation.required_media,
      submission_strategy: null,
      period: {
        min: selected.participation.starts_at,
        max: selected.participation.ends_at,
      },
      terms: selected.participation.terms,
    },
    voting: {
      scope: { group_id: selected.voting.group_id },
      credit_type: selected.voting.credit_type,
      credit_scope: selected.voting.credit_scope,
      credit_category: selected.voting.credit_category,
      creditor_id: selected.voting.credit_creditor,
      credit_nfts: selected.voting.credit_nfts,
      signature_required: selected.voting.signature_required,
      period: { min: selected.voting.starts_at, max: selected.voting.ends_at },
      forbid_negative_votes: selected.voting.forbid_negative_votes,
    },
    rules: {
      type: selected.type,
      winning_threshold: selected.winners.winning_min_threshold,
      winning_threshold_min_duration_ms:
        selected.winners.winning_threshold_min_duration_ms,
      max_winners: selected.winners.max_winners,
      max_votes_per_identity_to_drop:
        selected.voting.max_votes_per_identity_to_entry,
      time_lock_ms: selected.decisions.time_lock_ms,
      decisions_strategy: selected.decisions.strategy,
    },
    outcomes: selected.outcome_config,
    presentation: selected.presentation,
  };
}

/** 6529.io's API for the sandbox wave's one decision, in the browser. */
async function answerCompetitionApi(page: Page) {
  const selected = competition();
  await page.route("**/v3/waves/**", (route) => {
    const url = new URL(route.request().url());
    const suffix = url.pathname.split(`/v3/waves/${WAVE}`)[1];
    if (suffix === undefined) return route.fallback();
    if (route.request().method() !== "GET") {
      return route.fulfill({
        status: 403,
        json: { message: "This sandbox only reads." },
      });
    }
    if (suffix === "") {
      return route.fulfill({
        json: {
          id: WAVE,
          name: "Sandbox Composer Wave",
          legacy_primary_competition_id: null,
          permissions: {
            view: true,
            administer: true,
            create_competition: true,
          },
        },
      });
    }
    if (suffix === "/default-competition") {
      return route.fulfill({
        json: {
          competition_id: selected.id,
          evaluated_at: Date.now(),
          next_refresh_at: null,
        },
      });
    }
    if (suffix === "/competitions") {
      return route.fulfill({ json: pageResult([selected]) });
    }
    if (suffix === `/competitions/${selected.id}`) {
      return route.fulfill({ json: selected });
    }
    if (suffix === `/competitions/${selected.id}/configuration`) {
      return route.fulfill({ json: configuration(selected) });
    }
    if (suffix === `/competitions/${selected.id}/activity`) {
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ json: pageResult([]) });
  });
}

/**
 * The chain gateway: the `playwright` identity manages the wave, and the
 * decision has a result due that is part counted. Anything else: not found.
 */
async function answerGateway(page: Page) {
  await page.route(`${GATEWAY}/**`, (route) =>
    route.fulfill({ status: 404, headers: CORS, json: {} })
  );
  await page.route(`${GATEWAY}/v1/identities/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (
      path === `/v1/identities/by-wallet/${WALLET}` ||
      path === `/v1/identities/${ME}`
    ) {
      return answer(route, {
        principalId: ME,
        kind: "identity",
        status: "active",
        handle: "playwright",
        anchor: WALLET,
        primary: WALLET,
        wallets: [WALLET],
        profile: null,
      });
    }
    return route.fulfill({ status: 404, headers: CORS, json: {} });
  });
  await page.route(`${GATEWAY}/v1/waves/**`, (route) => {
    const parts = new URL(route.request().url()).pathname.split("/");
    const waveId = parts[3] ?? "";
    if (parts[4] === "rights") {
      return answer(route, { isManager: true, isModerator: true });
    }
    if (parts.length !== 4 || !/^0x[0-9a-f]{64}$/.test(waveId)) {
      return route.fulfill({ status: 404, headers: CORS, json: {} });
    }
    return answer(route, {
      waveId,
      legacyId: WAVE,
      version: 1,
      controller: ME,
      status: "open",
      policyVersion: 1,
    });
  });
  const now = Date.now();
  await page.route(`${GATEWAY}/v1/decisions/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === `/v1/decisions/${DECISION}`) {
      return answer(route, {
        decisionId: DECISION,
        legacyId: "alpha",
        waveId: `0x${"57".repeat(32)}`,
        configVersion: 1,
        status: "published",
        phase: "open",
        kind: "rank",
        config: {},
        due: true,
        counted: true,
        nextResultTime: now - 60_000,
        designation: 0,
      });
    }
    if (path === `/v1/decisions/${DECISION}/pauses`) {
      return answer(route, { livePauses: 0, pauseSeq: 0, pauses: [] });
    }
    if (path === `/v1/decisions/${DECISION}/settlement`) {
      return answer(route, {
        decisionId: DECISION,
        counted: true,
        due: true,
        occurrence: 4,
        resultTime: now - 60_000,
        activeEntries: 40,
        count: { next: 12 },
        maxEntriesPerRequest: 16,
      });
    }
    return route.fulfill({ status: 404, headers: CORS, json: {} });
  });
}

/**
 * A decision's result that waits to be counted, in a build whose waves
 * moved to the 6529 Network: the decision's settings say so where pausing
 * and resuming would be, with how far the count has got and the action
 * that counts it, and its dialog says what counting does and who pays. A
 * count a block refused tells its sender why. The gateway and 6529.io's
 * API for the decision are answered here, in the browser. Each state is
 * kept as a picture at 1440 and 390 wide, in the run's output folder.
 *
 * It runs as test:e2e:chain-in-block-sandbox runs, with this file named
 * and PLAYWRIGHT_CHAIN_COUNT_RENDERS=1 set; no pack runs it.
 */
test.describe("Counting a decision's result @auth @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "The count's pictures use the isolated local mock API."
  );
  test.skip(
    process.env["PLAYWRIGHT_CHAIN_IN_BLOCK_SANDBOX"] !== "1" ||
      process.env["PLAYWRIGHT_CHAIN_COUNT_RENDERS"] !== "1",
    "The count's pictures need the sandbox built with waves on the 6529 Network, and run only when asked for."
  );

  let consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors = [];
    page.on("console", (message) => {
      if (message.type() === "error") {
        // A resource that failed to load names its URL only here.
        const { url } = message.location();
        consoleErrors.push(
          url === "" ? message.text() : `${message.text()} (${url})`
        );
      }
    });
    await page.route("**/api/open-graph**", (route) =>
      route.fulfill({ json: {} })
    );
  });

  test.afterEach(() => {
    // A request the page's security policy refuses never reaches the
    // routes and shows only here.
    console.log(
      [`console errors (${consoleErrors.length}):`, ...consoleErrors].join("\n")
    );
  });

  test("offers the count in the decision's settings, and says what it does in its dialog", async ({
    page,
  }, testInfo) => {
    await answerGateway(page);
    await answerCompetitionApi(page);
    // The dialog slides and fades in. With reduced motion it opens in
    // place, so its picture shows it whole.
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await page.goto(`/waves/${WAVE}/decisions/alpha?tab=rules`);
      const line = page.getByText(
        "This decision's next result is waiting to be counted. Pausing and resuming come back once it's counted. 12 of 40 entries counted so far."
      );
      await expect(line).toBeVisible({ timeout: 40_000 });
      const action = page.getByRole("button", {
        name: "Count the result",
        exact: true,
      });
      await expect(action).toBeEnabled();
      await action.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: testInfo.outputPath(`count-settings-${size.width}.png`),
      });

      await action.click();
      const dialog = page
        .getByRole("dialog")
        .filter({ hasText: "Count the result: Parallel Alpha" });
      await expect(dialog).toContainText(
        "The 6529 Network counts a result only when someone asks."
      );
      await expect(dialog).toContainText(
        "Your wallet signs it and pays the fee from its own $fake6529."
      );
      await expect(dialog).toContainText(
        "This result has 28 entries left to count. One count takes up to 16 of them, so it needs about 2 counts. Each one is signed and pays its own fee."
      );
      // The text is there before the dialog is: wait until its buttons
      // are on screen.
      await expect(
        dialog.getByRole("button", { name: "Confirm", exact: true })
      ).toBeInViewport();
      await page.screenshot({
        path: testInfo.outputPath(`count-dialog-${size.width}.png`),
        animations: "disabled",
      });
    }
  });

  for (const size of SIZES) {
    test(`tells the sender why a block refused their count, ${size.width} wide`, async ({
      page,
    }, testInfo) => {
      await page.route(`${GATEWAY}/**`, (route) =>
        route.fulfill({ status: 404, headers: CORS, json: {} })
      );
      const now = Date.now();
      // A count a block took, kept in this browser's storage once: a
      // dev-server reload mustn't bring it back.
      await page.addInitScript(
        ({ key, record }) => {
          if (window.sessionStorage.getItem("chain-count-seeded") !== null) {
            return;
          }
          window.sessionStorage.setItem("chain-count-seeded", "1");
          window.localStorage.setItem(key, JSON.stringify([record]));
        },
        {
          key: STORAGE_KEY,
          record: {
            txId: COUNT_TX,
            primaryType: "SettlementRequest",
            expiresAt: now + 10 * 60 * 1000,
            height: 100,
            block: null,
            phase: "in_block",
            resultName: null,
            scope: WAVE,
            amount: null,
            wallet: WALLET,
            seenAt: now,
            misses: 0,
            lapses: 0,
          },
        }
      );
      let reads = 0;
      await page.route(`${GATEWAY}/v1/tx/**`, (route) => {
        reads += 1;
        return route.fulfill({
          headers: CORS,
          json: {
            data: {
              txId: COUNT_TX,
              status: "failed",
              height: 100,
              result: { code: 0x261b, name: "RESULT_NOT_DUE", detail: 0 },
            },
            read: {
              at: "finalized",
              finalizedHeight: 100,
              headHeight: 110,
              time: now,
            },
          },
        });
      });

      await page.setViewportSize(size);
      await page.goto(`/waves/${WAVE}`);
      // The page reads the gateway every 15 seconds.
      await expect
        .poll(() => reads, {
          message: "the page reads the chain gateway",
          timeout: 40_000,
        })
        .toBeGreaterThan(0);
      const told = page.getByText("Your result count: Failed");
      await expect(told).toBeVisible({ timeout: 40_000 });
      await expect(
        page.getByText("Someone else counted this result first.")
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath(`count-refused-${size.width}.png`),
      });
    });
  }
});
