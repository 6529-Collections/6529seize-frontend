import type { Page } from "@playwright/test";

import {
  assertNoConsoleErrors,
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";

import { installLocalCountryCheck } from "../support/localCountryCheck";

test.beforeEach(async ({ page, baseURL }) => {
  await installLocalCountryCheck(page, baseURL);
});

type ConsoleDiagnostics = {
  consoleErrors: string[];
  pageErrors: string[];
};

const CRITICAL_SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS = [
  /^Error fetching emoji list: Error: Failed to load emoji list(?:\n|$)/,
  /^Analytics SDK: TypeError: Failed to fetch(?:\n|$)/,
  /^Failed to fetch cookie consent status Error: Network request failed\. Please check your connection and try again\. \(https:\/\/api\.6529\.io\/api\/policies\/country-check\)(?:\n|$)/,
];

function attachConsoleDiagnostics(page: Page): ConsoleDiagnostics {
  const diagnostics: ConsoleDiagnostics = {
    consoleErrors: [],
    pageErrors: [],
  };

  page.on("console", (message) => {
    if (message.type() === "error") {
      diagnostics.consoleErrors.push(message.text());
    }
  });

  return diagnostics;
}

async function expectRouteShellHealthy(
  page: Page,
  diagnostics: ConsoleDiagnostics,
  options: { allowedConsoleErrorPatterns?: RegExp[] } = {}
) {
  await expectNoHorizontalOverflow(page);
  assertNoConsoleErrors(diagnostics, {
    allowedConsoleErrorPatterns: [
      ...CRITICAL_SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS,
      ...(options.allowedConsoleErrorPatterns ?? []),
    ],
  });
}

test.describe("Critical read-only route shells @critical-shell @medium @large", () => {
  // The pack's first test opens /emma and then /emma/help on a fresh dev
  // server; compile both before it starts.
  test.use({ devRoutes: ["/emma", "/emma/help"] });

  test("keeps EMMA wallet gate readable and fail-closed", async ({ page }) => {
    const diagnostics = attachConsoleDiagnostics(page);

    await page.goto("/emma", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page, { readySelector: "main h1:visible" });

    await expect(
      page.getByRole("heading", { level: 1, name: "EMMA" }).first()
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Connect Your Wallet" })
    ).toBeVisible();
    await expect(page.getByText("No gas is needed")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Connect wallet", exact: true })
    ).toBeVisible();
    await expect(page.getByText(/Meet EMMA/)).toHaveCount(0);
    const help = page.getByRole("link", { name: "About EMMA" });
    const helpLabel = page.getByText("About EMMA", { exact: true });
    await help.hover();
    await expect(help).not.toBeFocused();
    await expect(helpLabel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(helpLabel).toHaveCount(0);
    await help.focus();
    await expect(help).toBeFocused();
    await expect(helpLabel).toBeVisible();
    await expect(helpLabel).toHaveAttribute("aria-hidden", "true");
    await help.press("Escape");
    await expect(helpLabel).toHaveCount(0);
    await expect(help).toBeFocused();
    await page.getByRole("heading", { name: "Connect Your Wallet" }).hover();
    await help.hover();
    await expect(helpLabel).toBeVisible();
    await helpLabel.hover();
    await expect(helpLabel).toBeVisible();
    await help.press("Enter");
    await waitForRouteReady(page, { readySelector: "#emma-help-title" });
    await expect(page).toHaveURL(/\/emma\/help$/);
    await expect(page).toHaveTitle(/EMMA \| Help/);
    await expect(
      page.getByRole("heading", { level: 1, name: /Meet EMMA/ })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Janus" })).toHaveAttribute(
      "href",
      "https://github.com/6529-Collections/Janus"
    );
    await expect(page.getByText(/Users with TDH </)).toBeVisible();
    await expectRouteShellHealthy(page, diagnostics);
    await page.getByRole("link", { name: "Back to EMMA" }).click();
    await expect(page).toHaveURL(/\/emma$/);
    await expect(page).toHaveTitle(/EMMA \| Tools/);
    await expect(
      page.getByRole("heading", { name: "Connect Your Wallet" })
    ).toBeVisible();
    await expectRouteShellHealthy(page, diagnostics);
  });

  for (const planPath of ["/emma/plans", "/emma/plans/emma-guard-check"]) {
    test(`preserves the signed-out EMMA destination ${planPath}`, async ({
      page,
    }) => {
      const planRequests: string[] = [];
      page.on("request", (request) => {
        if (new URL(request.url()).pathname.startsWith("/allowlists")) {
          planRequests.push(request.url());
        }
      });
      await page.goto(planPath, { waitUntil: "domcontentloaded" });
      await waitForRouteReady(page, { readySelector: "#allowlist-tool h2" });
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === "/emma" &&
          url.searchParams.get("returnTo") === planPath
      );
      await expect(
        page.getByRole("heading", { name: "Connect Your Wallet" })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Create new", exact: true })
      ).toHaveCount(0);
      expect(planRequests).toEqual([]);
      await expectNoHorizontalOverflow(page);
    });
  }

  test("keeps Drop Forge unauthorized users out", async ({ page }) => {
    const diagnostics = attachConsoleDiagnostics(page);

    await page.goto("/drop-forge", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page, { readySelector: "main" });

    await expect(
      page.getByRole("heading", { level: 1, name: "Drop Forge" })
    ).toBeVisible();
    await expect(page.getByText("You have no power here")).toBeVisible({
      timeout: 8000,
    });
    await expectRouteShellHealthy(page, diagnostics);
  });

  test("keeps app wallets in the unsupported desktop state", async ({
    page,
  }) => {
    const diagnostics = attachConsoleDiagnostics(page);

    await page.goto("/tools/app-wallets", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page, { readySelector: "main h1:visible" });

    await expect(
      page.getByRole("heading", { level: 1, name: "App Wallets" })
    ).toBeVisible();
    await expect(
      page.getByText("App Wallets are not supported on this platform")
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "TAKE ME HOME" })
    ).toHaveAttribute("href", "/");
    await expectRouteShellHealthy(page, diagnostics);
  });

  test("keeps reviewbot admin protected without operator auth", async ({
    page,
  }) => {
    const diagnostics = attachConsoleDiagnostics(page);

    await page.goto("/tools/6529bot/admin", {
      waitUntil: "domcontentloaded",
    });
    await waitForRouteReady(page);

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /^(Admin Not Configured|Operator Sign-In Required|Admin Access Restricted)$/,
      })
    ).toBeVisible();
    await expectRouteShellHealthy(page, diagnostics);
  });

  for (const { label, path } of [
    { label: "notifications", path: "/notifications" },
    { label: "messages", path: "/messages" },
  ]) {
    test(`keeps ${label} behind wallet connection`, async ({ page }) => {
      const diagnostics = attachConsoleDiagnostics(page);

      await page.goto(path, { waitUntil: "domcontentloaded" });
      await waitForRouteReady(page, { readySelector: "main h1:visible" });

      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "This content is only available to connected wallets.",
        })
      ).toBeVisible();
      await expect(
        page.getByText("Connect your wallet to continue.")
      ).toBeVisible();
      await expectRouteShellHealthy(page, diagnostics);
    });
  }

  test("keeps the public waves shell mountable", async ({ page }) => {
    const diagnostics = attachConsoleDiagnostics(page);
    // A chunk named by the page (script tag or dynamic-import preload) that the
    // server cannot serve leaves the waves branch stuck on its skeleton.
    const missingNextAssets: string[] = [];
    page.on("response", (response) => {
      const { pathname } = new URL(response.url());
      if (response.status() === 404 && pathname.startsWith("/_next/static/")) {
        missingNextAssets.push(pathname);
      }
    });

    await page.goto("/waves", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page, { readySelector: "#waves-content" });

    await expect(page.locator("#waves-content")).toBeVisible();
    const viewport = page.viewportSize();
    expect(viewport, "Expected a configured browser viewport").not.toBeNull();
    const expectFeedButtonStyle = async () => {
      const feed = page.getByRole("link", {
        name: "Profile Waves Feed",
        exact: true,
      });
      const surface = page
        .getByRole("link", { name: "Profile Waves Feed", exact: true })
        .locator(":scope > span");
      await expect(surface).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(surface).toHaveCSS("box-shadow", "none");
      await expect(surface).toHaveCSS("border-radius", "8px");
      await expect(feed).toHaveCSS("border-top-width", "0px");
      await expect(feed).toHaveCSS(
        "color",
        (page.viewportSize()?.width ?? 0) >= 1024
          ? "rgb(82, 139, 255)"
          : "rgb(206, 207, 212)"
      );
    };
    await expectFeedButtonStyle();
    await expect(
      page
        .getByRole("button", { name: "Create wave", exact: true })
        .getByText("Create wave", { exact: true })
    ).toBeVisible();
    if (viewport !== null && viewport.width >= 1024) {
      await page.setViewportSize({ width: 1023, height: viewport.height });
      await expectFeedButtonStyle();
      await page.setViewportSize(viewport);
    }
    if (viewport !== null && viewport.width < 1024) {
      await expect(
        page.getByRole("region", {
          name: "All recent waves list",
        })
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Profile Waves Feed/ })
      ).toHaveAttribute("href", "/waves?view=profile-feed");
    } else {
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "Latest From Profile Waves",
        })
      ).toBeVisible();
      await expect(
        page.getByText("See what the community is sharing in Profile Waves.")
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: /Profile Waves Feed/ })
      ).toHaveAttribute("href", "/waves");
    }
    expect(
      missingNextAssets,
      "Next.js static assets that returned 404"
    ).toEqual([]);
    await expectRouteShellHealthy(page, diagnostics, {
      // Local feed API health gets separate coverage; keep this allowance
      // route-scoped because Chromium reports the resource 500 without a URL.
      allowedConsoleErrorPatterns: [
        /^Failed to load resource: the server responded with a status of 500 \(Internal Server Error\)$/,
      ],
    });
  });

  test("keeps open data usable", async ({ page }) => {
    const diagnostics = attachConsoleDiagnostics(page);

    await page.goto("/open-data", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "Open Data" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "6529bot Usage" })
    ).toHaveAttribute("href", "/open-data/6529bot");
    await expectRouteShellHealthy(page, diagnostics);
  });

  test("keeps the block finder usable", async ({ page }) => {
    const diagnostics = attachConsoleDiagnostics(page);

    await page.goto("/tools/block-finder", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page, { readySelector: "main h1:visible" });
    await expect(
      page.getByRole("heading", { level: 1, name: "Block Finder" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Submit" })).toBeDisabled();
    const main = page.getByRole("main");
    const trigger = main.getByRole("button", { name: "Select window length" });
    await expect(trigger).toBeVisible();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const listbox = main.getByRole("listbox");
    await expect(listbox).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(listbox).toBeHidden();
    await expect(trigger).toHaveText("1 minute");
    const blockNumber = main.getByRole("textbox", {
      name: "Block number includes",
    });
    await expect(blockNumber).toBeEnabled();

    await expect(trigger).toBeFocused();
    await trigger.press("Space");
    await expect(
      listbox.getByRole("option", { name: "1 minute", selected: true })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(listbox).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveText("1 minute");
    await expectRouteShellHealthy(page, diagnostics);
  });
});
