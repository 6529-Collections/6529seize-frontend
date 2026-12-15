import fs from "node:fs";
import path from "node:path";

import type { BrowserContext, Page } from "@playwright/test";

import { routeAppKitHostedReads } from "../support/appKitHostedReads";
import {
  hideNextDevOverlay,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";
import {
  installScriptedWallet,
  SCRIPTED_WALLET_NAME,
  SCRIPTED_WALLET_RDNS,
  ScriptedWalletKey,
} from "../support/scriptedWallet";
import {
  answerTxGateway,
  HELD_TOKENS,
  txGatewayState,
  WORKS,
  type TxGatewayState,
} from "../support/transactionsGateway";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";

/**
 * The burn screens, /transactions/do/burn-tokens and burn-nfts, on the
 * Transactions sandbox's made-up chain gateway (support/
 * transactionsGateway.ts): the signed-in wallet holds three tokens
 * identities made and NFTs of three works. Each screen is filled in, shown
 * refusing more than the wallet holds in the record's own words, and
 * taken to the review before signing, where the page has checked the
 * node's draft whole. Before Sign, the page names what the burn destroys,
 * by its whole ID, and shows the record's own sentence. Nothing is signed.
 * Every request to another host is blocked.
 *
 * With TX_RENDER_DIR set, each of those states is saved at 1440 and 390
 * CSS pixels (390 at device scale 3), whole and its first screen, with one
 * caption a file in INDEX.txt.
 */

useLocalSandboxMutationGuard(
  test,
  "PLAYWRIGHT_AUTH_SANDBOX",
  "The burn screens run against the local sandbox only."
);
test.skip(
  process.env["PLAYWRIGHT_TRANSACTIONS_SANDBOX"] !== "1",
  "The burn screens need the sandbox built with the Transactions page on."
);

const RENDER_DIR = process.env["TX_RENDER_DIR"] ?? null;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const UI_TIMEOUT = 30_000;

const WIDTHS = [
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

interface Setup {
  readonly state: TxGatewayState;
  readonly outside: Set<string>;
  /** The holdings reads the page made, by their query. */
  readonly holdingsReads: URLSearchParams[];
}

/**
 * A fresh throwaway wallet, signed in through the sandbox's per-browser dev
 * wallet and installed as an injected wallet; the gateway answered here;
 * every other host blocked.
 */
async function setUp(page: Page, context: BrowserContext): Promise<Setup> {
  const key = ScriptedWalletKey.random();
  const me = key.address.toLowerCase();
  await installScriptedWallet(context, key);
  const state = txGatewayState(me);
  const outside = new Set<string>();
  const holdingsReads: URLSearchParams[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/v1/holdings/by-wallet/")) {
      holdingsReads.push(url.searchParams);
    }
  });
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
  return { state, outside, holdingsReads };
}

