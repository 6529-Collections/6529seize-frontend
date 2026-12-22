import fs from "node:fs";
import path from "node:path";

import type { BrowserContext, Locator, Page } from "@playwright/test";
import type { Hex } from "viem";

import { toHex } from "@/lib/chain/codec/ce";
import {
  encodeUnsignedTx,
  txHeader,
  txIdOf,
  ZERO32,
} from "@/lib/chain/codec/envelope";
import { IDENTITY_REMOVE } from "@/lib/chain/codec/ops";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { routeAppKitHostedReads } from "../support/appKitHostedReads";
import {
  getSandboxApiOrigin,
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
  NORTHLIGHT,
  TX_GATEWAY,
  TX_NETWORK,
  txGatewayState,
  type TxGatewayState,
} from "../support/transactionsGateway";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";

/**
 * The check before signing on the identity page (/network/identity), on
 * the confirm of Leave this identity: a scripted wallet with a fresh
 * throwaway key is northlight's first wallet and leaves it. The
 * Transactions pack's gateway (support/transactionsGateway.ts) answers the
 * page's reads. This file answers, in the browser, the three it leaves
 * out: the identity's control read, the wallet removal's draft, and the
 * signed-in identity's wallets on the 6529.io API, which the page signs
 * from. The draft is built as the node builds one, with the site's own
 * codec and pinned types, so the page's whole-draft check runs on real
 * bytes. Nothing is signed or sent. Every request to another host is
 * blocked.
 *
 * With TX_RENDER_DIR set, the confirm is saved at 1440 and 390 CSS pixels
 * (390 at device scale 3): the whole page, the screen at the check and the
 * Wallets section, with one caption a file in INDEX.txt. The gateway reads
 * that found nothing go to UNANSWERED.txt.
 */

useLocalSandboxMutationGuard(
  test,
  "PLAYWRIGHT_AUTH_SANDBOX",
  "The identity page checks run against the local sandbox only."
);
test.skip(
  process.env["PLAYWRIGHT_TRANSACTIONS_SANDBOX"] !== "1",
  "The identity page's confirm needs the Transactions sandbox."
);

const RENDER_DIR = process.env["TX_RENDER_DIR"] ?? null;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const UI_TIMEOUT = 30_000;
const CORS = { "access-control-allow-origin": "*" };
const NORTH_ID = NORTHLIGHT.principalId.toLowerCase();
const SECOND = NORTHLIGHT.second.toLowerCase();

// The pack's gateway's figures: its rule version (GET /v1/ops) and its fee
// floors per byte and per unit of work.
const RULE_VERSION = 16;
const BYTE_FEE = 1_600_000_000_000n;
const RU_FEE = 16_000_000_000n;
// The work a removal's draft allows: a made-up bound and the gateway's
// margin over it.
const REMOVE_WORK = 120_000n + 150_000n;
// About what one wallet signature adds to the bytes: its 65 bytes and
// their framing. No screen shows the size.
const SIGNATURE_BYTES = 70;

// The read stamp on the answers this file gives.
const READ = {
  at: "head",
  height: 1205,
  headHeight: 1205,
  finalizedHeight: 1203,
  network: TX_NETWORK,
};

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

const word = (address: string): Hex =>
  `0x${"00".repeat(12)}${address.slice(2).toLowerCase()}`;

/**
 * The control read with no signing rules in force: both wallets
 * long-standing, so the wallets' standing decides and either can leave by
 * signing for itself.
 */
const controlRead = (me: string) => ({
  principalId: NORTH_ID,
  controlRule: true,
  decides: true,
  policyInForce: false,
  tdhDay: 20_797,
  wallets: [me, SECOND].map((wallet) => ({ wallet, standing: "senior" })),
  seniors: 2,
  atOnceSigners: 2,
  memberChangeDelayMs: 7 * 86_400_000,
  pending: [],
  lapsed: [],
});

