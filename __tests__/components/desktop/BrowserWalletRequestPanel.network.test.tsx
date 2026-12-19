/**
 * @jest-environment-options {"url": "http://localhost:6529/browser-connector"}
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { privateKeyToAccount } from "viem/accounts";
import { sha256, stringToBytes } from "viem";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import {
  buildNetworkVectors,
  NETWORK_VECTOR_ID,
  NETWORK_VECTOR_NOW,
  NETWORK_VECTOR_WALLET,
} from "@/__tests__/fixtures/desktop-wallet-network/vectors";
import BrowserWalletRequestPanel from "@/components/desktop/BrowserWalletRequestPanel";
import * as decisionAdminChecks from "@/lib/desktop/wallet-network/decisionAdmin";
import * as networkNames from "@/lib/desktop/wallet-network/names";
import {
  buildWalletRequestFragment,
  WALLET_REQUEST_TTL_MS,
  type WalletRequestEnvelope,
} from "@/lib/desktop/wallet-forwarding";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

// Public development key (Hardhat/Anvil account 0); never funded.
const shell = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);

const ID = "Q".repeat(43);
const SIGNATURE = `0x${"ab".repeat(65)}`;

const signTypedDataAsync = jest.fn();
const signMessageAsync = jest.fn();
const assign = jest.fn();
const config = { chains: [{ id: 1 }, { id: 11_155_111 }] };
const account = {
  isConnected: true,
  address: NETWORK_VECTOR_WALLET,
  chainId: 1,
};

jest.mock("wagmi", () => ({
  useAccount: () => account,
  useConfig: () => config,
  useSignMessage: () => ({ signMessageAsync }),
  useSignTypedData: () => ({ signTypedDataAsync }),
  useSwitchChain: () => ({ switchChainAsync: jest.fn() }),
  useSendTransaction: () => ({ sendTransactionAsync: jest.fn() }),
  usePublicClient: () => ({}),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect: jest.fn() }),
}));
jest.mock("@/helpers/desktop-navigation", () => ({
  loadDesktopUrlInPlace: (url: string) => assign(url),
}));

async function fragmentFor(name: string): Promise<string> {
  const vector = buildNetworkVectors().find((item) => item.name === name);
  if (!vector) throw new Error(name);
  return fragmentForRequest(vector.method, [...vector.params]);
}

async function fragmentForRequest(
  method: string,
  params: string[]
): Promise<string> {
  const issuedAt = Date.now();
  const envelope: WalletRequestEnvelope = {
    v: 1,
    id: ID,
    scheme: "localcore6529",
    origin: globalThis.location.origin,
    issuedAt,
    expiresAt: issuedAt + WALLET_REQUEST_TTL_MS,
    request: {
      method,
      params,
      address: NETWORK_VECTOR_WALLET,
      chainId: 1,
    },
  };
  const bytes = new TextEncoder().encode(JSON.stringify(envelope));
  const fragment = buildWalletRequestFragment(
    bytes,
    await shell.signMessage({ message: { raw: bytes } })
  );
  if (fragment === null) throw new Error("fragment too large");
  return fragment;
}

/** This build's network and a gateway to read from. */
const NETWORK_ENV = {
  NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID,
  NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
};
/** The gateway's answer: fees are paid in $fake6529. */
const FEE_TOKEN_ANSWER = {
  data: {
    currencyAsset:
      "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e",
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, "now").mockReturnValue(NETWORK_VECTOR_NOW);
  setTestPublicEnv(NETWORK_ENV);
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const path = new URL(String(input), "http://localhost").pathname;
    return {
      ok: true,
      json: async () =>
        path === "/v1/ops" ? FEE_TOKEN_ANSWER : { signer: shell.address },
    };
  }) as unknown as typeof fetch;
  signTypedDataAsync.mockResolvedValue(SIGNATURE);
  signMessageAsync.mockResolvedValue(SIGNATURE);
});

afterEach(() => {
  jest.restoreAllMocks();
  setTestPublicEnv({});
});

