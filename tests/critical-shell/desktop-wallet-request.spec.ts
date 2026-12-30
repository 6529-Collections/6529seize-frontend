import type { Page } from "@playwright/test";
import { privateKeyToAccount } from "viem/accounts";
import {
  encodeFunctionData,
  type Hex,
  numberToHex,
  parseAbiItem,
  toHex,
} from "viem";

import { expect, test } from "../testHelpers";
import { routeAppKitHostedReads } from "../support/appKitHostedReads";
import {
  installScriptedWallet,
  SCRIPTED_WALLET_NAME,
  SCRIPTED_WALLET_RDNS,
  ScriptedWalletKey,
} from "../support/scriptedWallet";
import {
  buildWalletRequestFragment,
  encodeWalletRequestEnvelope,
  WALLET_REQUEST_TTL_MS,
  WALLET_TRANSACTION_TTL_MS,
  walletRequestCode,
} from "../../lib/desktop/wallet-forwarding";
import { WALLET_MESSAGE_TTL_MS } from "../../lib/desktop/walletMessageTtl";

// 6529 Desktop's browser page for a forwarded wallet request: a request the
// shell signed opens in the system browser at the app's local origin. The
// browser-specific risks covered here: the fragment leaves the address bar
// before anything loads, the envelope signature verifies with the browser's
// own crypto, and nothing is offered to sign without a valid shell
// signature. No wallet is connected and nothing is signed.

// Public development keys (Hardhat/Anvil accounts 0 and 1); never funded.
const shell = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);
const stranger = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
);
const ADDRESS = "0x1111111111111111111111111111111111111111";
const ID = "Q".repeat(43);
const SIGNER_ROUTE = "**/browser-connector/signer";
const LOCAL_ORIGIN = /^http:\/\/localhost:\d{1,5}$/;

/** A structured drop signature, as the app builds it at this origin. */
function dropMessage(origin: string): string {
  const issuedAt = new Date();
  const api = new URL(process.env["API_ENDPOINT"] || "http://localhost:3000");
  return [
    "6529 Action",
    "Version: 2",
    `Audience: ${api.host.toLowerCase()}`,
    `Domain: ${new URL(origin).host}`,
    `Client Origin: ${origin}`,
    `Wallet: ${ADDRESS}`,
    "Chain ID: 1",
    `Issued At: ${issuedAt.toISOString()}`,
    `Expiration Time: ${new Date(issuedAt.getTime() + WALLET_MESSAGE_TTL_MS).toISOString()}`,
    "Nonce: 00000000-0000-4000-8000-000000000001",
    "Action: create_drop",
    `Payload Hash: ${"ab".repeat(32)}`,
    "Purpose: Sign this message to create a 6529 drop.",
  ].join("\n");
}

async function signedFragment(
  origin: string,
  message: string,
  envelopeOrigin = origin
) {
  const now = Date.now();
  const bytes = encodeWalletRequestEnvelope({
    v: 1,
    id: ID,
    scheme: "localcore6529",
    origin: envelopeOrigin,
    issuedAt: now,
    expiresAt: now + WALLET_REQUEST_TTL_MS,
    request: {
      method: "personal_sign",
      params: [toHex(message), ADDRESS],
      address: ADDRESS,
      chainId: 1,
    },
  });
  const fragment = buildWalletRequestFragment(
    bytes,
    await shell.signMessage({ message: { raw: bytes } })
  );
  if (fragment === null) throw new Error("fragment too large");
  return fragment;
}

/** The subscriptions top-up address (on the transaction allow-list). */
const SUBSCRIPTIONS = "0xcaac2b43b1b40edbfaddb5aebde9a90a27e1a3be";
/** The Memes contract (ERC-1155 transfers are on the allow-list). */
const MEMES = "0x33fd426905f149f8376e227d0c9d3340aad17af1";
/** A placeholder transfer recipient. */
const RECIPIENT = "0xab5801a7d398351b8be11c439e05c5b3259aec9b";

