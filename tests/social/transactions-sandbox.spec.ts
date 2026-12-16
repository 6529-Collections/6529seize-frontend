import fs from "node:fs";
import path from "node:path";

import type { BrowserContext, Page } from "@playwright/test";
import type { Hex } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";

import { encodeAsk, payAsk, requestDigest } from "@/lib/chain-transactions/ask";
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
  type InstalledScriptedWallet,
} from "../support/scriptedWallet";
import {
  answerTxGateway,
  chainOpRead,
  FULL_ADDRESS,
  LISTED_OPS,
  NEW_ADDRESS,
  NORTHLIGHT,
  QUIETHARBOR,
  txGatewayState,
  units,
  type TxGatewayState,
} from "../support/transactionsGateway";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";

/**
 * The Transactions page and its Send, Claim and Ask screens, on a made-up
 * chain gateway answered in the browser (support/transactionsGateway.ts):
 * "northlight" with two wallets, transfers waiting to be claimed, a
 * sponsorship, a locked wallet and a wallet with rules. A scripted wallet
 * with a fresh throwaway key signs; the drafts are built as the node builds
 * them, so the page's whole-draft check runs on real bytes. Nothing leaves
 * this machine: every request to another host is blocked.
 *
 * With TX_RENDER_DIR set, each screen is also saved at 1440 and 390 CSS
 * pixels (390 at device scale 3), whole and its first screen, with one
 * caption a file in INDEX.txt.
 */

useLocalSandboxMutationGuard(
  test,
  "PLAYWRIGHT_AUTH_SANDBOX",
  "The Transactions checks run against the local sandbox only."
);
test.skip(
  process.env["PLAYWRIGHT_TRANSACTIONS_SANDBOX"] !== "1",
  "The Transactions pages need the sandbox built with the page on."
);

