import fs from "node:fs";
import path from "node:path";

import type { BrowserContext, Page } from "@playwright/test";

import { expect, expectNoHorizontalOverflow } from "../testHelpers";
import { routeAppKitHostedReads } from "./appKitHostedReads";
import { hideNextDevOverlay } from "./localSandbox";
import {
  installScriptedWallet,
  SCRIPTED_WALLET_NAME,
  SCRIPTED_WALLET_RDNS,
  ScriptedWalletKey,
  type InstalledScriptedWallet,
} from "./scriptedWallet";
import {
  answerTxGateway,
  txGatewayState,
  type TxGatewayState,
} from "./transactionsGateway";

/**
 * What the Transactions sandbox specs share: the two widths, a signed-in
 * scripted wallet on the made-up chain gateway (transactionsGateway.ts)
 * with every other host blocked, Connect wallet, the pictures saved to
 * TX_RENDER_DIR, and the checks every screen gets.
 */

const RENDER_DIR = process.env["TX_RENDER_DIR"] ?? null;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
export const UI_TIMEOUT = 30_000;

export const WIDTHS = [
  {
    name: "1440",
    viewport: { width: 1440, height: 900 },
    mobile: false,
    scale: 1,
  },
  {
    name: "390",
    viewport: { width: 390, height: 844 },
    mobile: true,
    scale: 3,
  },
] as const;

const jwtFor = (wallet: string) =>
  [
    Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
      "base64url"
    ),
    Buffer.from(
      JSON.stringify({
        sub: wallet,
        role: "",
        iat: 1760000000,
        exp: 2000000000,
      })
    ).toString("base64url"),
    "",
  ].join(".");

export interface Setup {
  readonly wallet: InstalledScriptedWallet;
  readonly state: TxGatewayState;
  readonly me: string;
  readonly outside: Set<string>;
}

/**
 * A fresh throwaway wallet, signed in through the sandbox's per-browser dev
 * wallet and installed as an injected wallet; the gateway answered here;
 * every other host blocked.
 */
export async function setUp(
  page: Page,
  context: BrowserContext
): Promise<Setup> {
  const key = ScriptedWalletKey.random();
  const me = key.address.toLowerCase();
  const wallet = await installScriptedWallet(context, key);
  const state = txGatewayState(me);
  const outside = new Set<string>();
  await page.route("**/*", async (route) => {
    const host = new URL(route.request().url()).hostname;
    if (LOCAL_HOSTS.has(host)) {
      await route.fallback();
      return;
    }
    outside.add(host);
    await route.abort("blockedbyclient");
  });
  await routeAppKitHostedReads(page);
  await answerTxGateway(page, state);
  await page.route("**/api/open-graph**", (route) =>
    route.fulfill({ json: {} })
  );
  await hideNextDevOverlay(context);
  await context.addInitScript(
    ({ address, jwt }) => {
      // about:blank, between two request links, has no cookies or storage.
      if (!location.protocol.startsWith("http")) {
        return;
      }
      document.cookie = "essential-cookies-consent=true; path=/";
      document.cookie = "performance-cookies-consent=false; path=/";
      localStorage.setItem("6529-dev-auth-test-wallet", address);
      localStorage.setItem("6529-dev-auth-test-jwt", jwt);
    },
    { address: me, jwt: jwtFor(me) }
  );
  return { wallet, state, me, outside };
}

/** Connects the scripted wallet through the page's own Connect wallet. */
export async function connect(page: Page) {
  const line = page.getByRole("main").locator("[data-connect-line]");
  await expect(line).toBeVisible({ timeout: UI_TIMEOUT });
  const option = page
    .getByTestId(`wallet-selector-${SCRIPTED_WALLET_RDNS}`)
    .or(page.getByRole("button", { name: SCRIPTED_WALLET_NAME }))
    .first();
  // The first click loads the wallet stack: click again only while the
  // modal is still absent.
  await expect(async () => {
    if (!(await option.isVisible())) {
      await line
        .getByRole("button", { name: "Connect wallet" })
        .click({ timeout: 10_000 });
    }
    await expect(option).toBeVisible({ timeout: 20_000 });
  }, "the wallet modal did not list the scripted wallet").toPass({
    timeout: 180_000,
    intervals: [1_000],
  });
  await option.click();
  await expect(line).toHaveCount(0, { timeout: UI_TIMEOUT });
}

export async function render(
  page: Page,
  width: string,
  name: string,
  caption: string
) {
  if (RENDER_DIR === null) {
    return;
  }
  fs.mkdirSync(RENDER_DIR, { recursive: true });
  // Let images and the QR code finish before the picture.
  await page
    .waitForLoadState("networkidle", { timeout: 10_000 })
    .catch(() => {});
  const file = `${name}-${width}.png`;
  const first = `${name}-${width}-first.png`;
  await page.screenshot({ path: path.join(RENDER_DIR, file), fullPage: true });
  await page.screenshot({ path: path.join(RENDER_DIR, first) });
  fs.appendFileSync(
    path.join(RENDER_DIR, "INDEX.txt"),
    `${file}: ${caption}\n${first}: Its first screen.\n`
  );
}

export async function checkPage(page: Page, setup: Setup, width: number) {
  await expectNoHorizontalOverflow(page);
  expect(await page.evaluate(() => window.innerWidth)).toBe(width);
  expect(
    [...setup.outside].filter(
      (host) =>
        !host.includes("walletconnect") &&
        !host.includes("web3modal") &&
        !host.includes("coinbase") &&
        !host.includes("google")
    )
  ).toEqual([]);
}
