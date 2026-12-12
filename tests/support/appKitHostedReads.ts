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

/** AppKit's image id for its WalletConnect connector (PresetsUtil). */
const WALLET_CONNECT_IMAGE_ID = "ef1a1fcf-7fe8-4d69-bd6d-fda1345b4400";

/**
 * Made up: a plain square, no one's logo, in place of the WalletConnect
 * row's image in AppKit's connect modal.
 */
const WALLET_CONNECT_IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#4b5563"/></svg>';

/**
 * Answers AppKit's request for the WalletConnect connector's image
 * locally, and only that request. Without an image the modal's
 * WalletConnect row draws a fallback icon with an empty width and height,
 * which the browser reports as console errors; with one it draws the row
 * as it does when AppKit's image host answers. Register before AppKit
 * loads.
 */
export async function routeAppKitWalletConnectImage(
  page: Pick<Page, "route">
): Promise<void> {
  await page.route(
    `https://api.web3modal.org/public/getAssetImage/${WALLET_CONNECT_IMAGE_ID}?*`,
    (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        headers: { "access-control-allow-origin": "*" },
        body: WALLET_CONNECT_IMAGE,
      })
  );
}