const RENDER_DIR = process.env["TX_RENDER_DIR"] ?? null;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const UI_TIMEOUT = 30_000;
const DAY = 86_400_000;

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
async function setUp(page: Page, context: BrowserContext): Promise<Setup> {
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

/** An address as the pages shorten it (shortHex). */
const short = (address: string) =>
  `${address.slice(0, 8)}…${address.slice(-6)}`;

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

for (const width of WIDTHS) {
  test.describe(`Transactions @auth @local-only at ${width.name}`, () => {
    test.use({
      viewport: width.viewport,
      isMobile: width.mobile,
      hasTouch: width.mobile,
      deviceScaleFactor: width.scale,
      devRoutes: [
        "/transactions",
        "/transactions/send",
        "/transactions/claim",
        "/transactions/ask",
        "/transactions/do/lock-wallet",
      ],
    });

    test("lists what the chain runs, with transfers waiting at the top", async ({
      page,
      context,
    }) => {
      test.setTimeout(240_000);
      const setup = await setUp(page, context);
      await page.goto("/transactions", { timeout: 240_000 });
      const main = page.getByRole("main");
      await expect(
        main.getByRole("heading", { name: "Transactions", level: 1 })
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });

      const strip = page.getByRole("main").locator("[data-waiting]");
      await expect(strip).toContainText(
        `3 transfers are waiting for ${short(setup.me)}.`
      );
      await expect(strip.getByRole("link", { name: "Claim" })).toHaveAttribute(
        "href",
        "/transactions/claim"
      );
      for (const group of [
        "Money",
        "Identity",
        "Waves, votes and ratings",
        "Proxy TDH",
        "Validators",
        "Wallet safety and shared wallets",
        "NFTs, tokens and the market",
        "6529 AI",
      ]) {
        await expect(
          main.getByRole("heading", { name: group, exact: true })
        ).toBeVisible();
      }
      // Every operation GET /v1/ops lists has a row; none falls to the
      // plain "other" line.
      for (const op of LISTED_OPS) {
        await expect(
          page.getByRole("main").locator(`[data-op="${op.name}"]`).first()
        ).toBeAttached();
      }
      await expect(page.getByRole("main").locator("[data-other]")).toHaveCount(
        0
      );
      await expect(
        main.getByRole("heading", { name: "Other transactions" })
      ).toHaveCount(0);
      await expect(
        main.getByRole("link", { name: /^Send \$fake6529/ })
      ).toHaveAttribute("href", "/transactions/send");
      await expect(
        main.getByText(/^The 6529 validator app is the program that runs/)
      ).toBeVisible();
      await expect(
        main.getByRole("link", { name: "Get the validator app" })
      ).toHaveAttribute("href", "/validator");
      const tagged = main
        .getByRole("link", { name: "In the 6529 validator app" })
        .first();
      await expect(tagged).toHaveAttribute("href", "/validator");
      await expect(main.getByText(/xTDH/)).toHaveCount(0);
      await expect(main.getByText(/\bprofile\b/i)).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "page",
        "The Transactions page: transfers waiting at the top, then every transaction the chain runs, grouped, one line each."
      );

      // A chain that doesn't hold transfers offers no Claim.
      setup.state.holdsNow = false;
      await page.reload();
      await expect(
        main.getByRole("heading", { name: "Money", exact: true })
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByRole("link", { name: /^Send \$fake6529/ })
      ).toBeVisible();
      await expect(
        main.getByRole("link", { name: /^Claim transfers/ })
      ).toHaveCount(0);
      await expect(strip).toHaveCount(0);

      // Nor does one that doesn't list the claim.
      setup.state.holdsNow = true;
      setup.state.claimListed = false;
      await page.reload();
      await expect(
        main.getByRole("link", { name: /^Send \$fake6529/ })
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByRole("link", { name: /^Claim transfers/ })
      ).toHaveCount(0);
    });

    test("Lock a wallet refuses a wallet without signing rules before requesting a draft", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      await page.goto("/transactions", { timeout: 240_000 });
      const main = page.getByRole("main");
      const lock = main.getByRole("link", { name: /^Lock a wallet/ });
      await expect(lock).toHaveAttribute(
        "href",
        "/transactions/do/lock-wallet",
        {
          timeout: UI_TIMEOUT,
        }
      );
      await lock.click();
      await expect(
        main.getByRole("heading", { name: "Lock a wallet", level: 1 })
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await connect(page);
      await expect(
        main.getByText(
          "This wallet has no signing rules of its own, so it can't be locked."
        )
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await expect(
        main.getByRole("button", { name: "Continue" })
      ).toBeDisabled();
      await checkPage(page, setup, width.viewport.width);
      expect(setup.state.drafts).toEqual([]);
      expect(setup.state.submits).toEqual([]);
    });

    test("Send: checks the recipient, the hold and the amount before the wallet opens", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      await page.goto("/transactions/send", { timeout: 240_000 });
      const main = page.getByRole("main");
      const from = main.getByLabel("From");
      const inWallet = page.getByRole("main").locator("[data-in-wallet]");
      const fee = page.getByRole("main").locator("[data-fee]");
      await expect(from).toBeVisible({ timeout: UI_TIMEOUT });
      await connect(page);
      await expect(
        main.getByLabel("From").locator("option:checked")
      ).toHaveText(`${short(setup.me)}, 120.5 $fake6529`);
      await expect(inWallet).toHaveCount(0);
      // Sign is grey, and one line says what it needs.
      await expect(
        main.getByText(
          "Sign needs an address or a handle in To, and an amount."
        )
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "send-empty",
        "Send, empty: the wallet to send from with its balance, To, Amount, the fee, and what Sign needs."
      );

      const to = main.getByLabel("To");
      const amount = main.getByLabel("Amount");

      // A handle goes to the identity's main wallet, saying why.
      await to.fill("@quietharbor");
      await expect(
        main.getByText(
          `Goes to ${QUIETHARBOR.wallets[0]}, @quietharbor's main wallet. It has 2 wallets and hasn't picked another one to receive.`,
          { exact: false }
        )
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await amount.fill("12");
      // Rule version 16's figures: 342 bytes and a maxWork of 374,600 at
      // the floors, 0.0065408, and 9/4 of that at most, 0.0147168.
      await expect(fee).toContainText(
        "About 0.006541 $fake6529, at most 0.014717",
        {
          timeout: UI_TIMEOUT,
        }
      );
      await expect(inWallet).toContainText(
        "In this wallet: 120.5 $fake6529. The most you can send now is 120.485283."
      );
      await expect(page.getByRole("main").locator("[data-hold]")).toContainText(
        "12 $fake6529 arrives at once."
      );
      await render(
        page,
        width.name,
        "send-handle",
        "Send to a handle: it goes to @quietharbor's main wallet, with the reason, and arrives at once."
      );

      // An unknown handle, a wrong checksum, the zero address and the
      // sender itself are refused before anything else.
      await to.fill("ghost_handle");
      await expect(
        main.getByText("No identity has the handle ghost_handle.")
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await to.fill("0x52908400098527886E0F7030069857D2E4169Ee7");
      await expect(main.getByText(/One letter's case is wrong/)).toBeVisible();
      await to.fill(`0x${"0".repeat(40)}`);
      await expect(main.getByText(/That's the zero address/)).toBeVisible();
      await to.fill(setup.me);
      await expect(
        main.getByText("That's the address you're sending from.")
      ).toBeVisible();
      await expect(
        main.getByRole("button", { name: "Sign and send" })
      ).toBeDisabled();

      // Over the balance, with the fee at its most.
      await to.fill(QUIETHARBOR.wallets[1]);
      await amount.fill("120.5");
      await expect(
        main.getByText(
          "This wallet holds 120.5 $fake6529. With the fee at its most, this needs 120.5147168 $fake6529."
        )
      ).toBeVisible({ timeout: UI_TIMEOUT });
      // The red line says the balance; the "In this wallet" line steps aside.
      await expect(inWallet).toHaveCount(0);
      await expect(
        main.getByRole("button", { name: "Sign and send" })
      ).toBeDisabled();
      await render(
        page,
        width.name,
        "send-over-balance",
        "Send more than the wallet holds with the fee at its most: refused before signing."
      );

      // An address that never used the chain: the transfer waits for it.
      await to.fill(NEW_ADDRESS);
      await amount.fill("5");
      await expect(
        main.getByText(
          /This address hasn't signed anything on the 6529 Network/
        )
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      const hold = page.getByRole("main").locator('[data-hold="waits"]');
      await expect(hold).toContainText("It waits to be claimed.");
      await expect(hold).toContainText("If it isn't claimed by");
      await render(
        page,
        width.name,
        "send-held",
        "Send 5 to an address that has never used the chain: it waits to be claimed and comes back after 30 days."
      );

      // Under the chain's least held amount, it arrives at once.
      await amount.fill("0.5");
      await expect(
        page.getByRole("main").locator('[data-hold="small"]')
      ).toContainText("This is under 1 $fake6529, so it arrives at once.");

      // An address with as many transfers waiting as the chain holds.
      await to.fill(FULL_ADDRESS);
      await amount.fill("5");
      await expect(
        page.getByRole("main").locator('[data-hold="full"]')
      ).toContainText("already has 64 transfers waiting", {
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByRole("button", { name: "Sign and send" })
      ).toBeDisabled();

      // An address outside the identity's own wallets is shown in full and
      // asked about before the wallet opens.
      await to.fill(NEW_ADDRESS);
      await expect(hold).toBeVisible({ timeout: UI_TIMEOUT });
      await main.getByRole("button", { name: "Sign and send" }).click();
      const confirm = page.getByRole("main").locator("[data-confirm]");
      await expect(confirm).toContainText("Is this the right address?");
      await expect(
        page.getByRole("main").locator("[data-confirm] [data-full]")
      ).toHaveText(`0x ${NEW_ADDRESS.slice(2).match(/.{4}/g)?.join(" ")}`);
      expect(setup.wallet.count("eth_signTypedData_v4")).toBe(0);
      await render(
        page,
        width.name,
        "send-first-time",
        "Send to an address outside the identity's own wallets: shown in full and asked about before the wallet opens."
      );
      await confirm.getByRole("button", { name: "Change it" }).click();
      await expect(confirm).toHaveCount(0);
      expect(setup.state.submits).toEqual([]);
    });

    test("Send: signs the page's own copy, sends it and follows it to final", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      await page.goto("/transactions/send", { timeout: 240_000 });
      const main = page.getByRole("main");
      await expect(main.getByLabel("From")).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await connect(page);
      await main.getByLabel("To").fill("quietharbor");
      await main.getByLabel("Amount").fill("12");
      await expect(page.getByRole("main").locator("[data-fee]")).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByRole("button", { name: "Sign and send" })
      ).toBeEnabled();
      await main.getByRole("button", { name: "Sign and send" }).click();
      const confirm = page.getByRole("main").locator("[data-confirm]");
      await expect(confirm).toBeVisible();

      // Hold the draft at Sign so the signing step stays on screen.
      let release = () => {};
      setup.state.hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      await confirm
        .getByRole("button", { name: "Yes, sign in your wallet" })
        .click();
      await expect(
        main.getByText("Approve it in your wallet…").first()
      ).toBeVisible();
      // Before the draft is back: the lines to find in the wallet's prompt,
      // each raw value with its plain reading, and no fee limit yet.
      const card = page.getByRole("main").locator("[data-wallet-check]");
      await expect(card).toContainText(
        "amount reads 12000000000000000000. That's 12 $fake6529, written with all 18 decimal places."
      );
      await expect(card).toContainText(
        `recipient ends in ${QUIETHARBOR.wallets[0].slice(-8)}.`
      );
      await expect(card).not.toContainText("maxFee");
      await render(
        page,
        width.name,
        "send-signing",
        "Send at Sign: the wallet is asked to approve, with the lines to find in its prompt; nothing is sent until it does."
      );
      // The wallet's prompt stays up while the page is read.
      const releaseWallet = setup.wallet.holdTypedData();
      setup.state.hold = null;
      release();
      // The draft is back and checked: the card reads the message the
      // wallet now shows, its fee limit too.
      await expect(card).toContainText(
        "maxFee reads 14716800000000000. That's the most the fee can be, 0.0147168 $fake6529.",
        { timeout: UI_TIMEOUT }
      );
      const cardText = await card.innerText();
      await render(
        page,
        width.name,
        "send-check",
        "Send with the wallet's prompt up: each line the prompt shows, raw, with its plain reading, the fee limit from the draft included."
      );
      releaseWallet();

      await expect(page).toHaveURL(/\/transactions\/0x[0-9a-f]{64}$/, {
        timeout: UI_TIMEOUT,
      });
      const txId = page.url().split("/").pop() as string;
      await expect(main.getByText("It's final.")).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByRole("heading", { name: "12 $fake6529 to @quietharbor" })
      ).toBeVisible();
      // The chain's part first: kind, state, block and fee paid (342 bytes
      // and 169,900 RU at the floors, 0.0032656).
      const chain = page.getByRole("main").locator("[data-chain]");
      await expect(chain.getByText("A transfer of $fake6529")).toBeVisible();
      await expect(chain.getByText("1,204")).toBeVisible();
      await expect(chain.getByText("0.003266 $fake6529")).toBeVisible();
      await expect(chain.getByText(txId)).toBeVisible();
      const signedPart = page.getByRole("main").locator("[data-signed]");
      await expect(
        signedPart.getByRole("heading", {
          name: "What you signed in this browser",
        })
      ).toBeVisible();
      await expect(signedPart.getByText(QUIETHARBOR.wallets[0])).toBeVisible();
      await expect(
        signedPart.getByText(`${short(setup.me)}, a wallet of @northlight`)
      ).toBeVisible();
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record",
        "The record of a send, followed to final: the chain's part (kind, state, block, fee paid, id), then what was signed in this browser."
      );

      // Another browser keeps nothing: the chain's part alone, and one line
      // on where the amount and recipient show.
      await page.evaluate(() =>
        localStorage.removeItem("6529.transactions.records")
      );
      await page.reload();
      await expect(main.getByText("It's final.")).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await expect(chain.getByText("A transfer of $fake6529")).toBeVisible();
      await expect(chain.getByText("1,204")).toBeVisible();
      await expect(chain.getByText("0.003266 $fake6529")).toBeVisible();
      await expect(
        main.getByText(
          "The amount and recipient show in the browser that signed it."
        )
      ).toBeVisible();
      await expect(
        main.getByText("What you signed in this browser")
      ).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-elsewhere",
        "The same record opened in a browser that didn't sign it: the chain's part whole, and where the amount and recipient show."
      );

      // What was signed is the draft, checked, and what was sent is its bytes.
      const signed = setup.wallet.typedDataSignatures("BalanceTransfer");
      expect(signed).toHaveLength(1);
      const body = signed[0]?.message["body"] as Record<string, unknown>;
      const header = signed[0]?.message["header"] as Record<string, unknown>;
      expect(body["amount"]).toBe(units("12"));
      expect(String(body["recipient"])).toBe(
        `0x${"00".repeat(12)}${QUIETHARBOR.wallets[0].slice(2)}`
      );
      // The card shown with the prompt up named the fields of the message
      // the wallet was given, value for value.
      expect(cardText).toContain(`amount reads ${String(body["amount"])}.`);
      expect(cardText).toContain(
        `recipient ends in ${String(body["recipient"]).slice(-8)}.`
      );
      expect(cardText).toContain(`maxFee reads ${String(header["maxFee"])}.`);
      // The wallet is given uints as decimal text (typedDataForSigning).
      expect(String(header["feeMode"])).toBe("3");
      expect(cardText).not.toContain("feeMode");
      expect(setup.state.submits).toHaveLength(1);
      const answered = setup.state.answered.at(-1);
      expect(answered?.txId).toBe(txId);
      expect(setup.state.submits[0]?.unsigned).toBe(answered?.unsigned);
    });

    test("Send: a sponsorship, a locked wallet and a wallet with rules", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      setup.state.sponsored = true;
      await page.goto("/transactions/send", { timeout: 240_000 });
      const main = page.getByRole("main");
      const from = main.getByLabel("From");
      await expect(from).toBeVisible({ timeout: UI_TIMEOUT });
      await connect(page);
      await main.getByLabel("To").fill(QUIETHARBOR.wallets[0]);
      await main.getByLabel("Amount").fill("120.5");
      // The sponsorship pays even a failed transfer's fee: all of it can go.
      await expect(
        main.getByText(/^Fee paid by 0x2d6a9f…7c9d04's sponsorship\.$/)
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByRole("button", { name: "Sign and send" })
      ).toBeEnabled();
      const probe = setup.state.drafts.find((d) => d["feeMode"] === 1);
      expect(probe?.["sponsorRef"]).toBeTruthy();
      // The card names the two header lines a sponsored prompt adds.
      const card = page.getByRole("main").locator("[data-wallet-check]");
      await expect(card).toContainText(
        "feeMode reads 1: 0x2d6a9f…7c9d04's sponsorship pays the fee."
      );
      await expect(card).toContainText(
        `sponsorRef ends in ${String(probe?.["sponsorRef"]).toLowerCase().slice(-4)}: that sponsorship.`
      );
      await render(
        page,
        width.name,
        "send-sponsored",
        "Send with a sponsorship: the fee paid by the sponsor, and the two lines its wallet prompt adds."
      );

      // The second wallet, locked.
      setup.state.second = "locked";
      await from.selectOption(NORTHLIGHT.second);
      await expect(
        main.getByText(
          "This wallet is locked, so it can't send on its own now."
        )
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByText(
          `Switch your wallet to ${short(NORTHLIGHT.second)}, then try again.`
        )
      ).toBeVisible();
      await expect(
        main.getByRole("button", { name: "Sign and send" })
      ).toBeDisabled();
    });

    test("Send: a wallet with a daily limit points to the validator app", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      setup.state.second = "rules";
      await page.goto("/transactions/send", { timeout: 240_000 });
      const main = page.getByRole("main");
      const from = main.getByLabel("From");
      await expect(from).toBeVisible({ timeout: UI_TIMEOUT });
      await from.selectOption(NORTHLIGHT.second);
      await main.getByLabel("To").fill(QUIETHARBOR.wallets[0]);
      await main.getByLabel("Amount").fill("4");
      await expect(
        main.getByText(
          /This is more than the 3 \$fake6529 this wallet can send on its own today/
        )
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByRole("button", { name: "Sign and send" })
      ).toBeDisabled();
      await main.getByLabel("Amount").fill("3");
      await expect(main.getByText(/can send on its own today/)).toHaveCount(0);
    });

    test("Claim: picks the soonest, takes the fee from what is claimed, and says where it arrived", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      await page.goto("/transactions/claim", { timeout: 240_000 });
      const main = page.getByRole("main");
      const items = page.getByRole("main").locator('[data-claim="items"] li');
      const fee = page.getByRole("main").locator("[data-fee]");
      await expect(items).toHaveCount(3, { timeout: UI_TIMEOUT });
      await expect(items.nth(0)).toContainText(
        "25 $fake6529 from @quietharbor"
      );
      await expect(items.nth(1)).toContainText(
        `7.5 $fake6529 from 0x8f3e1d…4a6e18`
      );
      await expect(items.nth(2)).toContainText(
        "140 $fake6529 from @quietharbor"
      );
      await expect(main.getByRole("checkbox")).toHaveCount(3);
      for (const box of await main.getByRole("checkbox").all()) {
        await expect(box).toBeChecked();
      }
      // Three items: 360 bytes and a maxWork of 376,900 (the claim's start,
      // three items and the margin) at the floors, 0.0066064, and 9/4 of
      // that at most, 0.0148644.
      await expect(fee).toContainText(
        "About 0.006607 $fake6529, at most 0.014865",
        {
          timeout: UI_TIMEOUT,
        }
      );
      await connect(page);
      await expect(
        page.getByRole("main").locator('[data-claim="check"]')
      ).toContainText(
        `About 172.493393 $fake6529 arrives in ${short(setup.me)}.`
      );
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "claim",
        "Claim: three transfers waiting, the soonest to go back first, each with its sender and date, and the fee taken from what is claimed."
      );

      await main.getByRole("checkbox").nth(2).uncheck();
      // Two items: 328 bytes and 353,700, 0.006184.
      await expect(fee).toContainText("About 0.006184", {
        timeout: UI_TIMEOUT,
      });
      const draft = setup.state.drafts.at(-1);
      expect(draft?.["principal"]).toBeNull();
      expect(
        (draft?.["body"] as { pendingIds: string[] }).pendingIds
      ).toHaveLength(2);
      // Before Sign: each id's end with its transfer, in the wallet's order.
      const card = page.getByRole("main").locator("[data-wallet-check]");
      const ids = page
        .getByRole("main")
        .locator("[data-wallet-check] [data-check-id]");
      await expect(ids).toHaveCount(2);
      await expect(ids.nth(0)).toContainText(
        "00000001: 25 $fake6529 from @quietharbor"
      );
      await expect(ids.nth(1)).toContainText(
        "00000002: 7.5 $fake6529 from 0x8f3e1d…4a6e18"
      );
      await expect(card).not.toContainText("maxFee");

      const releaseWallet = setup.wallet.holdTypedData();
      await main.getByRole("button", { name: "Sign and claim" }).click();
      await expect(card).toContainText(
        "maxFee reads 13914000000000000. That's the most the fee can be, 0.013914 $fake6529.",
        { timeout: UI_TIMEOUT }
      );
      const cardIds = await ids.allInnerTexts();
      const cardText = await card.innerText();
      await render(
        page,
        width.name,
        "claim-check",
        "Claim with the wallet's prompt up: each pendingId's end with its transfer, in the prompt's order, and the fee limit from the draft."
      );
      releaseWallet();
      await expect(page).toHaveURL(/\/transactions\/0x[0-9a-f]{64}$/, {
        timeout: UI_TIMEOUT,
      });
      await expect(
        main.getByText(
          `Arrived in ${short(setup.me)}, a wallet of @northlight.`
        )
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      const signed = setup.wallet.typedDataSignatures("PendingClaim");
      expect(signed).toHaveLength(1);
      expect(setup.state.submits).toHaveLength(1);
      // The card named the message the wallet was given, in its order.
      const message = signed[0]?.message as {
        header: Record<string, unknown>;
        body: { pendingIds: string[] };
      };
      expect(cardIds.map((line) => line.slice(0, 8))).toEqual(
        message.body.pendingIds.map((id) => id.slice(-8))
      );
      expect(cardText).toContain(
        `maxFee reads ${String(message.header["maxFee"])}.`
      );
    });

    test("Claim: nothing waiting is one sentence", async ({
      page,
      context,
    }) => {
      test.setTimeout(240_000);
      const setup = await setUp(page, context);
      setup.state.waiting = false;
      await page.goto("/transactions/claim", { timeout: 240_000 });
      const main = page.getByRole("main");
      await expect(
        page.getByRole("main").locator('[data-claim="none"]')
      ).toHaveText("Nothing is waiting for this wallet.", {
        timeout: UI_TIMEOUT,
      });
      await expect(main.getByRole("checkbox")).toHaveCount(0);
      await expect(main.getByRole("table")).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "claim-none",
        "Claim with nothing waiting: one sentence."
      );
    });

    test("Ask: one approval makes a link and a QR code that open Send filled in", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      await page.goto("/transactions/ask", { timeout: 240_000 });
      const main = page.getByRole("main");
      await expect(main.getByLabel("Amount")).toBeVisible({
        timeout: UI_TIMEOUT,
      });
      await connect(page);
      await main.getByLabel("Amount").fill("2.5");
      await main.getByLabel("Note").fill("Lunch on Friday");
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "ask-form",
        "Ask: the amount, a note of up to 80 characters, one approval and no fee."
      );
      await main
        .getByRole("button", { name: "Approve in your wallet" })
        .click();
      await expect(
        main.getByText(
          "Send this link, or show the QR code. Whoever pays sees your name, the amount and your note."
        )
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await expect(
        main.getByRole("img", { name: "QR code of the request link" })
      ).toBeVisible();
      // The note, read back from the link, as whoever pays sees it.
      await expect(
        page.getByRole("main").locator("[data-ask-note]")
      ).toHaveText("Your note: Lunch on Friday");
      expect(setup.wallet.count("personal_sign")).toBe(1);
      expect(setup.state.submits).toEqual([]);
      await render(
        page,
        width.name,
        "ask-result",
        "Ask, made: the link and its QR code, open for 24 hours, with the note."
      );
      const link = await main.getByRole("textbox").inputValue();
      expect(link).toMatch(/\/transactions\/send#[A-Za-z0-9_-]+$/);
    });

    test("A request link opens Send filled in and locked, and refuses an ended or forged one", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      await setUp(page, context);
      // Another wallet's request, signed in this test with a throwaway key.
      const asker = privateKeyToAccount(generatePrivateKey());
      const stranger = privateKeyToAccount(generatePrivateKey());
      const linkOf = async (until: number, by = asker) => {
        const request = {
          wallet: asker.address,
          asset: `0x${"c6".repeat(32)}` as const,
          amount: units("2.5"),
          until,
          id: `0x${"7e".repeat(16)}` as const,
          note: "Lunch on Friday",
        };
        const sig = await by.signMessage({
          message: { raw: requestDigest(request) },
        });
        return `/transactions/send#${encodeAsk(payAsk(request, sig))}`;
      };
      const main = page.getByRole("main");

      await page.goto(await linkOf(Date.now() + DAY), { timeout: 240_000 });
      const card = page.getByRole("main").locator("[data-request]");
      await expect(card).toContainText(
        `${short(asker.address.toLowerCase())} asks for 2.5 $fake6529.`,
        {
          timeout: UI_TIMEOUT,
        }
      );
      await expect(card).toContainText("Their note: Lunch on Friday");
      await expect(main.getByLabel("To")).toHaveValue(
        asker.address.toLowerCase()
      );
      await expect(main.getByLabel("To")).toHaveAttribute("readonly", "");
      await expect(main.getByLabel("Amount")).toHaveValue("2.5");
      await expect(main.getByRole("button", { name: "Max" })).toHaveCount(0);

      // A new document each time: the screen reads the link when it opens.
      await page.goto("about:blank");
      await page.goto(await linkOf(Date.now() - 1));
      await expect(
        main.getByText("This request ended. Ask for a new one.")
      ).toBeVisible({ timeout: UI_TIMEOUT });

      await page.goto("about:blank");
      await page.goto(await linkOf(Date.now() + DAY, stranger));
      await expect(
        main.getByText(
          "This request wasn't signed by the wallet it asks you to pay."
        )
      ).toBeVisible({
        timeout: UI_TIMEOUT,
      });
    });

    test("Any other kind: one sentence by the identity, the chain's part, and each value signed", async ({
      page,
      context,
    }) => {
      test.setTimeout(300_000);
      const setup = await setUp(page, context);
      const me = setup.me as Hex;
      const main = page.getByRole("main");
      const sentence = page.getByRole("main").locator("[data-sentence]");
      const what = page.getByRole("main").locator("[data-what]");
      const fee = "410000000000000";
      const id = (byte: string): Hex => `0x${byte.repeat(32)}`;
      const open = async (txId: string, outcome: string) => {
        await page.goto(`/transactions/${txId}`, { timeout: 240_000 });
        await expect(sentence).toHaveAttribute("data-sentence", outcome, {
          timeout: UI_TIMEOUT,
        });
        await expect(main.getByText(/xTDH/)).toHaveCount(0);
        await expect(main.getByText(/\bprofile\b/i)).toHaveCount(0);
      };
      const signed = {
        signer: me,
        principal: NORTHLIGHT.principalId,
        feePaid: fee,
      };

      // A rating, final: the rater and the rated by their handles.
      const rating = id("7a");
      setup.state.ops.set(
        rating,
        chainOpRead({
          ...signed,
          txId: rating,
          name: "RATING_SET",
          opType: 0x0701,
          op: {
            matter: 1,
            targetKind: 1,
            target: QUIETHARBOR.principalId,
            category: id("0e"),
            categoryName: "Photography",
            value: "2500",
            priorVersion: "0",
          },
          status: "final",
        })
      );
      await open(rating, "done");
      await expect(sentence).toHaveText(
        "@northlight rated @quietharbor 2,500 REP for Photography."
      );
      await expect(
        main.getByRole("heading", { name: "Rating", level: 1 })
      ).toBeVisible();
      await expect(main.getByText("It's final.")).toBeVisible();
      await expect(what.getByText("Photography")).toBeVisible();
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-rating",
        "A rating, final: one sentence by the identities' handles, the chain's part, then each value signed under a plain name."
      );

      // A delegation in a block not yet final: to whom, until when, of what.
      const delegation = id("7b");
      setup.state.ops.set(
        delegation,
        chainOpRead({
          ...signed,
          txId: delegation,
          name: "DELEGATION_SET",
          opType: 0x0120,
          op: {
            collection: "0x33fd426905f149f8376e227d0c9d3340aad17af1",
            delegate: QUIETHARBOR.wallets[0],
            useCase: 1,
            allTokens: 1,
            tokenId: id("00"),
            expiry: "1798761600",
          },
          status: "in_block",
        })
      );
      await open(delegation, "done");
      await expect(sentence).toContainText(
        "a delegation until Jan 1, 2027, 12:00 AM UTC."
      );
      await expect(what.getByText("The Memes")).toBeVisible();
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-delegation",
        "A delegation in a block, not yet final: to whom and until when, the collection and what it is for."
      );

      // Proxy TDH, final: how much, to whom, for what and until when.
      const proxy = id("7c");
      setup.state.ops.set(
        proxy,
        chainOpRead({
          ...signed,
          txId: proxy,
          name: "PTDH_GRANT",
          opType: 0x0801,
          op: {
            scope: {
              flags: 6,
              categories: [],
              repWaves: [],
              waves: [],
              decisions: [],
            },
            endDay: "20817",
            grantees: [{ kind: 1, id: QUIETHARBOR.principalId }],
            amounts: ["5000"],
          },
          status: "final",
        })
      );
      await open(proxy, "done");
      await expect(sentence).toHaveText(
        "@northlight granted 5,000 proxy TDH to @quietharbor for REP in any category and NIC, until Wed, Dec 30, 2026."
      );
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-proxy",
        "Proxy TDH granted, final: how much, to whom, for what and until when."
      );

      // A handle change the chain refused: what it tried, and why in words.
      const refused = id("7d");
      setup.state.ops.set(
        refused,
        chainOpRead({
          ...signed,
          txId: refused,
          name: "HANDLE_CLAIM",
          opType: 0x0103,
          op: { handle: "harborlight", expectedCurrent: "northlight" },
          status: "failed",
          final: false,
          refused: {
            code: "0x1101",
            name: "STALE_REFERENCE",
            words: "A value the transaction expected had changed.",
          },
        })
      );
      await open(refused, "tried");
      await expect(sentence).toHaveText(
        "@northlight tried to change its handle from @northlight to @harborlight."
      );
      await expect(
        main.getByText("The identity's handle changed before this claim ran.")
      ).toBeVisible();
      // Its block isn't final yet, so the page says when it will be.
      await expect(
        main.getByText("That becomes final in about 10 minutes.")
      ).toBeVisible();
      await expect(
        main.getByText("A value the transaction expected had changed.")
      ).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-refused",
        "A handle change the chain refused in a block not yet final: what it tried, why in plain words, and when it becomes final."
      );

      // An Ethereum proof: validators' software usually sends one, but any
      // wallet may, and the record names the one that did.
      const prover = QUIETHARBOR.wallets[0] as Hex;
      const proof = id("7e");
      setup.state.ops.set(
        proof,
        chainOpRead({
          txId: proof,
          name: "EXTERNAL_INPUT_SUBMIT",
          opType: 0x0d02,
          op: {
            trie: 1,
            number: "23900512",
            account: "0x33fd426905f149f8376e227d0c9d3340aad17af1",
            key: id("00"),
            skip: 0,
            nodes: ["0x01"],
            logPos: 0,
            line: 0,
            last: 1,
          },
          signer: prover,
          principal: null,
          status: "final",
          feePaid: "0",
        })
      );
      await open(proof, "done");
      await expect(sentence).toHaveText(
        `${prover.slice(0, 8)}…${prover.slice(-6)} proved a piece of Ethereum data.`
      );
      await expect(
        main.getByText("Usually sent by validators' software")
      ).toBeVisible();
      await expect(main.getByText(/Only validators/)).toHaveCount(0);
      await expect(main.getByText(/A validator /)).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-validators",
        "An Ethereum proof, which validators' software usually sends: the wallet that sent it, and no fee."
      );

      // An escrow in the currency: its amounts in $fake6529, under labels
      // of its own.
      const escrow = id("71");
      setup.state.ops.set(
        escrow,
        chainOpRead({
          ...signed,
          txId: escrow,
          name: "ESCROW_CREATE",
          opType: 0x0b01,
          op: {
            template: 1,
            assetId: id("c6"),
            target: "12500000000000000000",
            initialAmount: "2000000000000000000",
            controllerKind: 1,
            controller: QUIETHARBOR.principalId,
            decisionId: id("00"),
            resultTime: "0",
            deadline: String(Date.UTC(2027, 0, 15)),
            refundTo: me,
            payouts: [],
          },
          status: "final",
        })
      );
      await open(escrow, "done");
      await expect(sentence).toHaveText("@northlight set up an escrow.");
      await expect(what.getByText("Target amount")).toBeVisible();
      await expect(what.getByText("12.50 $fake6529")).toBeVisible();
      await expect(what.getByText("Rated")).toHaveCount(0);
      await expect(what.getByText("Kind of escrow")).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-escrow",
        "An escrow in $fake6529, final: its target and starting amounts, who runs it, and its deadline."
      );

      // An order priced in a token: its prices in that token's units.
      const token = id("e7");
      const order = id("72");
      setup.state.ops.set(
        order,
        chainOpRead({
          ...signed,
          txId: order,
          name: "ORDER_CREATE",
          opType: 0x140c,
          op: {
            side: 1,
            workId: id("4a"),
            classIndex: 0,
            serial: "3",
            quantity: "1",
            unitPrice: "40",
            endUnitPrice: "40",
            payAsset: token,
            startMs: "0",
            expiresMs: String(Date.UTC(2027, 0, 1)),
            taker: id("00"),
            makerFee: { recipient: id("00"), bps: 0 },
            bind: id("00"),
            minKeep: "0",
          },
          status: "final",
        })
      );
      await open(order, "done");
      await expect(what.getByText("40 units").first()).toBeVisible();
      await expect(what.getByText(/\$fake6529/)).toHaveCount(0);
      await expect(what.getByText("Side")).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-order",
        "An order priced in a token, final: its prices in that token's units, the token by its ID, and no bare codes."
      );

      // A token's transfer: said plainly, with the token and its units.
      const tokenTransfer = id("73");
      setup.state.ops.set(
        tokenTransfer,
        chainOpRead({
          ...signed,
          txId: tokenTransfer,
          name: "BALANCE_TRANSFER",
          opType: 0x0901,
          op: {
            assetId: token,
            amount: "1250",
            recipientKind: 2,
            recipient: `0x${"00".repeat(12)}${(QUIETHARBOR.wallets[0] as string).slice(2)}`,
            memo: id("00"),
          },
          status: "final",
        })
      );
      await open(tokenTransfer, "done");
      await expect(sentence).toHaveText("@northlight made a transfer.");
      await expect(what.getByText("1,250 units")).toBeVisible();
      await expect(main.getByText(/\$fake6529 to/)).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-transfer-token",
        "A transfer of a token, final: said plainly, never as $fake6529, with the token and its units."
      );

      // A shared wallet member takes back its approval of new signing
      // rules: said as what it did, never as an approved payment.
      const approval = id("74");
      setup.state.ops.set(
        approval,
        chainOpRead({
          ...signed,
          txId: approval,
          name: "PROPOSAL_APPROVE",
          opType: 0x0109,
          opVersion: 3,
          variant: {
            opType: 0x0105,
            opVersion: 1,
            primaryType: "ProposalApprove3PolicySet",
          },
          op: {
            proposalId: id("9a"),
            account: QUIETHARBOR.principalId,
            opType: 0x0105,
            opVersion: 1,
            action: { version: 1, members: [], nodes: [] },
            expiresAt: String(Date.UTC(2027, 0, 8)),
            act: 2,
          },
          status: "final",
        })
      );
      await open(approval, "done");
      await expect(sentence).toHaveText(
        "@northlight took back its approval of proposed new signing rules."
      );
      await expect(what.getByText("What the member does")).toBeVisible();
      await expect(what.getByText("Takes back its approval")).toBeVisible();
      await expect(main.getByText(/approved a proposed payment/)).toHaveCount(
        0
      );
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-approval",
        "A shared wallet member taking back its approval of new signing rules, final: what it did, and the proposal it answered."
      );

      // Signed in this browser, not yet in a block: what it asks.
      const asked = id("7f");
      setup.state.txStatus = "pending";
      await page.evaluate(
        (kept) =>
          localStorage.setItem(
            "6529.transactions.opRecords",
            JSON.stringify([
              {
                ...kept,
                signedAt: Date.now() - 60_000,
                expiresAt: Date.now() + 3_600_000,
              },
            ])
          ),
        {
          txId: asked,
          kind: "op",
          op: "CAPABILITY_GRANT",
          opType: 0x0301,
          opVersion: 1,
          from: me,
          principal: NORTHLIGHT.principalId,
          body: {
            granteeKind: 1,
            grantee: id("5e"),
            granteeKeyType: 2,
            granteePublicKey: "0x",
            ops: [0x0102, 0x0701],
            flags: 0,
            scopes: [],
            budgets: [
              {
                kind: 4,
                assetId: id("c6"),
                limit: "500000000000000000",
              },
            ],
            notBefore: "0",
            expiresAt: String(Date.UTC(2027, 0, 1)),
            acceptMode: 1,
          },
          feeMost: "2250000000000000",
        }
      );
      await open(asked, "asked");
      const askedWords =
        "let an app or device sign 2 kinds of transaction for it, until Jan 1, 2027, 12:00 AM UTC";
      await expect(sentence).toHaveText(`@northlight asked to ${askedWords}.`);
      await expect(what.getByText("Identity details and Rating")).toBeVisible();
      await expect(
        what.getByText("Up to 0.50 $fake6529 in fees")
      ).toBeVisible();
      await expect(
        what.getByText("This browser kept what it was signed with.")
      ).toBeVisible();
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-asked",
        "A permission for an app's key, signed in this browser and waiting for a block: what it asks, its spending limit and end, and the fee at most."
      );

      // The Transactions page lists it under Recent: who asked to do what,
      // inside the line's one link.
      await page.goto("/transactions", { timeout: 240_000 });
      const recent = page
        .getByRole("main")
        .locator('[aria-labelledby="tx-recent"]');
      await expect(recent).toContainText(
        `Permission: @northlight asked to ${askedWords}.`,
        { timeout: UI_TIMEOUT }
      );
      await expect(
        page.getByRole("main").locator('[aria-labelledby="tx-recent"] a a')
      ).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "page-recent",
        "The Transactions page with a permission signed here under Recent: who asked to do what, as one link."
      );

      // A node that gives no row: the chain's part and the kind alone.
      const bare = id("70");
      setup.state.ops.set(bare, {
        status: "final",
        opType: 0x010f,
        result: { code: "0x0000", name: "OK" },
        feePaid: fee,
        row: null,
      });
      await open(bare, "done");
      await expect(sentence).toHaveText("Someone added a wallet.");
      await expect(main.getByText(/browser/)).toHaveCount(0);
      await expect(what).toHaveCount(0);
      await checkPage(page, setup, width.viewport.width);
      await render(
        page,
        width.name,
        "record-kind-only",
        "A transaction read from a node that doesn't give what was signed: its kind and the chain's part, with no word of a browser."
      );
    });
  });
}