/**
 * A shell-signed transaction request: `value` wei to `to` with call data
 * `data` (a plain send by default) on `chainId`.
 */
async function signedTransactionFragment(
  origin: string,
  to: string,
  value: bigint,
  data: Hex = "0x",
  chainId = 1
) {
  const now = Date.now();
  const bytes = encodeWalletRequestEnvelope({
    v: 1,
    id: ID,
    scheme: "localcore6529",
    origin,
    issuedAt: now,
    expiresAt: now + WALLET_TRANSACTION_TTL_MS,
    request: {
      method: "eth_sendTransaction",
      params: [{ from: ADDRESS, to, data, value: numberToHex(value) }],
      address: ADDRESS,
      chainId,
    },
  });
  const fragment = buildWalletRequestFragment(
    bytes,
    await shell.signMessage({ message: { raw: bytes } })
  );
  if (fragment === null) throw new Error("fragment too large");
  return fragment;
}

type JsonRpcCall = {
  readonly id: number;
  readonly method: string;
  readonly params?: readonly unknown[];
};

/** Read answers: the chain, and a call check that goes through. */
const RPC_RESULTS: Readonly<Record<string, string>> = {
  eth_chainId: "0x1",
  eth_call: "0x",
};

/** Whether `call` is the page's call check of a transaction to `to`. */
function isCallCheck(call: JsonRpcCall, to: string): boolean {
  const [transaction] = call.params ?? [];
  return (
    call.method === "eth_call" &&
    typeof transaction === "object" &&
    transaction !== null &&
    String((transaction as { to?: unknown }).to).toLowerCase() === to
  );
}

/**
 * Answers the page's read client (rpc.walletconnect.org) locally and counts
 * the call checks of a transaction to `to`.
 */
async function routeReadRpc(page: Page, to: string) {
  let callChecks = 0;
  const isRpcEndpoint = (url: URL) =>
    url.hostname === "rpc.walletconnect.org" &&
    (url.pathname === "/v1" || url.pathname === "/v1/");
  await page.route(isRpcEndpoint, async (route) => {
    if (route.request().method() !== "POST") {
      await route.fallback();
      return;
    }
    const payload = route.request().postDataJSON() as
      | JsonRpcCall
      | JsonRpcCall[];
    const calls = Array.isArray(payload) ? payload : [payload];
    callChecks += calls.filter((call) => isCallCheck(call, to)).length;
    const respond = ({ id, method }: JsonRpcCall) => {
      const result = RPC_RESULTS[method];
      return result === undefined
        ? {
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `${method} is not answered here` },
          }
        : { jsonrpc: "2.0", id, result };
    };
    await route.fulfill({
      json: Array.isArray(payload) ? payload.map(respond) : respond(payload),
    });
  });
  return { callChecks: () => callChecks };
}

