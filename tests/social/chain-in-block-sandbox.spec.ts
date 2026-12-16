import { expect, test } from "../testHelpers";
import { useLocalSandboxMutationGuard } from "../support/localSandbox";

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
