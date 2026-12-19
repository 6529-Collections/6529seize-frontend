import composerSandboxConstants from "../support/composerSandboxConstants.json";
import { expect, test } from "../testHelpers";
import {
  getSandboxApiOrigin,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

const WAVE = "00000000-0000-4000-8000-000000000529";
/** A drop no list here shows, so the vote changes nothing on the page. */
const VOTED_DROP = "00000000-0000-4000-8000-0000000005ff";
const ENTRY_TX = `0x${"7e".repeat(32)}`;
const VOTE_TX = `0x${"7f".repeat(32)}`;
const STORAGE_KEY = "6529.chainWaves.inBlock.v1";
const LEASE_KEY = "6529.chainWaves.inBlock.lease.v1";
const GATEWAY = "http://localhost:4398";
/** The gateway is another origin: its answers carry the CORS header. */
const CORS = { "access-control-allow-origin": "*" };
/** The sandbox's connected wallet, which signed both writes. */
const WALLET = (
  process.env["DEV_MODE_WALLET_ADDRESS"] ??
  "0x0000000000000000000000000000000000000529"
).toLowerCase();

/**
 * Waves writes a block took, followed in this browser until their blocks
 * are final, in a build whose waves moved to the 6529 Network: an entry
 * holds its wave's composer, which says "Done. Final in a few minutes."
 * until the chain gateway calls its block final, and a vote whose block
 * wasn't kept tells its sender it is done once a later block takes it.
 * The gateway is answered here, in the browser.
 */
test.describe("Waves writes in a block @auth @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "The in-block checks use the isolated local mock API."
  );
  test.skip(
    process.env["PLAYWRIGHT_CHAIN_IN_BLOCK_SANDBOX"] !== "1",
    "The in-block checks need the sandbox built with waves on the 6529 Network."
  );

  test("a native wave link shows a verified revision before listing and follows replacement and publication", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(300_000);
    // The listed sandbox Wave contains a link. Resolve its preview locally.
    await page.route("**/api/open-graph**", (route) =>
      route.fulfill({ json: {} })
    );
    const id = composerSandboxConstants.unlistedWaveId;
    const api = getSandboxApiOrigin(baseURL);
    const response = await page.request.get(api + "/api/waves/" + WAVE);
    expect(response.ok()).toBe(true);
    const wave = await response.json();
    wave.id = id;
    wave.description_drop.wave.id = id;
    wave.chain_id = id;
    wave.stays_on_site = false;
    let phase = 0;
    reads = 0;
    let completed = 0;
    const head = () => ({
      network: "0x" + "0".repeat(60) + "6529",
      height: 101,
      root: "0x" + String(phase + 1).repeat(64),
    });
    await page.route(GATEWAY + "/**", (route) =>
      route.fulfill({ status: 404, headers: CORS, json: {} })
    );
    await page.route(GATEWAY + "/v1/status*", (route) => {
      reads++;
      return route.fulfill({
        headers: CORS,
        json: {
          data: { ready: true, head: head(), finalized: { height: 100 } },
        },
      });
    });
    await page.route("**/api/waves/" + id, (route) =>
      phase < 3
        ? route.fulfill({ status: 404, json: {} })
        : route.fulfill({
            json: {
              ...wave,
              name:
                phase === 5 ? "Published wave edit" : "Published wave title",
            },
          })
    );
    await page.route("**/api/v2/waves/" + id + "/completed*", (route) => {
      completed++;
      if (phase === 1) return route.fulfill({ status: 404, json: {} });
      const state =
        phase < 3 ? "CREATING" : phase === 4 ? "UPDATING" : "CURRENT";
      return route.fulfill({
        json: {
          ...head(),
          chain_id: id,
          wave_id: id,
          policy_version: phase < 4 ? 1 : 2,
          site_state: state,
          ...(phase === 0 ? { name: "Wave name preview" } : {}),
          ...(phase === 4 ? { name: "Wave edit preview" } : {}),
        },
      });
    });
    await page.goto("/waves/" + id, {
      waitUntil: "domcontentloaded",
      timeout: 200_000,
    });
    const notice = page
      .getByRole("status")
      .filter({ hasText: "as of block 101" });
    const receipt = page
      .getByRole("status")
      .filter({ hasText: "as of block 101" })
      .locator("..");
    await expect(receipt).toContainText(id, { timeout: 60_000 });
    await expect(receipt).toHaveCount(1);
    await expect(notice).not.toContainText(id);
    await expect(receipt).toContainText("Wave name preview");
    await expect(receipt.getByRole("button")).toHaveCount(0);
    await expect(receipt.getByRole("link")).toHaveCount(0);
    await expect(
      page.getByText("Published wave title", { exact: true })
    ).toHaveCount(0);
    phase = 1;
    await expect(receipt).toHaveCount(0, { timeout: 10_000 });
    phase = 2;
    await expect(receipt).toContainText(id, { timeout: 10_000 });
    await expect(receipt).not.toContainText("Wave name preview");
    phase = 3;
    const title = page.getByRole("heading", { name: /Published wave title$/ });
    await expect(title).toBeVisible({ timeout: 15_000 });
    await expect(receipt).toHaveCount(0);
    phase = 4;
    await expect(receipt).toContainText("updated settings", {
      timeout: 10_000,
    });
    await expect(receipt).toContainText("Wave edit preview");
    await expect(title).toBeVisible();
    await expect(
      page.getByText("Published wave edit", { exact: true })
    ).toHaveCount(0);
    phase = 5;
    await expect(
      page.getByRole("heading", { name: /Published wave edit$/ })
    ).toBeVisible({ timeout: 15_000 });
    await expect(receipt).toHaveCount(0);
    expect(completed).toBeGreaterThanOrEqual(6);
    expect(reads).toBeGreaterThanOrEqual(6);
  });

  test.describe("Network creation", () => {
    test.use({ devRoutes: ["/waves/create"] });
    test("selects a Network access group by keyboard on a narrow create page", async ({
      page,
    }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.route(`${GATEWAY}/**`, (route) =>
        route.fulfill({ status: 404, headers: CORS, json: {} })
      );
      await page.route(/\/api\/groups(?:\?.*)?$/, async (route) => {
        const url = new URL(route.request().url());
        url.search = "";
        const response = await route.fetch({ url: url.href });
        const [fixture] = await response.json();
        const id = `0x${"4a".repeat(32)}`;
        const members = {
          ...fixture,
          id,
          chain_id: id,
          stays_on_site: false,
          name: "Network collectors",
        };
        await route.fulfill({
          response,
          json: [
            { ...members, name: "Private group", is_private: true },
            {
              ...members,
              id: `0x${"4b".repeat(32)}`,
              chain_id: `0x${"4b".repeat(32)}`,
              name: "Network holders",
              group: {
                ...members.group,
                owns_nfts: [
                  { name: "MEMES", tokens: ["7"], match_mode: "ALL_TOKENS" },
                ],
                identity_group_identities_count: 1,
              },
            },
            members,
          ],
        });
      });
      await page.goto("/waves/create", {
        waitUntil: "domcontentloaded",
        timeout: 180_000,
      });
      const settings = page.getByRole("button", { name: /^Optional settings/ });
      await expect(settings).toBeVisible({ timeout: 90_000 });
      if ((await settings.getAttribute("aria-expanded")) === "false")
        await settings.click();
      const access = page.getByRole("group", {
        name: "Who can access this wave",
        exact: true,
      });
      await access.getByRole("button", { name: "Choose group" }).click();
      const search = access.getByRole("combobox");
      await search.focus();
      await search.fill("Network");
      await expect(
        access.getByText(/can’t verify current holders/)
      ).toBeVisible();
      await expect(access.getByRole("option")).toHaveCount(1);
      await expect(access.getByRole("option")).toContainText(
        "Network collectors"
      );
      await search.press("ArrowDown");
      await search.press("Enter");
      await expect(
        access.getByRole("button", { name: "Make wave public" })
      ).toBeVisible();
      await expect(
        page.getByText(/Only members of the access group can open/)
      ).toBeVisible();
      await expect(
        page.getByText(/Keep confidential information out/)
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        )
      ).toBe(true);
    });
  });

  test("opens a Network poll draft with fee and public ballot notices", async ({
    page,
  }) => {
    await page.route("**/api/open-graph**", (route) =>
      route.fulfill({ json: {} })
    );
    await page.route(`${GATEWAY}/**`, (route) =>
      route.fulfill({ status: 404, headers: CORS, json: {} })
    );
    await page.goto(`/waves/${WAVE}`, { waitUntil: "domcontentloaded" });
    const showActions = page.getByRole("button", {
      name: /^Show (composer|drop) actions$/,
    });
    const addPoll = page.getByRole("button", { name: "Add poll", exact: true });
    await expect(showActions.or(addPoll).first()).toBeVisible({
      timeout: 90_000,
    });
    if (await showActions.isVisible()) await showActions.click();
    await addPoll.click();
    const draft = page.getByTestId("create-drop-poll");
    await expect(
      draft.getByText(/wallet signature and a 6529 Network fee/)
    ).toBeVisible();
    await expect(
      draft.getByText(/Answers are public on the 6529 Network/)
    ).toBeVisible();
    await draft.getByRole("button", { name: "Remove poll" }).click();
    await expect(draft).toBeHidden();
  });

  /** The gateway reads the test answered, and the page's console errors. */
  let reads = 0;
  let consoleErrors: string[] = [];

  test.afterEach(async ({ page }, testInfo) => {
    const failed = testInfo.status !== testInfo.expectedStatus;
    const kept = failed
      ? await page
          .evaluate(
            (keys) => keys.map((key) => window.localStorage.getItem(key)),
            [STORAGE_KEY, LEASE_KEY]
          )
          .catch(() => "unreadable")
      : null;
    // Every run prints its gateway reads and every console error in full:
    // a request the page's security policy refuses never reaches the
    // routes and shows only here.
    console.log(
      [
        `gateway reads: ${reads}`,
        ...(failed ? [`kept: ${JSON.stringify(kept)}`] : []),
        `console errors (${consoleErrors.length}):`,
        ...consoleErrors,
      ].join("\n")
    );
  });

  test("holds the composer at done until the entry's block is final, and tells a vote back in a block", async ({
    page,
  }) => {
    reads = 0;
    consoleErrors = [];
    page.on("console", (message) => {
      if (message.type() === "error") {
        consoleErrors.push(message.text());
      }
    });
    await page.route("**/api/open-graph**", (route) =>
      route.fulfill({ json: {} })
    );
    // Anything else the page asks the gateway: not found.
    await page.route(`${GATEWAY}/**`, (route) =>
      route.fulfill({ status: 404, headers: CORS, json: {} })
    );
    const now = Date.now();
    const followed = {
      expiresAt: now + 60 * 60 * 1000,
      block: null,
      resultName: null,
      wallet: WALLET,
      seenAt: now,
      lapses: 0,
    };
    // What two writes a block took leave in this browser's storage, put
    // there once: a dev-server reload mustn't bring them back.
    await page.addInitScript(
      ({ key, records }) => {
        if (window.sessionStorage.getItem("chain-in-block-seeded") !== null) {
          return;
        }
        window.sessionStorage.setItem("chain-in-block-seeded", "1");
        window.localStorage.setItem(key, JSON.stringify(records));
      },
      {
        key: STORAGE_KEY,
        records: [
          {
            ...followed,
            txId: ENTRY_TX,
            primaryType: "SubmissionCreate",
            height: 100,
            phase: "in_block",
            scope: WAVE,
            amount: null,
            misses: 0,
          },
          {
            ...followed,
            txId: VOTE_TX,
            primaryType: "VoteSet",
            height: 100,
            // Its block wasn't kept: the next read finds it in a later one.
            phase: "waiting",
            scope: VOTED_DROP,
            amount: 5,
            misses: 2,
          },
        ],
      }
    );
    let blockFinal = false;
    await page.route("**/v1/tx/**", (route) => {
      reads += 1;
      const txId = new URL(route.request().url()).pathname.split("/").pop();
      return route.fulfill({
        headers: CORS,
        json: {
          data: {
            txId,
            status: blockFinal ? "final" : "in_block",
            height: txId === VOTE_TX ? 105 : 100,
          },
          read: {
            at: "finalized",
            finalizedHeight: blockFinal ? 105 : 90,
            headHeight: 110,
            time: now,
          },
        },
      });
    });

    await page.goto(`/waves/${WAVE}`);
    const held = page
      .getByRole("status")
      .filter({ hasText: "Done. Final in a few minutes." });
    await expect(held).toBeVisible();
    // The page reads the gateway every 15 seconds.
    await expect
      .poll(() => reads, {
        message: "the page reads the chain gateway",
        timeout: 40_000,
      })
      .toBeGreaterThan(0);
    // The vote went into a later block: its sender is told it is done.
    await expect(page.getByText("Your vote: Done")).toBeVisible({
      timeout: 40_000,
    });

    blockFinal = true;
    // The next read finds both blocks final.
    await expect(held).toBeHidden({ timeout: 40_000 });
    await expect
      .poll(() =>
        page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
      )
      .toBeNull();
  });
});

