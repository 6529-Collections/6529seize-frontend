import type { Page } from "@playwright/test";

/**
 * Answers AppKit's hosted reads locally: its wallet list (empty, so only
 * injected EIP-6963 wallets are listed), its feature config and the
 * project's plan limits. Register before AppKit loads.
 */
export async function routeAppKitHostedReads(
  page: Pick<Page, "route">
): Promise<void> {
  await page.route("https://api.web3modal.org/getWallets?*", (route) =>
    route.fulfill({ json: { data: [], count: 0 } })
  );
  await page.route("https://api.web3modal.org/appkit/v1/config?*", (route) =>
    route.fulfill({ json: { features: [] } })
  );
  await page.route(
    "https://api.web3modal.org/appkit/v1/project-limits?*",
    (route) =>
      route.fulfill({
        json: {
          planLimits: {
            tier: "starter",
            isAboveMauLimit: false,
            isAboveRpcLimit: false,
          },
        },
      })
  );
}
