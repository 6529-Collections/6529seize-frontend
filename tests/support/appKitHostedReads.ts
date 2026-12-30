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

/**
 * AppKit's image ids for its WalletConnect and Browser Wallet (injected)
 * connectors (PresetsUtil).
 */
const CONNECTOR_IMAGE_IDS = [
  "ef1a1fcf-7fe8-4d69-bd6d-fda1345b4400",
  "07ba87ed-43aa-4adf-4540-9e6a2b9cae00",
] as const;

/**
 * Made up: a plain square, no one's logo, in place of the connector rows'
 * images in AppKit's connect modal.
 */
const CONNECTOR_IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#4b5563"/></svg>';

/**
 * Answers AppKit's requests for its WalletConnect and Browser Wallet
 * connector images locally, and only those requests. Without an image a
 * connector's row in the modal draws a fallback icon with an empty width
 * and height, which the browser reports as console errors; with one it
 * draws the row as it does when AppKit's image host answers. Register
 * before AppKit loads.
 */
export async function routeAppKitConnectorImages(
  page: Pick<Page, "route">
): Promise<void> {
  for (const id of CONNECTOR_IMAGE_IDS) {
    await page.route(
      `https://api.web3modal.org/public/getAssetImage/${id}?*`,
      (route) =>
        route.fulfill({
          contentType: "image/svg+xml",
          headers: { "access-control-allow-origin": "*" },
          body: CONNECTOR_IMAGE,
        })
    );
  }
}