/** Connects the scripted wallet through the page's own Connect wallet. */
async function connect(page: Page) {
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

async function render(
  page: Page,
  width: string,
  name: string,
  caption: string
) {
  if (RENDER_DIR === null) {
    return;
  }
  fs.mkdirSync(RENDER_DIR, { recursive: true });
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

async function checkPage(page: Page, setup: Setup, width: number) {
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

/** The last draft request the page sent, and its body. */
function lastDraft(state: TxGatewayState) {
  const draft = state.drafts.at(-1) ?? {};
  return {
    draft,
    body: (draft["body"] ?? {}) as Record<string, unknown>,
  };
}

for (const width of WIDTHS) {
  test.describe(`Burn screens @auth @local-only at ${width.name}`, () => {
    test.use({
      viewport: width.viewport,
      isMobile: width.mobile,
      hasTouch: width.mobile,
      deviceScaleFactor: width.scale,
      devRoutes: ["/transactions/do/burn-tokens", "/transactions/do/burn-nfts"],
    });

    test("burn NFTs: a class to pick, more than is free refused, then the review", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      // Two holding records a page, so the wallet's NFTs take two pages.
      setup.state.holdingsScan = 2;
      await page.goto("/transactions/do/burn-nfts", { timeout: 240_000 });
      const main = page.getByRole("main");
      await expect(
        main.getByRole("heading", { name: "Burn an NFT", level: 1 })
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await connect(page);

      // The classes with units to burn, by work and then class: the
      // listed work's class, all of it in a listing, isn't one of them.
      const classes = main.getByRole("radio");
      await expect(classes).toHaveCount(3, { timeout: UI_TIMEOUT });
      const lantern1 = main.getByRole("radio", {
        name: /^5 of class 1 of work 0x2f6d…a3c8/,
      });
      const lantern2 = main.getByRole("radio", {
        name: /^4 of class 2 of work 0x2f6d…a3c8/,
      });
      const numbered = main.getByRole("radio", {
        name: /^2 numbered NFTs of class 1 of work 0x7c3b…91e4/,
      });
      await expect(lantern1).toBeEnabled();
      await expect(lantern2).toBeEnabled();
      await expect(numbered).toBeDisabled();
      await expect(
        main.getByText(
          "Each of these NFTs has its own number, and burning numbered NFTs isn't possible here yet."
        )
      ).toBeVisible();
      // The second page was asked for where the first one stopped.
      expect(setup.holdingsReads.length).toBeGreaterThanOrEqual(2);
      expect(
        setup.holdingsReads.some((query) =>
          (query.get("after") ?? "").startsWith(
            `0x1704${WORKS.lantern.slice(2)}02`
          )
        )
      ).toBe(true);

      const quantity = page
        .getByRole("main")
        .locator('[data-field="quantity"] input');
      await lantern2.check();
      await quantity.fill("2");
      const fee = page.getByRole("main").locator("[data-fee]").first();
      await expect(fee).toBeVisible({ timeout: UI_TIMEOUT });
      const go = main.getByRole("button", { name: "Continue" });
      await expect(go).toBeEnabled({ timeout: UI_TIMEOUT });
      // What the burn destroys, the work by its whole ID, kept through the
      // review.
      const burns = main.getByText(
        `This burns 2 NFTs of class 2 of work ${WORKS.lantern}.`
      );
      await expect(burns).toBeVisible();
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "burn-nfts-form",
        "Burn an NFT, filled in: the classes this wallet holds, a numbered class shown but not offered, 2 of the lantern work's class 2, and the fee."
      );

      // 4 of class 2 are free: the other 3 are in a listing.
      await quantity.fill("5");
      await expect(
        main.getByText(
          "The wallet doesn't hold that many of these NFTs free to burn. NFTs listed for sale can't be burned until their listing is cancelled."
        )
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await expect(go).toBeDisabled();
      await expect(main.getByText(/^This burns /)).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "burn-nfts-refused",
        "Burn an NFT, 5 asked of a class with 4 free: refused in the record's words before anything is drafted."
      );

      await quantity.fill("2");
      await expect(go).toBeEnabled({ timeout: UI_TIMEOUT });
      await go.click();
      const review = page.getByRole("main").locator("[data-do-review]");
      await expect(review).toBeVisible({ timeout: UI_TIMEOUT });
      const { draft, body } = lastDraft(setup.state);
      expect(draft["opType"]).toBe("NFT_BURN");
      expect(String(body["workId"])).toBe(WORKS.lantern);
      expect(Number(body["classIndex"])).toBe(2);
      expect(String(body["serial"])).toBe("0");
      expect(String(body["quantity"])).toBe("2");
      // Before signing: the burn's line, and the record's own sentence.
      await expect(burns).toBeVisible();
      await expect(
        review.getByText("burn 2 NFTs of class 2 of work 0x2f6d…a3c8")
      ).toBeVisible();
      const sign = review.getByRole("button", { name: "Sign and send" });
      await expect(sign).toBeDisabled();
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "burn-nfts-review",
        "Burn an NFT, the review: what the wallet signs, read from the checked draft, the fee, and the tick before Sign and send."
      );
      await review
        .getByLabel(
          "I understand that burned NFTs are gone for good. Nobody can get them back."
        )
        .check();
      await expect(sign).toBeEnabled();
      expect(setup.state.submits).toEqual([]);
    });

    test("burn a token: a token to pick, more than the wallet holds refused, then the review", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      await page.goto("/transactions/do/burn-tokens", { timeout: 240_000 });
      const main = page.getByRole("main");
      await expect(
        main.getByRole("heading", { name: "Burn a token", level: 1 })
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await connect(page);

      // Each token by symbol; TIDE has decimal places, so it is shown but
      // not offered.
      await expect(main.getByRole("radio")).toHaveCount(3, {
        timeout: UI_TIMEOUT,
      });
      const ember = main.getByRole("radio", {
        name: /^12 EMBER · 0x1e7a…52c9/,
      });
      const moss = main.getByRole("radio", { name: /^250 MOSS · 0x4d2e…8a1c/ });
      const tide = main.getByRole("radio", {
        name: /^1,234\.5 TIDE · 0x9b1c…5e7a/,
      });
      await expect(ember).toBeEnabled();
      await expect(moss).toBeEnabled();
      await expect(tide).toBeDisabled();
      await expect(
        main.getByText(
          "Burning a token with decimal places isn't possible here yet."
        )
      ).toBeVisible();

      const amount = page
        .getByRole("main")
        .locator('[data-field="amount"] input');
      await moss.check();
      await amount.fill("25");
      const fee = page.getByRole("main").locator("[data-fee]").first();
      await expect(fee).toBeVisible({ timeout: UI_TIMEOUT });
      const go = main.getByRole("button", { name: "Continue" });
      await expect(go).toBeEnabled({ timeout: UI_TIMEOUT });
      // What the burn destroys, the token by its whole ID, kept through the
      // review.
      const burns = main.getByText(
        `This burns 25 MOSS, token ${HELD_TOKENS[1]?.assetId}.`
      );
      await expect(burns).toBeVisible();
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "burn-tokens-form",
        "Burn a token, filled in: the tokens this wallet holds, TIDE shown but not offered for its decimal places, 25 MOSS, and the fee."
      );

      await amount.fill("300");
      await expect(
        main.getByText("The wallet doesn't hold that much of the token.")
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await expect(go).toBeDisabled();
      await expect(main.getByText(/^This burns /)).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "burn-tokens-refused",
        "Burn a token, 300 MOSS asked of 250 held: refused in the record's words before anything is drafted."
      );

      await amount.fill("25");
      await expect(go).toBeEnabled({ timeout: UI_TIMEOUT });
      await go.click();
      const review = page.getByRole("main").locator("[data-do-review]");
      await expect(review).toBeVisible({ timeout: UI_TIMEOUT });
      const { draft, body } = lastDraft(setup.state);
      expect(draft["opType"]).toBe("ASSET_BURN");
      expect(String(body["assetId"])).toBe(HELD_TOKENS[1]?.assetId);
      expect(String(body["amount"])).toBe("25");
      // Before signing: the burn's line, and the record's own sentence.
      await expect(burns).toBeVisible();
      await expect(
        review.getByText("burn 25 units of token 0x4d2e…8a1c")
      ).toBeVisible();
      const sign = review.getByRole("button", { name: "Sign and send" });
      await expect(sign).toBeDisabled();
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "burn-tokens-review",
        "Burn a token, the review: what the wallet signs, read from the checked draft, the fee, and the tick before Sign and send."
      );
      await review
        .getByLabel(
          "I understand that burned tokens are gone for good. Nobody can get them back."
        )
        .check();
      await expect(sign).toBeEnabled();
      expect(setup.state.submits).toEqual([]);
    });
  });
}