/** The wallet removal's draft, as the node answers POST /v1/draft. */
function removalDraft(request: Record<string, unknown>, now: number) {
  const signer = String(request["signer"]).toLowerCase() as Hex;
  const asked = (request["body"] ?? {}) as Record<string, unknown>;
  const removing = String(asked["wallet"]).toLowerCase() as Hex;
  const lifeMs = Number(request["validForMs"] ?? 3_600_000);
  const fields = {
    ruleVersion: RULE_VERSION,
    principal: String(request["principal"]).toLowerCase() as Hex,
    keyType: 1,
    keyId: word(signer),
    authRef: ZERO32,
    nonceLane: Number(request["nonceLane"] ?? 0),
    nonce: BigInt(String(request["nonce"] ?? "7")),
    notBefore: BigInt(now - 60_000),
    expiresAt: BigInt(now + lifeMs),
    ethRefNumber: 0n,
    ethRefHash: ZERO32,
    feeMode: 3,
    sponsorRef: ZERO32,
    maxWork: REMOVE_WORK,
    tipPerRU: 0n,
  };
  const txOf = (maxFee: bigint) => ({
    networkId: TX_NETWORK,
    header: txHeader({ ...fields, maxFee }),
    op: IDENTITY_REMOVE,
    body: { wallet: removing },
  });
  // Every header field is fixed in width: the bytes at maxFee 0 give the
  // size.
  const size = encodeUnsignedTx(txOf(0n)).length + SIGNATURE_BYTES;
  const worst = BigInt(size) * BYTE_FEE + REMOVE_WORK * RU_FEE;
  const maxFee = (worst * 9n) / 4n;
  const tx = txOf(maxFee);
  // The typed data's header: u64 and up as strings.
  const header = {
    ...fields,
    nonce: fields.nonce.toString(),
    notBefore: fields.notBefore.toString(),
    expiresAt: fields.expiresAt.toString(),
    ethRefNumber: "0",
    maxFee: maxFee.toString(),
    maxWork: REMOVE_WORK.toString(),
    tipPerRU: "0",
  };
  const { tipPerRU, ...envelopeHeader } = header;
  const primaryType = IDENTITY_REMOVE.primaryType;
  return {
    txId: txIdOf(tx),
    opType: IDENTITY_REMOVE.opType,
    opName: IDENTITY_REMOVE.name,
    opVersion: 1,
    typedData: {
      domain: { name: "6529 Network", version: "1", salt: TX_NETWORK },
      primaryType,
      types: {
        EIP712Domain: [
          { name: "name", type: "string" },
          { name: "version", type: "string" },
          { name: "salt", type: "bytes32" },
        ],
        ...pinnedTypes(primaryType),
      },
      message: { header, body: asked },
    },
    unsigned: toHex(encodeUnsignedTx(tx)),
    envelope: {
      networkId: TX_NETWORK,
      header: { ...envelopeHeader, tipPerRu: tipPerRU },
    },
    signatures: [{ role: 0, keyType: 1, signer }],
    fee: {
      maxWork: header.maxWork,
      worst: worst.toString(),
      maxFee: header.maxFee,
      sizeBytes: size,
    },
    feePayer: { kind: "wallet", account: signer },
    sponsorApproval: null,
    handleClaimTdh: null,
    readAt: READ.height,
    walletPolicy: false,
  };
}

interface Setup {
  readonly wallet: InstalledScriptedWallet;
  readonly state: TxGatewayState;
  readonly me: string;
  readonly outside: Set<string>;
  readonly removals: Record<string, unknown>[];
  readonly unanswered: Set<string>;
}

/**
 * The control read and the removal's draft. Registered after the pack's
 * gateway, so it is asked first; anything else goes on to the gateway.
 */
