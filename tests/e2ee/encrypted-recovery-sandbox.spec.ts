import { expect, test } from "../testHelpers";
import {
  closeE2eeUsers,
  openE2eeUser,
  resetE2eeSandbox,
  type E2eeUserSession,
  E2EE_SYNC_TIMEOUT_MS,
} from "../support/e2ee/e2eeSandboxSession";
import {
  conversationListRow,
  enroll,
  ENCRYPTED_ROUTE,
  sendMessage,
  startChat,
} from "../support/e2ee/e2eeUi";
import { installSurfaceSimulation } from "../support/surfaceSimulation";

test.describe("Encrypted inbox recovery @medium @local-only @e2ee", () => {
  test.describe.configure({ timeout: 180_000 });
  const localSandbox =
    process.env["PLAYWRIGHT_E2EE_SANDBOX"] === "1" &&
    process.env["PLAYWRIGHT_ENV"] === "local";
  test.skip(!localSandbox, "Local sandbox only"); // NOSONAR: synthetic API only.
  let sessions: E2eeUserSession[] = [];
  test.afterEach(async () => {
    const open = sessions;
    sessions = [];
    await closeE2eeUsers(open);
  });

  for (const platform of ["ios", "android"] as const) {
    test(`${platform} inbox catches up on native resume without navigation or a push`, async ({
      browser,
      baseURL,
    }, testInfo) => {
      test.skip(
        // NOSONAR -- Native bridge scenarios run in the mobile viewport.
        testInfo.project.name !== "web-mobile-chromium",
        "Uses the simulated native bridge and mobile viewport."
      );
      const users = await resetE2eeSandbox(baseURL);
      const alice = await openE2eeUser(browser, testInfo, baseURL, users.alice);
      const bob = await openE2eeUser(browser, testInfo, baseURL, users.bob);
      sessions = [alice, bob];
      await installSurfaceSimulation(
        bob.context,
        `capacitor-${platform}-sim`,
        baseURL
      );
      await bob.context.route("https://rpc.walletconnect.org/**", (route) =>
        route.fulfill({
          status: 400,
          json: { error: "Fixture RPC unavailable" },
        })
      );
      // install() keeps time advancing; pauseAt() below holds engine polling.
      await bob.page.clock.install();
      await enroll(alice);
      await enroll(bob, { app: true });
      await startChat(alice, ["bob"], { kind: "dm" });
      await sendMessage(alice.page, "Before backgrounding");
      const row = conversationListRow(bob.page, "alice");
      await expect(row).toContainText("Before backgrounding", {
        timeout: E2EE_SYNC_TIMEOUT_MS,
      });
      await expect(bob.page).toHaveURL(new RegExp(`${ENCRYPTED_ROUTE}$`, "u"));

      // Hold the 30-second fallback poll during backgrounding. Resume real
      // timers afterward: recovery must finish within ten seconds, before
      // that poll can fire. Install the clock before any engine timers exist.
      await bob.page.clock.pauseAt(new Date(Date.now() + 1_000));
      expect(await bob.page.evaluate(() => document.visibilityState)).toBe(
        "visible"
      );
      const dispatchActivity = async (isActive: boolean) => {
        const delivered = await bob.page.evaluate((active) => {
          const event = new CustomEvent("playwright:appStateChange", {
            detail: { isActive: active },
            cancelable: true,
          });
          globalThis.dispatchEvent(event);
          return event.defaultPrevented;
        }, isActive);
        expect(
          delivered,
          "Native app activity listener receives the event"
        ).toBe(true);
      };
      await dispatchActivity(false);
      await sendMessage(alice.page, "Arrived while the phone was inactive");
      await expect(row).not.toContainText(
        "Arrived while the phone was inactive"
      );
      const catchUp = bob.page.waitForRequest(
        (request) =>
          request.method() === "GET" &&
          /\/e2ee\/devices\/[^/]+\/groups$/u.test(
            new URL(request.url()).pathname
          ),
        { timeout: 10_000 }
      );
      await dispatchActivity(true);
      await bob.page.clock.resume();
      await catchUp;
      await expect(row).toContainText("Arrived while the phone was inactive", {
        timeout: 10_000,
      });
      await expect(bob.page).toHaveURL(new RegExp(`${ENCRYPTED_ROUTE}$`, "u"));
    });
  }
});
