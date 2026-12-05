import { expect, test } from "../testHelpers";
import { useLocalSandboxMutationGuard } from "../support/localSandbox";

const WAVE = "00000000-0000-4000-8000-000000000529";
const TX = `0x${"7e".repeat(32)}`;
const STORAGE_KEY = "6529.chainWaves.inBlock.v1";
const LEASE_KEY = "6529.chainWaves.inBlock.lease.v1";
/** The sandbox's connected wallet, which signed the entry. */
const WALLET = (
  process.env["DEV_MODE_WALLET_ADDRESS"] ??
  "0x0000000000000000000000000000000000000529"
).toLowerCase();

/**
 * A waves entry a block took is held in this browser until its block is
 * final: a composer opened on its wave says "Done. Final in a few
 * minutes." and, once the chain gateway calls its block final, says
 * nothing more. The gateway is answered here, in the browser.
 */
test.describe("Waves entry in a block @auth @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "The in-block checks use the isolated local mock API."
  );
  test.skip(
    process.env["PLAYWRIGHT_CHAIN_IN_BLOCK_SANDBOX"] !== "1",
    "The in-block checks need the sandbox built with a chain gateway address."
  );

  /** The gateway reads the test answered, and the page's console errors. */
  let reads = 0;
  let consoleErrors: string[] = [];

  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status === testInfo.expectedStatus) {
      return;
    }
    const kept = await page
      .evaluate(
        (keys) => keys.map((key) => window.localStorage.getItem(key)),
        [STORAGE_KEY, LEASE_KEY]
      )
      .catch(() => "unreadable");
    // Every console error in full: a request the page's security policy
    // refuses never reaches the routes and shows only here.
    console.log(
      [
        `gateway reads: ${reads}`,
        `kept: ${JSON.stringify(kept)}`,
        `console errors (${consoleErrors.length}):`,
        ...consoleErrors,
      ].join("\n")
    );
  });

  test("shows done with the note while its block isn't final, then clears it", async ({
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
    const now = Date.now();
    // The record a write a block took leaves in this browser's storage,
    // put there once: a dev-server reload mustn't bring it back.
    await page.addInitScript(
      ({ key, record }) => {
        if (window.sessionStorage.getItem("chain-in-block-seeded") !== null) {
          return;
        }
        window.sessionStorage.setItem("chain-in-block-seeded", "1");
        window.localStorage.setItem(key, JSON.stringify([record]));
      },
      {
        key: STORAGE_KEY,
        record: {
          txId: TX,
          primaryType: "SubmissionCreate",
          expiresAt: now + 60 * 60 * 1000,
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
    let blockFinal = false;
    // The gateway is another origin: its answers carry the CORS header a
    // browser reads them by.
    await page.route("**/v1/tx/**", (route) => {
      reads += 1;
      return route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: {
          data: {
            txId: TX,
            status: blockFinal ? "final" : "in_block",
            height: 100,
          },
          read: {
            at: "finalized",
            finalizedHeight: blockFinal ? 100 : 90,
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

    blockFinal = true;
    // The next read finds its block final.
    await expect(held).toBeHidden({ timeout: 40_000 });
    await expect
      .poll(() =>
        page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
      )
      .toBeNull();
  });
});