async function answerIdentityReads(page: Page, setup: Setup) {
  const control = `/v1/identities/${NORTH_ID}/control`;
  await page.route(`${TX_GATEWAY}/**`, async (route) => {
    const request = route.request();
    const where = new URL(request.url()).pathname.toLowerCase();
    if (request.method() === "GET" && where === control) {
      await route.fulfill({
        headers: CORS,
        json: { read: READ, data: controlRead(setup.me) },
      });
      return;
    }
    if (request.method() === "POST" && where === "/v1/draft") {
      const asked = request.postDataJSON() as Record<string, unknown>;
      if (asked["opType"] === IDENTITY_REMOVE.name) {
        setup.removals.push(asked);
        await route.fulfill({
          headers: CORS,
          json: { read: READ, data: removalDraft(asked, Date.now()) },
        });
        return;
      }
    }
    await route.fallback();
  });
}

/**
 * Keep the signed-in wallets and chain identity the same in both cases.
 * A matching site handle opens the profile. Without one the wallet can
 * still manage its chain identity at /network/identity.
 */
async function answerSignedInIdentity(
  page: Page,
  me: string,
  handle: string | null
) {
  await page.route(
    (url) => url.pathname.toLowerCase() === `/api/identities/${me}`,
    async (route) => {
      if (route.request().method() !== "GET") {
        await route.fallback();
        return;
      }
      const response = await route.fetch();
      const identity = (await response.json()) as Record<string, unknown>;
      await route.fulfill({
        response,
        json: {
          ...identity,
          query: handle ?? me,
          handle,
          normalised_handle: handle,
          display: handle ?? me,
          primary_address: me,
          primary_wallet: me,
          wallets: [me, SECOND].map((wallet) => ({
            wallet,
            display: wallet,
            tdh: 0,
            rep: 0,
            cic: 0,
          })),
        },
      });
    }
  );
}

/**
 * A fresh throwaway wallet, signed in through the sandbox's per-browser dev
 * wallet and installed as an injected wallet; the gateway answered here;
 * every other host blocked.
 */
async function setUp(
  page: Page,
  context: BrowserContext,
  handle: string | null
): Promise<Setup> {
  const key = ScriptedWalletKey.random();
  const me = key.address.toLowerCase();
  const wallet = await installScriptedWallet(context, key);
  const setup: Setup = {
    wallet,
    state: txGatewayState(me),
    me,
    outside: new Set<string>(),
    removals: [],
    unanswered: new Set<string>(),
  };
  await page.route("**/*", async (route) => {
    const host = new URL(route.request().url()).hostname;
    if (LOCAL_HOSTS.has(host)) {
      await route.fallback();
      return;
    }
    setup.outside.add(host);
    await route.abort("blockedbyclient");
  });
  await routeAppKitHostedReads(page);
  await answerTxGateway(page, setup.state);
  await answerIdentityReads(page, setup);
  await answerSignedInIdentity(page, me, handle);
  await page.route("**/api/open-graph**", (route) =>
    route.fulfill({ json: {} })
  );
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (url.origin === TX_GATEWAY && response.status() === 404) {
      setup.unanswered.add(`${response.request().method()} ${url.pathname}`);
    }
  });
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
  return setup;
}

/** Connects the scripted wallet through the page's own Connect wallet. */
async function connect(page: Page) {
  const section = page.getByRole("main").locator("#chain-identity-connect");
  await expect(section).toBeVisible({ timeout: UI_TIMEOUT });
  const option = page
    .getByTestId(`wallet-selector-${SCRIPTED_WALLET_RDNS}`)
    .or(page.getByRole("button", { name: SCRIPTED_WALLET_NAME }))
    .first();
  // The first click loads the wallet stack: click again only while the
  // modal is still absent.
  await expect(async () => {
    if (!(await option.isVisible())) {
      await section
        .getByRole("button", { name: "Connect wallet" })
        .click({ timeout: 10_000 });
    }
    await expect(option).toBeVisible({ timeout: 20_000 });
  }, "the wallet modal did not list the scripted wallet").toPass({
    timeout: 180_000,
    intervals: [1_000],
  });
  await option.click();
  await expect(section).toHaveCount(0, { timeout: UI_TIMEOUT });
}

