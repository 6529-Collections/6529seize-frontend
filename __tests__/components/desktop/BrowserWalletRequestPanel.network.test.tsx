/**
 * @jest-environment-options {"url": "http://localhost:6529/browser-connector"}
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { privateKeyToAccount } from "viem/accounts";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import {
  buildNetworkVectors,
  NETWORK_VECTOR_ID,
  NETWORK_VECTOR_NOW,
  NETWORK_VECTOR_WALLET,
} from "@/__tests__/fixtures/desktop-wallet-network/vectors";
import BrowserWalletRequestPanel from "@/components/desktop/BrowserWalletRequestPanel";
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
  const issuedAt = Date.now();
  const envelope: WalletRequestEnvelope = {
    v: 1,
    id: ID,
    scheme: "localcore6529",
    origin: globalThis.location.origin,
    issuedAt,
    expiresAt: issuedAt + WALLET_REQUEST_TTL_MS,
    request: {
      method: vector.method,
      params: [...vector.params],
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

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, "now").mockReturnValue(NETWORK_VECTOR_NOW);
  setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID });
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ signer: shell.address }),
  })) as unknown as typeof fetch;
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

    it("says nothing when the browser refuses the copy", async () => {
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
        data: { number: 925, author: `0x${"aa".repeat(32)}` },
      },
      [`/v1/decisions/0x${"d1".repeat(32)}`]: {
        data: { waveId: `0x${"05".repeat(32)}` },
      },
      [`/v1/waves/0x${"05".repeat(32)}`]: {
        data: { legacyId: "1671d298-91fa-4b9f-9600-900dfbb057cf" },
      },
      "/waves/1671d298-91fa-4b9f-9600-900dfbb057cf": { name: "Main Stage" },
      "/browser-connector/signer": { signer: shell.address },
    };
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      const key = Object.keys(answers).find((k) => path.endsWith(k));
      return {
        ok: key !== undefined,
        json: async () => (key === undefined ? {} : answers[key]),
      };
    }) as unknown as typeof fetch;
    render(<BrowserWalletRequestPanel hash={await fragmentFor("vote-set")} />);
    expect(await screen.findByText("Entry #925 by artist")).toBeInTheDocument();
    expect(
      await screen.findByText("Decision in the wave Main Stage")
    ).toBeInTheDocument();
    expect(await screen.findByText("Your identity: voter")).toBeInTheDocument();
    expect(
      screen.getByText("From 6529 Network data, not part of what you sign:")
    ).toBeInTheDocument();
    expect(
      screen.getByText(/You can change or remove this vote later/)
    ).toBeInTheDocument();
  });

  it("refuses a transfer and offers only to tell the app", async () => {
    render(
      <BrowserWalletRequestPanel hash={await fragmentFor("balance-transfer")} />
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
    expect(screen.getByRole("link", { name: /^Continue on / })).toHaveAttribute(
      "target",
      "_blank"
    );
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
