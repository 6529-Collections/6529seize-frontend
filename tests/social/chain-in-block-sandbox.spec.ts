import { expect, test } from "../testHelpers";
import { useLocalSandboxMutationGuard } from "../support/localSandbox";

const WAVE = "00000000-0000-4000-8000-000000000529";
const TX = `0x${"7e".repeat(32)}`;
const STORAGE_KEY = "6529.chainWaves.inBlock.v1";
const LEASE_KEY = "6529.chainWaves.inBlock.lease.v1";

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

  test("shows done with the note while its block isn't final, then clears it", async ({
    page,
  }) => {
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
          seenAt: now,
          misses: 0,
          lapses: 0,
        },
      }
    );
    let blockFinal = false;
    let reads = 0;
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
    /** What the page keeps about the write, for a failure's report. */
    const kept = () =>
      page.evaluate(
        (keys) => keys.map((key) => window.localStorage.getItem(key)),
        [STORAGE_KEY, LEASE_KEY]
      );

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
    const readsBefore = reads;
    try {
      // The next read finds its block final.
      await expect(held).toBeHidden({ timeout: 40_000 });
    } catch (error) {
      await test.info().attach("in-block-state.json", {
        body: JSON.stringify(
          { readsBefore, readsAfter: reads, kept: await kept() },
          null,
          2
        ),
        contentType: "application/json",
      });
      throw error;
    }
    await expect
      .poll(() =>
        page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
      )
      .toBeNull();
  });
});