/** The whole page, the screen at `check` and `wallets`, each a PNG. */
async function render(
  page: Page,
  width: string,
  shown: { readonly check: Locator; readonly wallets: Locator },
  unanswered: ReadonlySet<string>
) {
  if (RENDER_DIR === null) {
    return;
  }
  fs.mkdirSync(RENDER_DIR, { recursive: true });
  await page
    .waitForLoadState("networkidle", { timeout: 10_000 })
    .catch(() => {});
  const name = `identity-leave-confirm-${width}`;
  await page.screenshot({
    path: path.join(RENDER_DIR, `${name}.png`),
    fullPage: true,
  });
  await shown.check.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(RENDER_DIR, `${name}-check.png`) });
  await shown.wallets.screenshot({
    path: path.join(RENDER_DIR, `${name}-wallets.png`),
  });
  fs.appendFileSync(
    path.join(RENDER_DIR, "INDEX.txt"),
    [
      `${name}.png: The identity page with Leave this identity at its confirm: the check before signing, the note on leaving, the fee and Sign with wallet.`,
      `${name}-check.png: The screen at the check.`,
      `${name}-wallets.png: The Wallets section alone.`,
      "",
    ].join("\n")
  );
  fs.appendFileSync(
    path.join(RENDER_DIR, "UNANSWERED.txt"),
    `${width}: ${[...unanswered].sort().join(", ") || "none"}\n`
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
  test.describe(`Identity page confirm @auth @local-only at ${width.name}`, () => {
    test.use({
      viewport: width.viewport,
      isMobile: width.mobile,
      hasTouch: width.mobile,
      deviceScaleFactor: width.scale,
      devRoutes: ["/network/identity"],
    });

    test("A matching site handle opens the identity profile", async ({
      page,
      context,
    }) => {
      test.setTimeout(240_000);
      const setup = await setUp(page, context, NORTHLIGHT.handle);
      await page.goto("/network/identity", { timeout: 240_000 });
      await expect(page).toHaveURL(`/${NORTHLIGHT.handle}`, {
        timeout: UI_TIMEOUT,
      });
      expect(setup.removals).toHaveLength(0);
      expect(setup.state.submits).toHaveLength(0);
    });

    test("Leave this identity: the check before signing sits above Sign with wallet", async ({
      page,
      context,
    }) => {
      test.setTimeout(240_000);
      const setup = await setUp(page, context, null);
      await page.goto("/network/identity", { timeout: 240_000 });
      await connect(page);

      const wallets = page.getByRole("main").locator("#chain-identity-wallets");
      await expect(
        wallets.getByText("This wallet can leave by signing for itself.")
      ).toBeVisible({ timeout: UI_TIMEOUT });
      await wallets
        .getByRole("button", { name: "Leave this identity" })
        .click();

      const check = wallets.getByRole("region", { name: "Before you sign" });
      await expect(check).toBeVisible({ timeout: UI_TIMEOUT });
      await expect(check).toContainText("Once you sign, its record reads:");
      await expect(check).toContainText(/remove the wallet/);
      await expect(check).toContainText(
        "Your wallet asks you to sign a message."
      );
      await expect(
        wallets.getByText(
          /^Once this wallet leaves, it no longer signs for your identity/
        )
      ).toBeVisible();
      await expect(
        wallets.getByText(
          /^Fee: at most .+ \$fake6529, from this wallet's balance\.$/
        )
      ).toBeVisible();
      await expect(
        wallets.getByRole("button", { name: "Sign with wallet" })
      ).toBeVisible();

      // One draft, for this wallet leaving northlight.
      expect(setup.removals).toHaveLength(1);
      const [asked] = setup.removals;
      expect(String(asked?.["principal"]).toLowerCase()).toBe(NORTH_ID);
      expect(String(asked?.["signer"]).toLowerCase()).toBe(setup.me);
      expect(asked?.["body"]).toEqual({ wallet: setup.me });

      await checkPage(page, setup, width.viewport.width);
      await render(page, width.name, { check, wallets }, setup.unanswered);

      // Cancel closes the confirm: nothing was signed or sent.
      await wallets.getByRole("button", { name: "Cancel" }).click();
      await expect(check).toHaveCount(0);
      expect(
        setup.wallet.typedDataSignatures(IDENTITY_REMOVE.primaryType)
      ).toHaveLength(0);
      expect(setup.state.submits).toHaveLength(0);
    });
  });
}

