import type { Page } from "@playwright/test";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
import {
  getSandboxApiOrigin,
  hideNextDevOverlay,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

const WALLET = "0x0000000000000000000000000000000000000529";
const OWNER = {
  id: "00000000-0000-4000-8000-000000000531",
  handle: "playwright",
  pfp: null,
};
const PEER = {
  id: "proxy-peer",
  handle: "collector_with_a_long_profile_handle",
  pfp: null,
};
const START = Date.UTC(2026, 10, 28);

function action(
  id: string,
  actionType: ApiProfileProxyActionType,
  overrides: Partial<ApiProfileProxyAction> = {}
): ApiProfileProxyAction {
  return {
    id,
    proxy_id: "proxy-layout-fixture",
    action_type: actionType,
    credit_amount: 123456789,
    credit_spent: 12345678,
    start_time: START,
    end_time: null,
    created_at: START,
    accepted_at: null,
    rejected_at: null,
    revoked_at: null,
    is_active: true,
    ...overrides,
  };
}

const PROXIES = [
  {
    id: "received",
    created_by: PEER,
    granted_to: OWNER,
    created_at: START,
    actions: [
      action("pending", ApiProfileProxyActionType.AllocateRep),
      action("accepted", ApiProfileProxyActionType.AllocateCic, {
        accepted_at: START,
      }),
      action("rejected", ApiProfileProxyActionType.ReadWave, {
        rejected_at: START,
      }),
    ],
  },
  {
    id: "granted",
    created_by: OWNER,
    granted_to: PEER,
    created_at: START,
    actions: [
      action("granted", ApiProfileProxyActionType.AllocateRep, {
        accepted_at: START,
      }),
      action("revoked", ApiProfileProxyActionType.AllocateCic, {
        accepted_at: START,
        revoked_at: START,
      }),
      action("no-credit", ApiProfileProxyActionType.CreateDropToWave, {
        accepted_at: START,
      }),
    ],
  },
];

async function seedOwner(page: Page) {
  const jwt = [
    Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url"),
    Buffer.from(JSON.stringify({ sub: WALLET, exp: 2000000000 })).toString(
      "base64url"
    ),
    "",
  ].join(".");
  await page.addInitScript(
    ({ address, token, profile }) => {
      document.cookie = "essential-cookies-consent=true; path=/";
      document.cookie = "performance-cookies-consent=false; path=/";
      localStorage.setItem("6529-wallet-active-address", address);
      localStorage.setItem(
        "6529-wallet-accounts",
        JSON.stringify([
          {
            address,
            jwt: token,
            role: null,
            refreshToken: null,
            authSessionVersion: "v2",
            profileId: profile.id,
            profileHandle: profile.handle,
          },
        ])
      );
    },
    { address: WALLET, token: jwt, profile: OWNER }
  );
}

test.describe("Proxy list layout @auth @medium @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Proxy layout requires the isolated mock API."
  );

  test.beforeEach(async ({ page, baseURL, context }) => {
    await hideNextDevOverlay(context);
    await seedOwner(page);
    await page.route(
      `${getSandboxApiOrigin(baseURL)}/api/profiles/*/proxies/`,
      (route) => route.fulfill({ json: PROXIES })
    );
  });

  test("keeps names, actions, statuses and details readable at every width", async ({
    page,
  }, testInfo) => {
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const main = page.getByRole("main");
    const rows = page.getByRole("main").locator("[data-proxy-action-row]");
    await expect(rows).toHaveCount(6);
    const filters = page.getByRole("tablist", { name: "Proxy Type" });
    for (const width of [390, 430, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 1100 });
      await expectNoHorizontalOverflow(page);
      await expect(
        main.getByText("Profiles that let you act for them", { exact: true })
      ).toBeVisible();
      await expect(
        main.getByText("Profiles you let act for you", { exact: true })
      ).toBeVisible();
      const pending = rows.filter({
        has: page.getByText("Pending", { exact: true }),
      });
      const reject = pending.getByRole("button", {
        name: "Reject",
        exact: true,
      });
      const accept = pending.getByRole("button", {
        name: "Accept",
        exact: true,
      });
      await expect(accept).toHaveCSS("height", "36px");
      await expect(accept).toHaveCSS("font-size", "14px");
      await expect(accept).toHaveCSS("background-color", "rgb(5, 150, 105)");
      await expect(reject).toHaveCSS("font-size", "14px");
      await expect(reject).toHaveCSS("color", "rgb(249, 112, 102)");
      await expect(reject).toHaveCSS(
        "background-color",
        "rgba(249, 112, 102, 0.1)"
      );
      const rejectBox = (await reject.boundingBox())!;
      const acceptBox = (await accept.boundingBox())!;
      expect(rejectBox.x + rejectBox.width).toBeLessThan(acceptBox.x);
      expect(rejectBox.y).toBe(acceptBox.y);
      await expect(pending.getByText("Pending", { exact: true })).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
      for (const label of ["Granted", "Accepted"]) {
        const status = rows.getByText(label, { exact: true }).first();
        await expect(status).toHaveCSS("color", "rgb(60, 203, 127)");
        await expect(status).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      }
      for (const row of await rows.all()) {
        expect(
          await row.evaluate(
            (element) => element.scrollWidth <= element.clientWidth
          )
        ).toBe(true);
      }
      if (width < 768) {
        const tabs = await filters.getByRole("tab").all();
        for (const tab of tabs) {
          await expect(tab).toHaveCSS("height", "32px");
        }
        const widths = await Promise.all(
          tabs.map((tab) =>
            tab.evaluate((element) => element.getBoundingClientRect().width)
          )
        );
        expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1);
      }
      await page.screenshot({
        path: testInfo.outputPath(`proxy-${width}.png`),
        fullPage: true,
      });
    }
    await filters.getByRole("tab", { name: "Received", exact: true }).click();
    await expect(rows).toHaveCount(3);
    await expect(
      main.getByText("Granted proxies", { exact: true })
    ).toHaveCount(0);
    await filters
      .getByRole("tab", { name: "Received", exact: true })
      .press("ArrowRight");
    await expect(
      filters.getByRole("tab", { name: "Granted", exact: true })
    ).toBeFocused();
    await expect(rows).toHaveCount(3);
    await expect(
      main.getByRole("button", { name: "Restore", exact: true })
    ).toBeVisible();
    const noCredit = rows.filter({ hasText: "Create Drop To Wave" });
    await expect(noCredit.getByText("Credit:", { exact: true })).toHaveCount(0);
    await expect(noCredit.getByText("Spent:", { exact: true })).toHaveCount(0);
    await expect(noCredit.getByText("Start:", { exact: true })).toBeVisible();
    await expect(noCredit.getByText("Not set", { exact: true })).toBeVisible();
  });

  test("keeps Reject and Revoke rose on hover and focus", async ({ page }) => {
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const main = page.getByRole("main");
    for (const name of ["Reject", "Revoke"]) {
      const button = main.getByRole("button", { name, exact: true }).first();
      await expect(button).toHaveCSS("color", "rgb(249, 112, 102)");
      await button.hover();
      await expect(button).toHaveCSS("color", "rgb(249, 112, 102)");
      await page.keyboard.press("Tab");
      await button.focus();
      await expect(button).toBeFocused();
      await expect(button).toHaveCSS("color", "rgb(249, 112, 102)");
    }
  });

  test("opens and cancels both editors inside the relationship card", async ({
    page,
  }) => {
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const main = page.getByRole("main");
    await page.getByRole("tab", { name: "Granted", exact: true }).click();
    await main
      .getByRole("button", { name: "Edit credit", exact: true })
      .first()
      .click();
    const credit = main.getByPlaceholder("Credit Amount", { exact: true });
    await expect(credit).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await main.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(credit).toHaveCount(0);
    await main
      .getByRole("button", { name: "Edit end time", exact: true })
      .first()
      .click();
    await expect(
      main.getByRole("switch", { name: "No end time", exact: true })
    ).toBeVisible();
    await main
      .getByRole("switch", { name: "No end time", exact: true })
      .click();
    await expect(main.getByPlaceholder("Time", { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await main.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(
      main.getByRole("button", { name: "Edit end time", exact: true })
    ).toHaveCount(3);
    await expect(
      main.getByText("collector_with_a_long_profile_handle", { exact: true })
    ).toBeVisible();
  });
});