describe("BrowserWalletRequestPanel: 6529 Network", () => {
  it("shows a handle claim with its identity and fee, then signs it", async () => {
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("handle-claim")} />
    );
    expect(
      await screen.findByText("Change your handle from oldhandle to newhandle.")
    ).toBeInTheDocument();
    // The identity line, and again under every signed field.
    expect(screen.getAllByText(`0x${"11".repeat(32)}`)).toHaveLength(2);
    expect(
      screen.getByText(
        "At most 0.00225 $fake6529. You pay only what the change uses, with no tip."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/It cannot move ETH or NFTs\./)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Signing costs nothing and sends no transaction/)
    ).not.toBeInTheDocument();
    // Whether it can be changed afterwards, and what $fake6529 is.
    expect(
      screen.getByText(/Your old handle is then held for 30 days/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/\$fake6529 is the token that pays 6529 Network fees/)
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Sign in wallet" })
    );
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(signTypedDataAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        account: NETWORK_VECTOR_WALLET,
        domain: { name: "6529 Network", version: "1", salt: NETWORK_VECTOR_ID },
        primaryType: "HandleClaim",
      })
    );
    expect(assign.mock.calls[0]?.[0]).toMatch(
      /^localcore6529:\/\/wallet\?data=/
    );
    // What was signed, and what happens next.
    expect(
      await screen.findByText(
        /^Signed: Change your handle from oldhandle to newhandle\. 6529 Desktop now sends it to the 6529 Network/
      )
    ).toBeInTheDocument();
  });

  it("names what a session-key grant allows", async () => {
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("capability-grant")} />
    );
    expect(
      await screen.findByText(
        /will be able to sign changes to your identity details, votes, poll answers, and REP and NIC ratings for your identity/
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/spend up to 0.9 \$fake6529/)).toBeInTheDocument();
    // The cost line names the fee budget too, not only the network fee.
    expect(
      screen.getByText(/the key can spend up to the fee budget above/)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/can cost at most the network fee shown/)
    ).not.toBeInTheDocument();
    // The whole key, wrapped on its own line, with a copy control, and where
    // to turn it off.
    // Under the key notice, and again under every signed field.
    const keyText =
      "0xf611cbbd98ddf335a99e62e7da1918ec1459662cf5bae25653ee39c24200abcc";
    expect(
      screen.getAllByText(keyText).find((node) => node.tagName === "CODE")
    ).toHaveClass("tw-break-all");
    expect(
      screen.getByRole("button", { name: "Copy key" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/choose Turn off under Sign on this browser/)
    ).toBeInTheDocument();
  });

  describe("copying the session key", () => {
    const KEY =
      "0xf611cbbd98ddf335a99e62e7da1918ec1459662cf5bae25653ee39c24200abcc";
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");

    const setClipboard = (value: unknown) => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value,
      });
    };

    afterEach(() => {
      if (original === undefined) {
        Reflect.deleteProperty(navigator, "clipboard");
      } else {
        Object.defineProperty(navigator, "clipboard", original);
      }
    });

    it("copies the whole key and says so", async () => {
      const writeText = jest.fn().mockResolvedValue(undefined);
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("capability-grant")}
        />
      );
      // user-event installs its own clipboard stub; replace it after setup.
      const user = userEvent.setup();
      setClipboard({ writeText });
      await user.click(await screen.findByRole("button", { name: "Copy key" }));
      expect(writeText).toHaveBeenCalledWith(KEY);
      expect(await screen.findByText("Copied")).toBeInTheDocument();
    });

    it("says so when the browser refuses the copy", async () => {
      const writeText = jest.fn().mockRejectedValue(new Error("denied"));
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("capability-grant")}
        />
      );
      const user = userEvent.setup();
      setClipboard({ writeText });
      await user.click(await screen.findByRole("button", { name: "Copy key" }));
      await waitFor(() => expect(writeText).toHaveBeenCalled());
      expect(screen.queryByText("Copied")).not.toBeInTheDocument();
      expect(
        await screen.findByText("Couldn't copy. Select the key to copy it.")
      ).toBeInTheDocument();
    });

    it("leaves the key selectable when there is no clipboard", async () => {
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("capability-grant")}
        />
      );
      const user = userEvent.setup();
      Reflect.deleteProperty(navigator, "clipboard");
      expect("clipboard" in navigator).toBe(false);
      await user.click(await screen.findByRole("button", { name: "Copy key" }));
      expect(screen.queryByText("Copied")).not.toBeInTheDocument();
      expect(
        await screen.findByText("Couldn't copy. Select the key to copy it.")
      ).toBeInTheDocument();
      expect(
        screen.getAllByText(KEY).find((node) => node.tagName === "CODE")
      ).toBeInTheDocument();
    });
  });

  it("names the entry, its wave and the identities from 6529 Network data", async () => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID,
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
    });
    const answers: Record<string, unknown> = {
      [`/v1/identities/0x${"11".repeat(32)}`]: { data: { handle: "voter" } },
      [`/v1/identities/0x${"aa".repeat(32)}`]: { data: { handle: "artist" } },
      [`/v1/entries/0x${"e1".repeat(32)}`]: {
        data: { number: 12345, author: `0x${"aa".repeat(32)}` },
      },
      [`/v1/decisions/0x${"d1".repeat(32)}`]: {
        data: { waveId: `0x${"05".repeat(32)}` },
      },
      [`/v1/waves/0x${"05".repeat(32)}`]: {
        data: { legacyId: "1671d298-91fa-4b9f-9600-900dfbb057cf" },
      },
      // Free text from the wave's creator, with a hidden right-to-left override.
      "/api/waves/1671d298-91fa-4b9f-9600-900dfbb057cf": {
        name: "Main\u202e Stage",
      },
      "/v1/ops": FEE_TOKEN_ANSWER,
      "/browser-connector/signer": { signer: shell.address },
    };
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      // Exact paths: a wrong API or gateway path finds nothing.
      const path = new URL(String(input), "http://localhost").pathname;
      const key = Object.keys(answers).find((k) => path === k);
      return {
        ok: key !== undefined,
        json: async () => (key === undefined ? {} : answers[key]),
      };
    }) as unknown as typeof fetch;
    render(<BrowserWalletRequestPanel hash={await fragmentFor("vote-set")} />);
    // The entry number in the reader's number format.
    expect(
      await screen.findByText(
        (_, node) =>
          node?.tagName === "LI" &&
          node.textContent === "6529 Network entry #12,345 by artist"
      )
    ).toBeInTheDocument();
    // Hidden characters removed; the name isolated in <bdi>.
    const wave = await screen.findByText("Main Stage");
    expect(wave.tagName).toBe("BDI");
    expect(wave.parentElement).toHaveTextContent(
      "Decision in the wave “Main Stage”"
    );
    expect(
      await screen.findByText(
        (_, node) =>
          node?.tagName === "LI" && node.textContent === "Your identity: voter"
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("From 6529 Network data, not part of what you sign:")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/You can change or remove this vote later/)
    ).toBeInTheDocument();
    // Names never change what is signed: the wallet gets the request's own
    // message, byte for byte.
    await userEvent.click(
      screen.getByRole("button", { name: "Sign in wallet" })
    );
    await waitFor(() => expect(signTypedDataAsync).toHaveBeenCalledTimes(1));
    const vote = buildNetworkVectors().find(
      (item) => item.name === "vote-set"
    )!;
    const signed = signTypedDataAsync.mock.calls[0]?.[0] as {
      message: unknown;
    };
    expect(JSON.stringify(signed.message)).toBe(
      JSON.stringify(JSON.parse(vote.params[1]).message)
    );
  });

  it("shows a settle: the decision, its result, the entries, the fee and who pays", async () => {
    const answers: Record<string, unknown> = {
      [`/v1/decisions/0x${"db".repeat(32)}`]: {
        data: { waveId: `0x${"05".repeat(32)}` },
      },
      [`/v1/waves/0x${"05".repeat(32)}`]: {
        data: { legacyId: "1671d298-91fa-4b9f-9600-900dfbb057cf" },
      },
      "/api/waves/1671d298-91fa-4b9f-9600-900dfbb057cf": { name: "Main Stage" },
      "/v1/ops": FEE_TOKEN_ANSWER,
      "/browser-connector/signer": { signer: shell.address },
    };
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      const key = Object.keys(answers).find((k) => path === k);
      return {
        ok: key !== undefined,
        json: async () => (key === undefined ? {} : answers[key]),
      };
    }) as unknown as typeof fetch;
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("settlement-request")}
      />
    );
    expect(
      await screen.findByText(
        "Settle result 3 of decision 0xdbdb…dbdb, counting up to 27 entries."
      )
    ).toBeInTheDocument();
    const waveName = await screen.findByText("Main Stage");
    expect(waveName.parentElement).toHaveTextContent(
      "Decision in the wave “Main Stage”"
    );
    // One name line, so the names box reserves one line (no empty space).
    expect(waveName.closest("[aria-busy]")).toHaveClass("tw-min-h-[4.5rem]");
    // The wallet pays for itself; no identity line.
    expect(screen.getByText("Paid by")).toBeInTheDocument();
    expect(
      screen.getByText(/^This wallet, from its own \$fake6529\./)
    ).toBeInTheDocument();
    expect(screen.queryByText("Your identity")).not.toBeInTheDocument();
    expect(
      screen.queryByText("A new identity for this wallet")
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "At most 0.00225 $fake6529. You pay only what the change uses, with no tip."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/you choose no score, winner or position/)
    ).toBeInTheDocument();
    // What the fee means for a settle sits in the Network fee row.
    const feeNote = screen.getByText(
      /^Signing costs nothing by itself: the fee is charged when the 6529 Network includes this request\. If someone settles this result first/
    );
    expect(feeNote.tagName).toBe("DD");
    expect(feeNote.parentElement).toHaveTextContent("Network fee");
    // The signed occurrence is still listed with every signed field, with
    // why it is one less than the result in the sentence.
    expect(screen.getByText("body.occurrence")).toBeInTheDocument();
    expect(
      screen.getByText(
        "The sentence above numbers this decision's results from 1; the signed data counts them from 0, so result 3 is occurrence 2 here."
      )
    ).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole("button", { name: "Sign in wallet" })
    );
    await waitFor(() => expect(signTypedDataAsync).toHaveBeenCalledTimes(1));
    expect(signTypedDataAsync).toHaveBeenCalledWith(
      expect.objectContaining({ primaryType: "SettlementRequest" })
    );
  });

  it("says when a settle counts a single entry", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("settlement-request-one-entry")}
      />
    );
    expect(
      await screen.findByText(
        "Settle result 1 of decision 0xd3d3…d3d3, counting up to one entry."
      )
    ).toBeInTheDocument();
  });

  it("refuses a settle signed by a session key and says nothing was signed", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("settlement-request-session-key")}
      />
    );
    expect(
      await screen.findByText(
        "This page will not ask your wallet to sign this settle: a settle must be signed by the wallet itself, not by a session key or any other key. Nothing was signed."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/different wallet/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
    expect(signTypedDataAsync).not.toHaveBeenCalled();
  });

  it("refuses a settle on another nonce lane and says nothing was signed", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("settlement-request-lane-5")}
      />
    );
    // Worded as a settle, with a next step; no website link.
    expect(
      await screen.findByText(
        "This page will not ask your wallet to sign this settle: its details (such as the decision, the entries to count, who signs and pays, or the fee) are outside what 6529 Desktop allows for a settle. Nothing was signed. Go back to 6529 Desktop and start the settle again."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/it is not a 6529 Network change/)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^Continue on / })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tell 6529 Desktop and close" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
    expect(signTypedDataAsync).not.toHaveBeenCalled();
  });

  it.each([
    "settlement-request-for-identity",
    "settlement-request-zero-decision",
    "settlement-request-no-entries",
    "settlement-request-money-lane-0",
    "settlement-request-fee-above-cap",
  ])("words the %s refusal as a settle", async (name) => {
    render(<BrowserWalletRequestPanel hash={await fragmentFor(name)} />);
    expect(
      await screen.findByText(
        /^This page will not ask your wallet to sign this settle: its details/
      )
    ).toBeInTheDocument();
  });

  it("keeps the general wording for another change the rules refuse", async () => {
    render(<BrowserWalletRequestPanel hash={await fragmentFor("tip")} />);
    expect(
      await screen.findByText(
        /it is not a 6529 Network change that 6529 Desktop sends from here/
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^Continue on / })
    ).toBeInTheDocument();
  });

  it("reserves three name lines for a vote", async () => {
    render(<BrowserWalletRequestPanel hash={await fragmentFor("vote-set")} />);
    const heading = await screen.findByText(
      "From 6529 Network data, not part of what you sign:"
    );
    expect(heading.parentElement).toHaveClass("tw-min-h-[7.5rem]");
  });

  it("keeps the names box's place and shows no names when lookups fail", async () => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID,
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
    });
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/browser-connector/signer") {
        return { ok: true, json: async () => ({ signer: shell.address }) };
      }
      if (path === "/v1/ops") {
        return { ok: true, json: async () => FEE_TOKEN_ANSWER };
      }
      return { ok: false, json: async () => ({}) };
    }) as unknown as typeof fetch;
    render(<BrowserWalletRequestPanel hash={await fragmentFor("vote-set")} />);
    expect(
      await screen.findByText("6529 Network data has no names for these.")
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Sign in wallet" })
      ).not.toBeDisabled()
    );
  });

  it("offers Sign only once the fee token is confirmed", async () => {
    let answerOps: (value: unknown) => void = () => undefined;
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/v1/ops") {
        return new Promise((resolve) => {
          answerOps = resolve;
        });
      }
      return { ok: true, json: async () => ({ signer: shell.address }) };
    }) as unknown as typeof fetch;
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("handle-claim")} />
    );
    expect(
      await screen.findByText(
        "Checking which token the 6529 Network charges fees in…"
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign in wallet" })
    ).toBeDisabled();
    answerOps({ ok: true, json: async () => FEE_TOKEN_ANSWER });
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Sign in wallet" })
      ).not.toBeDisabled()
    );
  });

  it("offers nothing to sign when the fee token can't be checked, with retry", async () => {
    let failOps = true;
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/v1/ops") {
        return failOps
          ? { ok: false, json: async () => ({}) }
          : { ok: true, json: async () => FEE_TOKEN_ANSWER };
      }
      return { ok: true, json: async () => ({ signer: shell.address }) };
    }) as unknown as typeof fetch;
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("handle-claim")} />
    );
    expect(
      await screen.findByText(/couldn't check which token the 6529 Network/)
    ).toBeInTheDocument();
    // Nothing to sign: no Sign button, and Continue is a secondary action
    // beside Decline.
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
    const continueLink = screen.getByRole("link", { name: /^Continue on / });
    expect(continueLink).toHaveClass("tw-bg-transparent");
    expect(continueLink).not.toHaveClass("tw-bg-white");
    // Not a settle: no "start the settle again" line.
    expect(
      screen.queryByText(/start the settle again/)
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
    failOps = false;
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Sign in wallet" })
      ).not.toBeDisabled()
    );
  });

  it("declines plainly while the fee token is still being checked", async () => {
    let answerOps: (value: unknown) => void = () => undefined;
    let failOps = true;
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/v1/ops") {
        if (failOps) return { ok: false, json: async () => ({}) };
        return new Promise((resolve) => {
          answerOps = resolve;
        });
      }
      return { ok: true, json: async () => ({ signer: shell.address }) };
    }) as unknown as typeof fetch;
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("handle-claim")} />
    );
    const retry = await screen.findByRole("button", { name: "Check again" });
    failOps = false;
    await userEvent.click(retry);
    expect(
      await screen.findByText(
        "Checking which token the 6529 Network charges fees in…"
      )
    ).toBeInTheDocument();
    // Declining while it checks is a plain decline, not a refusal.
    await userEvent.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    const data = new URL(assign.mock.calls[0]?.[0] as string).searchParams.get(
      "data"
    );
    expect(JSON.parse(data ?? "{}")).toMatchObject({
      ok: false,
      code: "rejected",
    });
    answerOps({ ok: true, json: async () => FEE_TOKEN_ANSWER });
  });

  it("offers nothing to sign without a gateway to check the fee token", async () => {
    setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID });
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("handle-claim")} />
    );
    expect(
      await screen.findByText(/couldn't check which token the 6529 Network/)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
  });

  it("keeps an identity-details document signable when the check fails", async () => {
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      return path === "/browser-connector/signer"
        ? { ok: true, json: async () => ({ signer: shell.address }) }
        : { ok: false, json: async () => ({}) };
    }) as unknown as typeof fetch;
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("profile-document")} />
    );
    // A document has no network fee, so the fee token does not matter.
    expect(
      await screen.findByText("Sign version 4 of your identity details.")
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Sign in wallet" })
      ).not.toBeDisabled()
    );
    expect(
      screen.queryByText(/couldn't check which token/)
    ).not.toBeInTheDocument();
  });

  it("opens no wallet once the 6529 Network change has run out", async () => {
    // The change ends a minute from now, well before its 5-minute envelope.
    const clock = jest
      .spyOn(Date, "now")
      .mockReturnValue(1_800_003_600_000 - 60_000);
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("handle-claim")} />
    );
    const sign = await screen.findByRole("button", { name: "Sign in wallet" });
    await waitFor(() => expect(sign).not.toBeDisabled());
    clock.mockReturnValue(1_800_003_600_000 + 1);
    await userEvent.click(sign);
    expect(signTypedDataAsync).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("says what a first handle claim means later, not an old handle", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("handle-claim-first")}
      />
    );
    expect(
      await screen.findByText(
        "You may have to wait up to 30 days before you can change your handle again."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/Your old handle/)).not.toBeInTheDocument();
  });

  it("offers nothing to sign when the network charges fees in another token", async () => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID,
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
    });
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      const body =
        path === "/v1/ops"
          ? { data: { currencyAsset: `0x${"34".repeat(32)}` } }
          : { signer: shell.address };
      return { ok: true, json: async () => body };
    }) as unknown as typeof fetch;
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("handle-claim")} />
    );
    expect(
      await screen.findByText(/charges fees in a token other than \$fake6529/)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Continue on / })).toHaveClass(
      "tw-bg-transparent"
    );
    await userEvent.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    const data = new URL(assign.mock.calls[0]?.[0] as string).searchParams.get(
      "data"
    );
    expect(JSON.parse(data ?? "{}")).toMatchObject({
      ok: false,
      code: "refused",
    });
  });

  it("offers a settle no website link when the fee token can't be checked", async () => {
    let failOps = true;
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/v1/ops") {
        return failOps
          ? { ok: false, json: async () => ({}) }
          : { ok: true, json: async () => FEE_TOKEN_ANSWER };
      }
      return { ok: true, json: async () => ({ signer: shell.address }) };
    }) as unknown as typeof fetch;
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("settlement-request")}
      />
    );
    expect(
      await screen.findByText(/couldn't check which token the 6529 Network/)
    ).toBeInTheDocument();
    // The website has no settle flow yet to continue in: check again, start
    // the settle again in 6529 Desktop, or decline.
    expect(
      screen.getByText(
        "Check again, or go back to 6529 Desktop and start the settle again."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Go back to 6529 Desktop and start the settle again.")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^Continue on / })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
    failOps = false;
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Sign in wallet" })
      ).not.toBeDisabled()
    );
  });

  it("offers a settle no website link when the network charges another token", async () => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID,
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
    });
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      const body =
        path === "/v1/ops"
          ? { data: { currencyAsset: `0x${"34".repeat(32)}` } }
          : { signer: shell.address };
      return { ok: true, json: async () => body };
    }) as unknown as typeof fetch;
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("settlement-request")}
      />
    );
    expect(
      await screen.findByText(/charges fees in a token other than \$fake6529/)
    ).toBeInTheDocument();
    // No Check again here, so the line doesn't offer one.
    expect(
      screen.getByText("Go back to 6529 Desktop and start the settle again.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Check again, or/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Check again" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^Continue on / })
    ).not.toBeInTheDocument();
    // Declining tells 6529 Desktop the settle was refused.
    await userEvent.click(screen.getByRole("button", { name: "Decline" }));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    const data = new URL(assign.mock.calls[0]?.[0] as string).searchParams.get(
      "data"
    );
    expect(JSON.parse(data ?? "{}")).toMatchObject({
      ok: false,
      code: "refused",
    });
  });

  it("refuses a change it does not send, says nothing was signed and links to the website", async () => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID,
      BASE_ENDPOINT: "https://6529.example",
    });
    // Another network's change: never on the list (transfers to the
    // wallet's own identity are, from rc.6).
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("other-network")} />
    );
    expect(
      await screen.findByText(
        /it is a kind of request 6529 Desktop does not send from here/
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
    // Nothing was signed, and a way to continue.
    expect(screen.getByText(/Nothing was signed\./)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Continue on 6529.example" });
    expect(link).toHaveAttribute("href", "https://6529.example");
    expect(link).toHaveAttribute("target", "_blank");
    // Following it also tells 6529 Desktop the request is over.
    await userEvent.click(link);
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(assign.mock.calls[0]?.[0]).toMatch(
      /^localcore6529:\/\/wallet\?data=/
    );
  });

  describe("a transfer to the wallet's identity", () => {
    const OWN = `0x${"11".repeat(32)}`;
    /** The gateway: fees in $fake6529, the wallet in `identity`, handles. */
    const gateway = (identity: () => string | null | "fail") =>
      jest.fn(async (input: RequestInfo | URL) => {
        const path = new URL(String(input), "http://localhost").pathname;
        if (path === "/v1/ops") {
          return { ok: true, status: 200, json: async () => FEE_TOKEN_ANSWER };
        }
        if (path.startsWith("/v1/identities/by-wallet/")) {
          const found = identity();
          if (found === "fail") {
            return { ok: false, status: 503, json: async () => ({}) };
          }
          return found === null
            ? { ok: false, status: 404, json: async () => ({}) }
            : {
                ok: true,
                status: 200,
                json: async () => ({ data: { principalId: found } }),
              };
        }
        if (path === `/v1/identities/${OWN}`) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ data: { handle: "testidentity" } }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ signer: shell.address }),
        };
      }) as unknown as typeof fetch;

    it("shows the exact amount, who pays and the identity, then signs it", async () => {
      globalThis.fetch = gateway(() => OWN);
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("balance-transfer")}
        />
      );
      expect(
        await screen.findByText(
          "Move 25 $fake6529 from this wallet to the identity 0x1111…1111."
        )
      ).toBeInTheDocument();
      expect(
        screen.getByText("This wallet's own $fake6529, not your identity's.")
      ).toBeInTheDocument();
      expect(await screen.findByText("testidentity")).toBeInTheDocument();
      expect(
        screen.getByText(/A transfer can't be taken back\./)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/moves the \$fake6529 shown from this wallet/)
      ).toBeInTheDocument();
      const sign = await screen.findByRole("button", {
        name: "Sign in wallet",
      });
      await waitFor(() => expect(sign).not.toBeDisabled());
      await userEvent.click(sign);
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
      expect(signTypedDataAsync).toHaveBeenCalledWith(
        expect.objectContaining({ primaryType: "BalanceTransfer" })
      );
    });

    it("shows every decimal of the amount", async () => {
      globalThis.fetch = gateway(() => OWN);
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("balance-transfer-one-unit")}
        />
      );
      expect(
        await screen.findByText(
          "Move 0.000000000000000001 $fake6529 from this wallet to the identity 0x1111…1111."
        )
      ).toBeInTheDocument();
    });

    it("offers nothing to sign when the wallet belongs to another identity", async () => {
      globalThis.fetch = gateway(() => `0x${"22".repeat(32)}`);
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("balance-transfer")}
        />
      );
      expect(
        await screen.findByText(/doesn't belong to the identity this transfer/)
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sign in wallet" })
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /^Continue on / })
      ).toBeInTheDocument();
      expect(signTypedDataAsync).not.toHaveBeenCalled();
    });

    it("offers nothing to sign when the wallet is in no identity", async () => {
      globalThis.fetch = gateway(() => null);
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("balance-transfer")}
        />
      );
      expect(
        await screen.findByText(/doesn't belong to the identity this transfer/)
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sign in wallet" })
      ).not.toBeInTheDocument();
    });

    it("offers nothing to sign until the identity can be checked, with retry", async () => {
      let answer: string | "fail" = "fail";
      globalThis.fetch = gateway(() => answer);
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("balance-transfer")}
        />
      );
      expect(
        await screen.findByText(
          /couldn't check that the identity this transfer/
        )
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sign in wallet" })
      ).not.toBeInTheDocument();
      answer = OWN;
      await userEvent.click(
        screen.getByRole("button", { name: "Check again" })
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Sign in wallet" })
        ).not.toBeDisabled()
      );
    });
  });

  describe("a wave settings change", () => {
    it.each([true, false])(
      "reads the forwarded post group with finalized membership %s",
      async (member) => {
        const vector = buildNetworkVectors().find(
          (v) => v.name === "wave-policy-replace"
        );
        if (!vector) throw new Error("Missing wave vector");
        const packet = JSON.parse(vector.params[1]) as {
          message: {
            body: {
              adminGroup: { groupId: string; version: string };
              postGroup: unknown;
              metadataCid: string;
            };
          };
        };
        const body = packet.message.body;
        body.postGroup = body.adminGroup;
        const bytes = stringToBytes(
          '{"chat":{"enabled":true},"kind":"wave","name":"Garden","v":1}\n'
        );
        body.metadataCid = "0x01551220" + sha256(bytes).slice(2);
        const ref = (groupId: string) => ({ groupId, version: 0 });
        const groupId = body.adminGroup.groupId;
        const principalId = "0x" + "11".repeat(32);
        const waveId = "0x" + "05".repeat(32);
        const zero = ref("0x" + "00".repeat(32));
        const original = globalThis.fetch;
        globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
          const url = new URL(String(input), globalThis.location.origin);
          const p = url.pathname;
          if (p === "/v1/docs/" + body.metadataCid)
            return { ok: true, arrayBuffer: async () => bytes.slice().buffer };
          const finalized = url.searchParams.get("at") === "finalized";
          const read = {
            network: NETWORK_VECTOR_ID,
            at: finalized ? "finalized" : "head",
            height: finalized ? 9 : 10,
            headHeight: 10,
            finalizedHeight: 9,
            root: finalized ? groupId : waveId,
            time: 100,
          };
          const records = new Map<string, unknown>([
            ["/v1/ops", FEE_TOKEN_ANSWER.data],
            [
              "/v1/waves/" + waveId,
              {
                waveId,
                status: "open",
                version: 1,
                controller: groupId,
                readGroup: zero,
                postGroup: zero,
                adminGroup: ref(groupId),
                metadataCid: body.metadataCid,
              },
            ],
            [
              "/v1/groups/" + groupId,
              {
                groupId,
                version: 3,
                visibility: "public",
                activeFrom: 95,
                definition: {
                  version: 3,
                  defHash: waveId,
                  predicateMode: "list_only",
                  clauses: [],
                },
              },
            ],
            [
              "/v1/groups/" + groupId + "/members/" + principalId,
              {
                principalId,
                groupId,
                version: 3,
                active: true,
                member: !finalized || member,
              },
            ],
            [
              "/v1/identities/by-wallet/" + NETWORK_VECTOR_WALLET.toLowerCase(),
              { principalId, status: "active" },
            ],
          ]);
          if (!records.has(p)) return original(input);
          return {
            ok: true,
            json: async () => ({ read, data: records.get(p) }),
          };
        }) as unknown as typeof fetch;
        try {
          const hash = await fragmentForRequest(vector.method, [
            vector.params[0],
            JSON.stringify(packet),
          ]);
          render(<BrowserWalletRequestPanel hash={hash} />);
          if (member) {
            expect(
              await screen.findByText(/Chat will follow future changes/)
            ).toBeInTheDocument();
            expect(
              screen.getByText(
                /Anyone with Wave access can currently post in chat/
              )
            ).toBeInTheDocument();
            await waitFor(() =>
              expect(
                screen.getByRole("button", { name: "Sign in wallet" })
              ).toBeEnabled()
            );
          } else {
            expect(
              await screen.findByText(/doesn't match the wave/)
            ).toBeInTheDocument();
            expect(
              screen.queryByRole("button", { name: "Sign in wallet" })
            ).not.toBeInTheDocument();
          }
          expect(signTypedDataAsync).not.toHaveBeenCalled();
          expect(assign).not.toHaveBeenCalled();
        } finally {
          globalThis.fetch = original;
        }
      }
    );

    it.each([
      "steady",
      "before signature",
      "after signature",
      "advancing",
      "rollback",
      "busy before",
      "busy after",
      "chain switched",
    ])("rechecks current admin chat %s", async (when) => {
      const review = {
        kind: "changes",
        changes: [
          {
            field: "postGroup",
            before: "0x" + "00".repeat(32),
            after: "0x" + "41".repeat(32),
            waveVersion: 7,
            groupVersion: 4,
            proof: "reviewed",
            head: { key: "h", height: 10, time: 100 },
            finalized: { key: "f", height: 9, time: 98 },
          },
        ],
      } as const;
      const check = jest
        .spyOn(networkNames, "readWavePolicyChange")
        .mockResolvedValue(review);
      const hash = await fragmentFor("wave-policy-replace");
      const { rerender } = render(<BrowserWalletRequestPanel hash={hash} />);
      if (when === "chain switched") {
        signTypedDataAsync.mockImplementationOnce(async () => {
          const previous = account.chainId;
          try {
            account.chainId = 11_155_111;
            rerender(<BrowserWalletRequestPanel hash={hash} />);
          } finally {
            account.chainId = previous;
            rerender(<BrowserWalletRequestPanel hash={hash} />);
          }
          return SIGNATURE;
        });
      }
      expect(
        await screen.findByText(/Chat will follow future changes/)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Anyone with Wave access can currently post in chat/)
      ).toBeInTheDocument();
      expect(
        screen.getAllByText("0x" + "41".repeat(32)).length
      ).toBeGreaterThan(0);
      const sign = screen.getByRole("button", { name: "Sign in wallet" });
      await waitFor(() => expect(sign).not.toBeDisabled());
      const [change] = review.changes;
      const next = {
        ...review,
        changes: [{ ...change, head: { key: "next", height: 11, time: 101 } }],
      } as const;
      if (when === "after signature" || when === "busy after")
        check.mockResolvedValueOnce(review);
      if (when === "before signature" || when === "after signature")
        check.mockResolvedValue({ kind: "stale" });
      if (when === "busy before" || when === "busy after")
        check.mockResolvedValue({ kind: "unavailable" });
      if (when === "advancing") check.mockResolvedValue(next);
      if (when === "rollback") check.mockResolvedValueOnce(next);
      sign.focus();
      await userEvent.keyboard("{Enter}");
      if (when === "steady" || when === "advancing") {
        await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
        expect(check.mock.calls.length).toBeGreaterThanOrEqual(3);
      } else {
        expect(
          await screen.findByText(/No signature was returned/)
        ).toHaveFocus();
        if (when.startsWith("busy"))
          expect(
            await screen.findByRole("button", { name: "Check again" })
          ).toBeEnabled();
        expect(assign).not.toHaveBeenCalled();
      }
      expect(signTypedDataAsync).toHaveBeenCalledTimes(
        when === "before signature" || when === "busy before" ? 0 : 1
      );
    });
    it("shows what the new document changes, then signs it", async () => {
      jest.spyOn(networkNames, "readWavePolicyChange").mockResolvedValue({
        kind: "changes",
        changes: [
          { field: "adminDropDeletion", before: false, after: true },
          { field: "slowMode", before: null, after: 30_000 },
        ],
      });
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("wave-policy-replace")}
        />
      );
      expect(
        await screen.findByText(
          "Change the settings of the wave 0x0505…0505 on the 6529 Network."
        )
      ).toBeInTheDocument();
      expect(
        await screen.findByText(/Admins can delete posts:/)
      ).toBeInTheDocument();
      expect(screen.getByText("30 s between posts")).toBeInTheDocument();
      const sign = screen.getByRole("button", { name: "Sign in wallet" });
      await waitFor(() => expect(sign).not.toBeDisabled());
      await userEvent.click(sign);
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
      expect(signTypedDataAsync).toHaveBeenCalledWith(
        expect.objectContaining({ primaryType: "WavePolicyReplace" })
      );
    });

    it.each([
      ["stale", /doesn't match the wave on the 6529 Network/],
      ["other", /can't show everything this change does/],
    ] as const)(
      "offers nothing to sign when the check says %s",
      async (kind, line) => {
        jest
          .spyOn(networkNames, "readWavePolicyChange")
          .mockResolvedValue({ kind });
        render(
          <BrowserWalletRequestPanel
            hash={await fragmentFor("wave-policy-replace")}
          />
        );
        expect(await screen.findByText(line)).toBeInTheDocument();
        expect(
          screen.queryByRole("button", { name: "Sign in wallet" })
        ).not.toBeInTheDocument();
        expect(signTypedDataAsync).not.toHaveBeenCalled();
      }
    );

    it("checks the change against the wave on the 6529 Network", async () => {
      // The vector's document isn't in the store: nothing to sign yet.
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("wave-policy-replace")}
        />
      );
      expect(
        await screen.findByText(/couldn't check this change against the wave/)
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sign in wallet" })
      ).not.toBeInTheDocument();
    });
  });

  it("shows a wallet leaving its identity, in full, then signs it", async () => {
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("identity-remove")} />
    );
    expect(
      await screen.findByText(
        `Take this wallet, ${NETWORK_VECTOR_WALLET.toLowerCase()}, out of your identity.`
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/It can rejoin your identity at any time/)
    ).toBeInTheDocument();
    const sign = screen.getByRole("button", { name: "Sign in wallet" });
    await waitFor(() => expect(sign).not.toBeDisabled());
    await userEvent.click(sign);
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(signTypedDataAsync).toHaveBeenCalledWith(
      expect.objectContaining({ primaryType: "IdentityRemove" })
    );
  });

  describe("a decision's pause, resume or archive", () => {
    const DECISION = `0x${"da".repeat(32)}`;
    const PRINCIPAL = `0x${"11".repeat(32)}`;
    const OK_PAUSE = { kind: "ok", action: "pause" } as const;
    const OK_ARCHIVE = {
      kind: "ok",
      action: "archive",
      status: "published",
    } as const;

    it("shows a pause with its start, checks it against the decision, then signs it", async () => {
      const read = jest
        .spyOn(decisionAdminChecks, "readDecisionAdminCheck")
        .mockResolvedValue(OK_PAUSE);
      render(
        <BrowserWalletRequestPanel hash={await fragmentFor("wave-pause-set")} />
      );
      expect(
        await screen.findByText(
          /^Pause the results of decision 0xdada…dada from .+ until a wave manager resumes them\.$/
        )
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Entries and voting continue while results are paused/)
      ).toBeInTheDocument();
      expect(
        await screen.findByText(/your identity manages this decision's wave/)
      ).toBeInTheDocument();
      expect(read).toHaveBeenCalledWith(
        {
          action: "pause",
          decisionId: DECISION,
          expectedConfigVersion: 4,
          start: 1_800_000_220_000n,
        },
        PRINCIPAL,
        1_800_000_220_000n,
        expect.anything()
      );
      const sign = screen.getByRole("button", { name: "Sign in wallet" });
      await waitFor(() => expect(sign).not.toBeDisabled());
      await userEvent.click(sign);
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
      expect(signTypedDataAsync).toHaveBeenCalledWith(
        expect.objectContaining({ primaryType: "WavePauseSet" })
      );
    });

    it("says a resume cancels a pause that hasn't started", async () => {
      jest
        .spyOn(decisionAdminChecks, "readDecisionAdminCheck")
        .mockResolvedValue({
          kind: "ok",
          action: "resume",
          start: NETWORK_VECTOR_NOW + 600_000,
          started: false,
        });
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("wave-pause-remove")}
        />
      );
      expect(
        await screen.findByText(
          "Resume the results of decision 0xdada…dada by removing its pause 2."
        )
      ).toBeInTheDocument();
      expect(
        await screen.findByText(/this cancels the pause planned to start at/)
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Sign in wallet" })
        ).not.toBeDisabled()
      );
    });

    it.each([
      [
        "the signer isn't the wave's controller",
        { kind: "notController", resultAt: null } as const,
        /Only the wave's controller can archive a decision that has been published/,
      ],
      [
        "the decision is designated",
        { kind: "designated", resultAt: null } as const,
        /wave's designated decision, so it can't be archived/,
      ],
      [
        "the decision changed",
        { kind: "changed", resultAt: null } as const,
        /changed on the 6529 Network since this change was prepared/,
      ],
    ])("offers no archive to sign when %s", async (_case, answer, line) => {
      jest
        .spyOn(decisionAdminChecks, "readDecisionAdminCheck")
        .mockResolvedValue(answer);
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("decision-archive")}
        />
      );
      expect(
        await screen.findByText("Archive decision 0xdada…dada.")
      ).toBeInTheDocument();
      expect(screen.getByText(/This can't be undone/)).toBeInTheDocument();
      const notice = await screen.findByText(line);
      expect(notice.closest('[role="alert"]')).not.toBeNull();
      expect(
        screen.queryByRole("button", { name: "Sign in wallet" })
      ).not.toBeInTheDocument();
      expect(signTypedDataAsync).not.toHaveBeenCalled();
    });

    it("names the result time a late resume would meet", async () => {
      jest
        .spyOn(decisionAdminChecks, "readDecisionAdminCheck")
        .mockResolvedValue({
          kind: "late",
          resultAt: NETWORK_VECTOR_NOW + 300_000,
        });
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("wave-pause-remove")}
        />
      );
      const notice = await screen.findByText(
        /This resume stays valid too close to the decision's next result, at \S/
      );
      expect(notice).toHaveTextContent(
        new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(
          NETWORK_VECTOR_NOW + 300_000
        )
      );
      expect(notice.closest('[role="alert"]')).not.toBeNull();
      expect(
        screen.queryByRole("button", { name: "Sign in wallet" })
      ).not.toBeInTheDocument();
    });

    it.each([
      [
        "by its title on 6529.io",
        true,
        "Decision “Spring Open” in the wave “Main Stage”",
      ],
      [
        "by its 6529 Network number without one",
        false,
        "6529 Network decision #1,077 in the wave “Main Stage”",
      ],
      [
        "by its title when its wave's name can't be read",
        "no wave name",
        "Decision “Spring Open”",
      ],
    ])("names the decision %s", async (_case, titled, line) => {
      jest
        .spyOn(decisionAdminChecks, "readDecisionAdminCheck")
        .mockResolvedValue(OK_ARCHIVE);
      const UUID = "1671d298-91fa-4b9f-9600-900dfbb057cf";
      const answers: Record<string, unknown> = {
        [`/v1/decisions/${DECISION}`]: {
          data: { waveId: `0x${"05".repeat(32)}`, number: 1077 },
        },
        [`/v1/waves/0x${"05".repeat(32)}`]: { data: { legacyId: UUID } },
        "/v1/ops": FEE_TOKEN_ANSWER,
        "/browser-connector/signer": { signer: shell.address },
      };
      if (titled !== "no wave name") {
        answers[`/api/waves/${UUID}`] = { name: "Main Stage" };
      }
      if (titled !== false) {
        // Free text from the decision's creator, with a hidden override.
        answers[`/api/v3/waves/${UUID}/competitions/${DECISION}`] = {
          wave_id: UUID,
          chain_id: DECISION,
          title: "Spring‮ Open",
        };
      }
      globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
        const path = new URL(String(input), "http://localhost").pathname;
        const key = Object.keys(answers).find((k) => path === k);
        return {
          ok: key !== undefined,
          json: async () => (key === undefined ? {} : answers[key]),
        };
      }) as unknown as typeof fetch;
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("decision-archive")}
        />
      );
      expect(
        await screen.findByText(
          (_, node) => node?.tagName === "LI" && node.textContent === line
        )
      ).toBeInTheDocument();
      expect(
        await screen.findByText(
          "From 6529 Network data: this decision is published."
        )
      ).toBeInTheDocument();
    });

    it.each([
      [
        "the draft was published",
        OK_ARCHIVE,
        /Review the current status and settings/,
      ],
      [
        "the read failed",
        { kind: "unavailable" },
        /couldn't check this change against the decision/,
      ],
    ] as const)(
      "withholds the wallet prompt when %s since the archive preview",
      async (_, fresh, line) => {
        jest
          .spyOn(decisionAdminChecks, "readDecisionAdminCheck")
          .mockResolvedValueOnce({ ...OK_ARCHIVE, status: "draft" })
          .mockResolvedValueOnce(fresh);
        render(
          <BrowserWalletRequestPanel
            hash={await fragmentFor("decision-archive")}
          />
        );
        const sign = await screen.findByRole("button", {
          name: "Sign in wallet",
        });
        await waitFor(() => expect(sign).not.toBeDisabled());
        await userEvent.click(sign);
        expect(await screen.findByText(line)).toBeInTheDocument();
        expect(signTypedDataAsync).not.toHaveBeenCalled();
        expect(assign).not.toHaveBeenCalled();
      }
    );

    it("keeps Sign off while it checks, and checks again after a failure", async () => {
      let finish: (
        value: decisionAdminChecks.DecisionAdminCheck
      ) => void = () => undefined;
      const read = jest
        .spyOn(decisionAdminChecks, "readDecisionAdminCheck")
        .mockReturnValueOnce(
          new Promise((resolve) => {
            finish = resolve;
          })
        )
        .mockResolvedValue(OK_ARCHIVE);
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("decision-archive")}
        />
      );
      expect(
        await screen.findByText(
          /Checking this change against the decision on the 6529 Network/
        )
      ).toBeInTheDocument();
      // The fee token is confirmed: only the decision's check holds Sign back.
      await waitFor(() =>
        expect(
          screen.queryByText(/Checking which token the 6529 Network charges/)
        ).not.toBeInTheDocument()
      );
      expect(
        screen.getByRole("button", { name: "Sign in wallet" })
      ).toBeDisabled();
      finish({ kind: "unavailable" });
      expect(
        await screen.findByText(
          /couldn't check this change against the decision/
        )
      ).toBeInTheDocument();
      const retry = screen.getByRole("button", { name: "Check again" });
      const notice = retry.closest('[role="alert"]');
      retry.focus();
      await userEvent.keyboard("{Enter}");
      const sign = await screen.findByRole("button", {
        name: "Sign in wallet",
      });
      await waitFor(() => expect(sign).not.toBeDisabled());
      expect(notice).toHaveFocus();
      expect(notice).toHaveAttribute("role", "status");
      expect(read).toHaveBeenCalledTimes(2);
      await userEvent.click(sign);
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
      expect(signTypedDataAsync).toHaveBeenCalledWith(
        expect.objectContaining({ primaryType: "DecisionArchive" })
      );
    });
  });

  it("shows a proxy TDH grant: each holder in full with its TDH, what it covers and when it ends, then signs it", async () => {
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("ptdh-grant-many")} />
    );
    expect(
      await screen.findByText(
        "Grant proxy TDH from your identity to 3 holders."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Identity 0x${"22".repeat(32)}: 100 TDH`)
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Wallet 0x4444444444444444444444444444444444444444: 200 TDH"
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Identity 0x${"33".repeat(32)}: 300 TDH`)
    ).toBeInTheDocument();
    expect(screen.getByText(/^REP in category 0x/)).toBeInTheDocument();
    expect(screen.getByText("NIC")).toBeInTheDocument();
    expect(screen.getByText("February 14, 2027 (UTC)")).toBeInTheDocument();
    expect(
      screen.getByText(/The TDH stays your identity's/)
    ).toBeInTheDocument();
    const sign = screen.getByRole("button", { name: "Sign in wallet" });
    await waitFor(() => expect(sign).not.toBeDisabled());
    await userEvent.click(sign);
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(signTypedDataAsync).toHaveBeenCalledWith(
      expect.objectContaining({ primaryType: "PtdhGrant" })
    );
  });

  it("groups every digit of the largest grant in the title and holder row", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("ptdh-grant-largest-amount")}
      />
    );
    expect(
      await screen.findByText(/Grant 18,446,744,073,709,551,615 proxy TDH/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Identity .*: 18,446,744,073,709,551,615 TDH/)
    ).toBeInTheDocument();
  });

  it("shows a grant of everything to one wallet, checksummed", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("ptdh-grant-wallet")}
      />
    );
    expect(
      await screen.findByText(
        "Grant 5 proxy TDH from your identity to the wallet 0x4444444444444444444444444444444444444444."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("All votes and ratings")).toBeInTheDocument();
  });

  it("shows the grant id and new expiry before signing", async () => {
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("ptdh-expiry")} />
    );
    expect(
      await screen.findByText(
        "Change the end date of proxy TDH grant 0x9a9a…9a9a."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("February 14, 2027 (UTC)")).toBeInTheDocument();
    expect(screen.getByText("Proxy TDH grant").parentElement).toHaveTextContent(
      `0x${"9a".repeat(32)}`
    );
  });

  it("shows the grant, target and signed rating using the grantor's budget", async () => {
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("ptdh-rate-rep")} />
    );
    expect(
      await screen.findByText(
        /Use proxy TDH to set REP for identity .* in “Art” to -25/
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/uses its rating budget/)).toBeInTheDocument();
    expect(screen.getByText("Proxy TDH grant").parentElement).toHaveTextContent(
      `0x${"9a".repeat(32)}`
    );
    expect(screen.getByText("Rating target").parentElement).toHaveTextContent(
      `0x${"22".repeat(32)}`
    );
  });

  it("shows the end of a grant a wallet holds on its own", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("ptdh-revoke-held-by-wallet")}
      />
    );
    expect(
      await screen.findByText("End the proxy TDH grant 0x9a9a…9a9a.")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/grants this wallet holds on its own/)
    ).toBeInTheDocument();
    expect(screen.getByText("Grants it ends").parentElement).toHaveTextContent(
      `0x${"9a".repeat(32)}`
    );
  });

  describe("the cancel of a waiting change", () => {
    const JOINING = `0x${"44".repeat(20)}` as const;
    /** A join that applies from `appliesFromMs`; its cancel ends a minute before. */
    const waiting = (appliesFromMs: number) => ({
      kind: "join" as const,
      wallet: JOINING,
      appliesFromMs,
      cancelEndsMs: appliesFromMs - 60_000,
    });
    // The vector's cancel stays valid until 2027-01-15 09:00 UTC.
    const IN_TIME = Date.UTC(2027, 0, 16);
    const TOO_CLOSE = Date.UTC(2027, 0, 15);

    it("says what it cancels and that it can't be brought back, then signs it", async () => {
      const read = jest
        .spyOn(networkNames, "readWaitingChange")
        .mockResolvedValue(waiting(IN_TIME));
      render(
        <BrowserWalletRequestPanel hash={await fragmentFor("policy-cancel")} />
      );
      expect(
        await screen.findByText(
          "Cancel your identity's waiting change 0xc4c4…c4c4."
        )
      ).toBeInTheDocument();
      expect(
        await screen.findByText(
          "The change: 0x4444444444444444444444444444444444444444 joins your identity on January 16, 2027, after 00:00 UTC"
        )
      ).toBeInTheDocument();
      expect(read).toHaveBeenCalledWith(
        `0x${"11".repeat(32)}`,
        `0x${"c4".repeat(32)}`,
        expect.anything()
      );
      expect(screen.getByText(/can't be brought back/)).toBeInTheDocument();
      const sign = screen.getByRole("button", { name: "Sign in wallet" });
      await waitFor(() => expect(sign).not.toBeDisabled());
      await userEvent.click(sign);
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
      expect(signTypedDataAsync).toHaveBeenCalledWith(
        expect.objectContaining({ primaryType: "PolicyCancel" })
      );
    });

    it.each([
      [
        "no such change waits",
        "notWaiting" as const,
        /no such change waiting now.*would refuse this cancel and still charge its fee/,
      ],
      [
        "the cancel stays valid too close to when the change applies",
        waiting(TOO_CLOSE),
        /stays valid too close to when its change applies, on January 15, 2027 from 00:00 UTC/,
      ],
      [
        "the change can't be read",
        null,
        /couldn't read your identity's waiting changes/,
      ],
    ])("offers nothing to sign when %s", async (_case, change, line) => {
      jest.spyOn(networkNames, "readWaitingChange").mockResolvedValue(change);
      render(
        <BrowserWalletRequestPanel hash={await fragmentFor("policy-cancel")} />
      );
      const notice = await screen.findByText(line);
      expect(notice.closest('[role="alert"]')).not.toBeNull();
      expect(
        screen.queryByRole("button", { name: "Sign in wallet" })
      ).not.toBeInTheDocument();
      expect(signTypedDataAsync).not.toHaveBeenCalled();
    });

    it("keeps Sign off while it reads the change", async () => {
      jest
        .spyOn(networkNames, "readWaitingChange")
        .mockReturnValue(new Promise(() => undefined));
      render(
        <BrowserWalletRequestPanel hash={await fragmentFor("policy-cancel")} />
      );
      expect(
        await screen.findByText(/Checking that this change is still waiting/)
      ).toBeInTheDocument();
      // The fee token is confirmed: only the change's read holds Sign back.
      await waitFor(() =>
        expect(
          screen.queryByText(/Checking which token the 6529 Network charges/)
        ).not.toBeInTheDocument()
      );
      expect(
        screen.getByRole("button", { name: "Sign in wallet" })
      ).toBeDisabled();
    });

    it("reads the change again on Check again, then signs once it waits", async () => {
      const read = jest
        .spyOn(networkNames, "readWaitingChange")
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce(waiting(IN_TIME));
      render(
        <BrowserWalletRequestPanel hash={await fragmentFor("policy-cancel")} />
      );
      expect(
        await screen.findByText(/couldn't read your identity's waiting changes/)
      ).toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "Check again" })
      );
      const sign = await screen.findByRole("button", {
        name: "Sign in wallet",
      });
      await waitFor(() => expect(sign).not.toBeDisabled());
      expect(read).toHaveBeenCalledTimes(2);
      await userEvent.click(sign);
      await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
      expect(signTypedDataAsync).toHaveBeenCalledWith(
        expect.objectContaining({ primaryType: "PolicyCancel" })
      );
    });

    it("refuses a cancel with no change id and says nothing was signed", async () => {
      render(
        <BrowserWalletRequestPanel
          hash={await fragmentFor("policy-cancel-zero-proposal")}
        />
      );
      expect(
        await screen.findByText(/nothing was signed/i)
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sign in wallet" })
      ).not.toBeInTheDocument();
      expect(signTypedDataAsync).not.toHaveBeenCalled();
    });
  });

  it("shows the wallet a join adds in full and signs only once the user confirms", async () => {
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("identity-join")} />
    );
    expect(
      await screen.findByText(
        "Start adding the wallet 0x4444444444444444444444444444444444444444 to your identity."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("0x4444444444444444444444444444444444444444", {
        selector: ".tw-sr-only",
      })
    ).toHaveClass("tw-sr-only");
    expect(
      screen.getByText(/This is the first of two signatures\./)
    ).toBeInTheDocument();
    // What the added wallet can do, yours included.
    expect(
      screen.getByText(/add or remove wallets, yours included/)
    ).toBeInTheDocument();
    const sign = screen.getByRole("button", { name: "Sign in wallet" });
    expect(sign).toBeDisabled();
    await userEvent.click(
      screen.getByRole("checkbox", {
        name: "I control this wallet, and I want it to sign for my identity.",
      })
    );
    await waitFor(() => expect(sign).not.toBeDisabled());
    await userEvent.click(sign);
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(signTypedDataAsync).toHaveBeenCalledWith(
      expect.objectContaining({ primaryType: "IdentityJoin" })
    );
  });

  it("starts a join for another wallet unticked, even after the last one was ticked", async () => {
    const confirm = {
      name: "I control this wallet, and I want it to sign for my identity.",
    };
    const { rerender } = render(
      <BrowserWalletRequestPanel hash={await fragmentFor("identity-join")} />
    );
    await screen.findByText(/^Start adding the wallet 0x4444/);
    await userEvent.click(screen.getByRole("checkbox", confirm));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Sign in wallet" })
      ).not.toBeDisabled()
    );
    // The same request, now naming another wallet to add.
    const join = buildNetworkVectors().find(
      (item) => item.name === "identity-join"
    );
    if (!join) throw new Error("identity-join");
    const typed = JSON.parse(join.params[1]) as {
      message: { body: Record<string, unknown> };
    };
    typed.message.body["wallet"] = "0x5555555555555555555555555555555555555555";
    rerender(
      <BrowserWalletRequestPanel
        hash={await fragmentForRequest("eth_signTypedData_v4", [
          NETWORK_VECTOR_WALLET,
          JSON.stringify(typed),
        ])}
      />
    );
    expect(
      await screen.findByText(/^Start adding the wallet 0x5555/)
    ).toBeInTheDocument();
    expect(screen.getByRole("checkbox", confirm)).not.toBeChecked();
    expect(
      screen.getByRole("button", { name: "Sign in wallet" })
    ).toBeDisabled();
  });

  it("shows a high-impact delegation for the identity with its delegate, tokens and expiry", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("delegation-set-identity")}
      />
    );
    expect(
      await screen.findByText(
        "Let 0x4444444444444444444444444444444444444444 act for your identity, every wallet in it, for use case 2 (Minting / Allowlist) on The Memes."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("Every token in the collection")
    ).toBeInTheDocument();
    expect(screen.getByText("Never")).toBeInTheDocument();
    // The panel keeps its own (empty) alert box too, so look for the text.
    expect(screen.getByText(/This is a high-impact use case/)).toHaveAttribute(
      "role",
      "alert"
    );
    const sign = screen.getByRole("button", { name: "Sign in wallet" });
    await waitFor(() => expect(sign).not.toBeDisabled());
    await userEvent.click(sign);
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(signTypedDataAsync).toHaveBeenCalledWith(
      expect.objectContaining({ primaryType: "DelegationSet" })
    );
  });

  it("shows a revoke of the wallet's own delegation", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor("delegation-revoke-own-wallet")}
      />
    );
    expect(
      await screen.findByText(
        "Revoke the delegation to 0x4444444444444444444444444444444444444444 for use case 2 (Minting / Allowlist) on The Memes."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/this wallet's own delegation/)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/This is a high-impact use case/)
    ).not.toBeInTheDocument();
  });

  it("offers no website link where the refusal gives other advice", async () => {
    const signIn = `0x${Buffer.from("6529 Authentication\nVersion: 2").toString("hex")}`;
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentForRequest("personal_sign", [
          signIn,
          NETWORK_VECTOR_WALLET,
        ])}
      />
    );
    expect(
      await screen.findByText(/Sign in from 6529 Desktop instead/)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^Continue on / })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tell 6529 Desktop and close" })
    ).toBeInTheDocument();
  });

  it("shows the fee drip message without a fingerprint", async () => {
    render(<BrowserWalletRequestPanel hash={await fragmentFor("fee-drip")} />);
    expect(
      await screen.findByText(
        "Ask 6529 to send a small amount of $fake6529 to this wallet for 6529 Network fees."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/Content fingerprint/)).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Sign in wallet" })
    );
    await waitFor(() => expect(signMessageAsync).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(
        /^Signed\. 6529 Desktop now asks 6529 to send \$fake6529/
      )
    ).toBeInTheDocument();
  });
});