test.describe("Desktop wallet request page", () => {
  // The first test here is often the first page a fresh dev server compiles.
  test.use({ devRoutes: ["/browser-connector"] });

  test.beforeEach(({ baseURL }) => {
    // The page accepts only 6529 Desktop's local origin.
    test.skip(
      !baseURL || !LOCAL_ORIGIN.test(new URL(baseURL).origin),
      "Runs only against a local server (http://localhost:<port>)."
    );
  });

  test("shows a shell-signed request and removes it from the address bar", async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin;
    const message = dropMessage(origin);
    await page.route(SIGNER_ROUTE, (route) =>
      route.fulfill({ json: { signer: shell.address } })
    );

    await page.goto(
      `/browser-connector${await signedFragment(origin, message)}`
    );

    await expect(
      page.getByRole("heading", { name: "Sign for 6529 Desktop" })
    ).toBeVisible();
    await expect(page.getByText(walletRequestCode(ID))).toBeVisible();
    await expect(page.getByText(/Create a 6529 drop/)).toBeVisible();
    await expect(page.getByRole("main").locator("pre")).toHaveText(message);
    await expect.poll(() => new URL(page.url()).hash).toBe("");
    // No wallet is connected: the page asks for one and offers no Sign.
    await expect(
      page.getByRole("button", { name: "Connect wallet" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Sign in wallet" })
    ).toHaveCount(0);
  });

  test("offers nothing to sign when another key signed the request", async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin;
    await page.route(SIGNER_ROUTE, (route) =>
      route.fulfill({ json: { signer: stranger.address } })
    );

    await page.goto(
      `/browser-connector${await signedFragment(origin, dropMessage(origin))}`
    );

    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "did not get a valid request"
    );
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
    await expect.poll(() => new URL(page.url()).hash).toBe("");
  });

  test("offers nothing to sign for a request made for another origin", async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin;
    const port = Number(new URL(origin).port || "80");
    const otherOrigin = `http://localhost:${port === 65535 ? port - 1 : port + 1}`;
    await page.route(SIGNER_ROUTE, (route) =>
      route.fulfill({ json: { signer: shell.address } })
    );

    await page.goto(
      `/browser-connector${await signedFragment(
        origin,
        dropMessage(origin),
        otherOrigin
      )}`
    );

    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "did not get a valid request"
    );
    await expect(page.getByRole("main").getByRole("button")).toHaveCount(0);
    await expect.poll(() => new URL(page.url()).hash).toBe("");
  });

  test("shows an allow-listed transaction decoded from the signed request", async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin;
    await page.route(SIGNER_ROUTE, (route) =>
      route.fulfill({ json: { signer: shell.address } })
    );

    await page.goto(
      `/browser-connector${await signedTransactionFragment(
        origin,
        SUBSCRIPTIONS,
        65_290_000_000_000_000n
      )}`
    );

    const main = page.getByRole("main");
    await expect(
      main.getByText("Top up your Memes subscription balance")
    ).toBeVisible();
    await expect(main.getByText(/6529 subscriptions wallet/)).toBeVisible();
    await expect(
      main.getByRole("link", {
        name: "0xCaAc2b43b1b40eDBFAdDB5aebde9A90a27E1A3be",
      })
    ).toBeVisible();
    await expect(main.getByText(/^0\.06529 ETH/)).toBeVisible();
    await expect.poll(() => new URL(page.url()).hash).toBe("");
    // No wallet is connected: the page asks for one and offers no Send.
    await expect(
      main.getByRole("button", { name: "Connect wallet" })
    ).toBeVisible();
    await expect(
      main.getByRole("button", { name: "Send in wallet" })
    ).toHaveCount(0);
  });

  test("keeps the transaction on screen when Connect wallet loads the wallet stack", async ({
    context,
    page,
    baseURL,
  }) => {
    // The first Connect click fetches (in dev, compiles) the wallet stack.
    test.setTimeout(180_000);
    const origin = new URL(baseURL!).origin;
    await page.route(SIGNER_ROUTE, (route) =>
      route.fulfill({ json: { signer: shell.address } })
    );
    const rpc = await routeReadRpc(page, SUBSCRIPTIONS);
    await routeAppKitHostedReads(page);
    // An injected test wallet (EIP-6963) for the modal to list. It is never
    // picked: nothing is connected or signed.
    await installScriptedWallet(context, ScriptedWalletKey.random());

    await page.goto(
      `/browser-connector${await signedTransactionFragment(
        origin,
        SUBSCRIPTIONS,
        65_290_000_000_000_000n
      )}`
    );

    const main = page.getByRole("main");
    const title = main.getByText("Top up your Memes subscription balance");
    const checked = main.getByText(
      "Checked: this transaction would go through now."
    );
    await expect(title).toBeVisible();
    // The check with the page's read-only client has answered.
    await expect(checked).toBeVisible();
    const checksBeforeConnect = rpc.callChecks();
    expect(checksBeforeConnect).toBeGreaterThan(0);

    const connect = main.getByRole("button", { name: "Connect wallet" });
    const walletOption = page
      .getByTestId(`wallet-selector-${SCRIPTED_WALLET_RDNS}`)
      .or(page.getByRole("button", { name: SCRIPTED_WALLET_NAME }))
      .first();
    // Loading the wallet stack replaces the page's read-only wagmi config
    // with the wallet adapter's, so the page's read client changes while the
    // transaction is on screen. Click again only while the modal is absent.
    // A failed assertion here would only be retried, so a transaction view
    // that left the screen ends the loop and fails right after it.
    let viewLeft = false;
    await expect(async () => {
      if (!(await title.isVisible())) {
        viewLeft = true;
        return;
      }
      if (!(await walletOption.isVisible())) {
        await connect.click({ timeout: 10_000 });
      }
      await expect(walletOption).toBeVisible({ timeout: 20_000 });
    }, "the wallet modal did not list the scripted wallet (EIP-6963)").toPass({
      timeout: 120_000,
      intervals: [1_000],
    });
    expect(
      viewLeft,
      "the transaction view left the screen after Connect wallet"
    ).toBe(false);

    // The view stayed, and its call check ran again with the new client.
    await expect(title).toBeVisible();
    await expect(main.getByText(/^0\.06529 ETH/)).toBeVisible();
    await expect
      .poll(rpc.callChecks, {
        message: "the call check did not run again with the new read client",
      })
      .toBeGreaterThan(checksBeforeConnect);
    await expect(checked).toBeVisible();
  });

  // Sepolia-only page variants (provenance publishing, Safe transactions)
  // are covered by the Jest panel tests: this build configures mainnet only
  // (no DROP_FORGE_TESTNET), so the page cannot show a Sepolia request here.
  test("shows an NFT transfer's recipient in full with its confirmation", async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin;
    await page.route(SIGNER_ROUTE, (route) =>
      route.fulfill({ json: { signer: shell.address } })
    );
    // The recipient's 6529 profile, as 6529's profile data would answer.
    await page.route(`**/api/identities/${RECIPIENT}`, (route) =>
      route.fulfill({ json: { handle: "transferTarget" } })
    );

    await page.goto(
      `/browser-connector${await signedTransactionFragment(
        origin,
        MEMES,
        0n,
        encodeFunctionData({
          abi: [
            parseAbiItem(
              "function safeBatchTransferFrom(address from,address to,uint256[] ids,uint256[] amounts,bytes data)"
            ),
          ],
          args: [ADDRESS, RECIPIENT, [412n], [1n], "0x"],
        })
      )}`
    );

    const main = page.getByRole("main");
    await expect(main.getByText("Transfer several NFTs")).toBeVisible();
    const recipient = main.getByLabel(
      "0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B"
    );
    await expect(recipient).toBeVisible();
    await expect(recipient).toHaveAttribute("dir", "ltr");
    await expect(recipient.getByText("Ab58", { exact: true })).toBeVisible();
    const profileName = main.getByText("transferTarget", { exact: true });
    await expect(profileName).toBeVisible();
    await expect(profileName).toHaveAttribute("dir", "auto");
    await expect(main).toContainText("6529 profile: transferTarget");
    await expect(main.getByText(/not part of the transaction/)).toBeVisible();
    await expect(
      main.getByRole("checkbox", {
        name: "I checked that this is the right recipient. Transfers cannot be undone.",
      })
    ).not.toBeChecked();
    await expect(
      main.getByRole("button", { name: "Send in wallet" })
    ).toHaveCount(0);
  });

  test("refuses a transaction outside the allow-list", async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin;
    await page.route(SIGNER_ROUTE, (route) =>
      route.fulfill({ json: { signer: shell.address } })
    );

    await page.goto(
      `/browser-connector${await signedTransactionFragment(
        origin,
        stranger.address.toLowerCase(),
        1n
      )}`
    );

    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "will not ask your wallet to send this transaction"
    );
    await expect(
      page.getByRole("main").getByRole("button", { name: "Send in wallet" })
    ).toHaveCount(0);
  });
});