test.describe("Profile Curation on the network @auth @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Use only the local profile fixture."
  );
  test.skip(
    process.env["PLAYWRIGHT_CHAIN_IN_BLOCK_SANDBOX"] !== "1",
    "Requires the local post-switch network sandbox."
  );
  test.use({ devRoutes: ["/playwright/curations"] });
  test("choosing an existing Network Wave opens its Curation picker before any assignment", async ({
    page,
  }) => {
    const candidate = `0x${"ab".repeat(32)}`;
    const writes: string[] = [];
    const requests: unknown[] = [];
    await page.route("**/api/profiles/*/wave", (route) => {
      if (route.request().method() === "POST") {
        writes.push(route.request().method());
        requests.push(route.request().postDataJSON());
        return route.fulfill({
          status: 409,
          json: { code: "PROFILE_WAVE_CHANGED", error: "Selection changed" },
        });
      }
      return route.fulfill({
        json: {
          profile_wave_id: writes.length ? WAVE : null,
          profile_curation_id: null,
        },
      });
    });
    const source = {
      id: candidate,
      name: "My Network Wave",
      picture: null,
      visibility: { scope: { group: null } },
      chat: { scope: { group: null } },
      metrics: { drops_count: 2, subscribers_count: 1 },
    };
    await page.route("**/api/waves?**", (route) =>
      route.fulfill({
        json: [source, { ...source, id: WAVE, name: "Older Wave" }],
      })
    );
    await page.route(`**/api/waves/${candidate}/curations`, (route) =>
      route.fulfill({
        json: [
          {
            id: "network-picks",
            name: "My Network picks",
            wave_id: candidate,
            priority_order: 1,
          },
        ],
      })
    );
    await page.goto("/playwright/curations");
    await page
      .getByRole("button", { name: "Use an existing Wave instead" })
      .click();
    await expect(
      page.getByRole("heading", { name: "My Network Wave" })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Older Wave" })).toHaveCount(
      0
    );
    await page.getByRole("button", { name: "Set active", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Choose a Curation" });
    await expect(
      dialog.getByRole("button", { name: "My Network picks" })
    ).toBeVisible();
    expect(writes).toEqual([]);
    await dialog.getByRole("button", { name: "My Network picks" }).click();
    await expect(dialog).toHaveCount(0);
    expect(requests).toEqual([
      {
        wave_id: candidate,
        profile_curation_id: "network-picks",
        expected_profile_wave_id: null,
        expected_profile_curation_id: null,
      },
    ]);
    expect(writes).toEqual(["POST"]);
    await page.getByRole("button", { name: "Set active", exact: true }).click();
    const replacement = page.getByRole("dialog", {
      name: "Replace your profile selection?",
    });
    await expect(
      replacement.getByRole("heading", {
        name: "Replace your profile selection?",
      })
    ).toBeVisible();
    await expect(replacement.getByText(/ending in 000529/)).toBeVisible();
    await replacement.getByRole("button", { name: "Cancel" }).click();
    await expect(replacement).toHaveCount(0);
    expect(writes).toEqual(["POST"]);
  });

  test("opens the profile Curation setup and restores the same signed request after a reload", async ({
    page,
  }) => {
    const writes: string[] = [];
    await page.route(`${GATEWAY}/**`, (route) => {
      if (route.request().method() === "POST")
        writes.push(route.request().url());
      return route.fulfill({ status: 404, headers: CORS, json: {} });
    });
    await page.route("**/api/profiles/*/wave", (route) =>
      route.fulfill({
        json: { profile_wave_id: null, profile_curation_id: null },
      })
    );
    await page.route("**/api/waves?**", (route) => route.fulfill({ json: [] }));
    await page.goto("/playwright/curations");
    const open = page.getByRole("button", {
      name: "Create Curation",
      exact: true,
    });
    await open.click();
    await expect(
      page.getByText(/Each costs a fee in \$fake6529/)
    ).toBeVisible();
    const input = page.getByLabel("Curation name");
    await expect(input).toBeEditable();
    const network = `0x${"0".repeat(60)}6529`;
    const profileId = "00000000-0000-4000-8000-000000000531";
    await page.evaluate(
      ({ key, receipt }) => {
        localStorage.setItem(key, JSON.stringify(receipt));
      },
      {
        key: `profile-curation:v1:${network}:${profileId}`,
        receipt: {
          name: "My saved picks",
          primary: WALLET,
          group: { txId: ENTRY_TX, expiresAt: Date.now() + 60000 },
        },
      }
    );
    await page.reload();
    await open.click();
    await expect(input).toHaveValue("My saved picks");
    await expect(input).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Continue setup" })
    ).toBeVisible();
    expect(writes).toEqual([]);
  });
});
