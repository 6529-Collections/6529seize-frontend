import { expect, test } from "../testHelpers";
import { useLocalSandboxMutationGuard } from "../support/localSandbox";

const WAVE = "00000000-0000-4000-8000-000000000529";
const TX = `0x${"7e".repeat(32)}`;
const STORAGE_KEY = "6529.chainWaves.inBlock.v1";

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
    // The record a write a block took leaves in this browser's storage.
    await page.addInitScript(
      ({ key, record }) => {
        if (window.localStorage.getItem(key) === null) {
          window.localStorage.setItem(key, JSON.stringify([record]));
        }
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
    // The gateway is another origin: its answers carry the CORS header a
    // browser reads them by.
    await page.route("**/v1/tx/**", (route) =>
      route.fulfill({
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
      })
    );

    await page.goto(`/waves/${WAVE}`);
    const held = page
      .getByRole("status")
      .filter({ hasText: "Done. Final in a few minutes." });
    await expect(held).toBeVisible();

    blockFinal = true;
    // The next read, every 15 seconds, finds its block final.
    await expect(held).toBeHidden({ timeout: 40_000 });
    await expect
      .poll(() =>
        page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)
      )
      .toBeNull();
  });
});