// A document navigation exercises the missing-site layout and metadata,
// then the open tab must retract a replaced block without a reload.
test("Completed identity stays read only until the site maps it", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(540_000);
  await page.setViewportSize({ width: 390, height: 835 });
  await hideNextDevOverlay(context);
  await page.route("**/*", (route) =>
    LOCAL_HOSTS.has(new URL(route.request().url()).hostname)
      ? route.fallback()
      : route.abort("blockedbyclient")
  );
  const principal = "0x" + "d7".repeat(32);
  const api = getSandboxApiOrigin(baseURL);
  let read = {
    network: TX_NETWORK,
    height: 101,
    root: "0x" + "ae".repeat(32),
    finalized_height: 100,
    created_height: 101,
    chain_id: principal,
    rep: 112,
    cic: 31,
    level: null,
  };
  const headers = {
    "access-control-allow-origin": new URL(baseURL!).origin,
    "access-control-allow-credentials": "true",
  };
  let withdrawn = false;
  await page.route(`${api}/api/identities/${principal}/completed`, (route) =>
    route.fulfill({
      headers,
      status: withdrawn ? 404 : 200,
      json: withdrawn ? { error: "unavailable" } : read,
    })
  );
  await page.route(`${TX_GATEWAY}/v1/status`, (route) =>
    route.fulfill({
      headers,
      json: {
        data: {
          ready: true,
          head: read,
          finalized: { height: read.finalized_height },
        },
      },
    })
  );
  await page.route(`${TX_GATEWAY}/v1/identities/${principal}/txs**`, (route) =>
    route.fulfill({
      headers,
      json: {
        read,
        next: null,
        data: {
          principalId: principal,
          wallets: [],
          asOf: { height: read.height, root: read.root },
          more: false,
          complete: true,
          transactions: [],
        },
      },
    })
  );
  await page.goto(`/${principal}/history`, { timeout: 480_000 });
  const main = page
    .getByRole("main")
    .getByRole("heading", { level: 1, name: "6529 Network identity" })
    .locator("xpath=ancestor::*[@data-completed-identity][1]");
  await expect(main.getByText("No transactions yet.")).toBeVisible({
    timeout: 60_000,
  });
  await expect(main.getByText(/creation is not final/)).toBeVisible();
  await expect(main.getByText("112")).toBeVisible();
  await expect(
    page
      .getByRole("main", { includeHidden: true })
      .locator("[data-profile-shell]")
  ).toHaveCount(0);
  await expect(main.getByRole("button")).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  read = { ...read, root: "0x" + "be".repeat(32), rep: 315 };
  await expect(main.getByText("315")).toBeVisible({ timeout: 15_000 });
  await expect(main.getByText("112")).toHaveCount(0);
  read = { ...read, finalized_height: 101 };
  await expect(main.getByText(/Creation confirmed/)).toBeVisible({
    timeout: 15_000,
  });
  await expect(main.getByText("No transactions yet.")).toBeVisible();
  withdrawn = true;
  read = { ...read, height: 102, root: "0x" + "bf".repeat(32) };
  const refresh = main.getByRole("button", { name: "Refresh identity" });
  await expect(refresh).toBeVisible({ timeout: 15_000 });
  await expect(main.getByText(principal)).toHaveCount(0);
  await expect(main.getByText("315")).toHaveCount(0);
  await expect(main.getByText("No transactions yet.")).toHaveCount(0);
  withdrawn = false;
  await refresh.click();
  await expect(main.getByText("315")).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(new RegExp(principal + "/history$"));
});
