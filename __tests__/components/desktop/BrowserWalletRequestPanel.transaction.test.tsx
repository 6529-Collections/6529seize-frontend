/**
 * @jest-environment-options {"url": "http://localhost:6529/browser-connector"}
 */
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ExecutionRevertedError, numberToHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  __resetWalletAskedMemoryForTests,
  markWalletAsked,
} from "@/components/desktop/walletAskedMarker";
import BrowserWalletRequestPanel from "@/components/desktop/BrowserWalletRequestPanel";
import {
  buildWalletRequestFragment,
  type WalletRequestEnvelope,
} from "@/lib/desktop/wallet-forwarding";

// Public development key (Hardhat/Anvil account 0); never funded.
const shell = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);

const ADDRESS = "0x1111111111111111111111111111111111111111";
const SUBSCRIPTIONS = "0xcaac2b43b1b40edbfaddb5aebde9a90a27e1a3be";
const OTHER = "0x2222222222222222222222222222222222222222";
const ID = "Q".repeat(43);
const HASH = `0x${"cd".repeat(32)}`;
const TOP_UP = 65_290_000_000_000_000n;

let account: { isConnected: boolean; address?: string; chainId?: number } = {
  isConnected: true,
  address: ADDRESS,
  chainId: 1,
};
const sendTransactionAsync = jest.fn();
const call = jest.fn();
const publicClient = { call, readContract: jest.fn() };
const assign = jest.fn();

jest.mock("wagmi", () => ({
  useAccount: () => account,
  useConfig: () => ({ chains: [{ id: 1 }, { id: 11_155_111 }] }),
  useSignMessage: () => ({ signMessageAsync: jest.fn() }),
  useSignTypedData: () => ({ signTypedDataAsync: jest.fn() }),
  useSwitchChain: () => ({ switchChainAsync: jest.fn() }),
  useSendTransaction: () => ({ sendTransactionAsync }),
  usePublicClient: () => publicClient,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect: jest.fn() }),
}));
jest.mock("@/helpers/desktop-navigation", () => ({
  loadDesktopUrlInPlace: (url: string) => assign(url),
}));

const envelope = (
  to: string,
  value: bigint,
  expiresIn = 300_000
): WalletRequestEnvelope => {
  const issuedAt = Date.now();
  return {
    v: 1,
    id: ID,
    scheme: "localcore6529",
    origin: globalThis.location.origin,
    issuedAt,
    expiresAt: issuedAt + expiresIn,
    request: {
      method: "eth_sendTransaction",
      params: [{ from: ADDRESS, to, data: "0x", value: numberToHex(value) }],
      address: ADDRESS,
      chainId: 1,
    },
  };
};

async function fragmentFor(value: WalletRequestEnvelope): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const fragment = buildWalletRequestFragment(
    bytes,
    await shell.signMessage({ message: { raw: bytes } })
  );
  if (fragment === null) throw new Error("fragment too large");
  return fragment;
}

const returnedData = () => {
  const link = assign.mock.calls[0]?.[0] as string;
  return JSON.parse(
    decodeURIComponent(link.slice("localcore6529://wallet?data=".length))
  ) as unknown;
};

const sendButton = () => screen.getByRole("button", { name: "Send in wallet" });

describe("BrowserWalletRequestPanel: transactions", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    __resetWalletAskedMemoryForTests();
    account = { isConnected: true, address: ADDRESS, chainId: 1 };
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ signer: shell.address }),
    })) as unknown as typeof fetch;
    call.mockResolvedValue({ data: "0x" });
    sendTransactionAsync.mockResolvedValue(HASH);
  });

  it("shows the decoded transaction, checks it and returns the hash", async () => {
    const issuedAt = Date.now();
    // Exercise the maximum lifetime when the clock advances between reads.
    jest
      .spyOn(Date, "now")
      .mockReturnValueOnce(issuedAt)
      .mockReturnValueOnce(issuedAt + 1);
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByText("Top up your Memes subscription balance")
    ).toBeInTheDocument();
    expect(screen.getByText(/6529 subscriptions wallet/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "0xCaAc2b43b1b40eDBFAdDB5aebde9A90a27E1A3be",
      })
    ).toHaveAttribute(
      "href",
      "https://etherscan.io/address/0xCaAc2b43b1b40eDBFAdDB5aebde9A90a27E1A3be"
    );
    expect(
      screen.getByText("0.06529 ETH, plus the network fee your wallet sets")
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Checked: this transaction would go through now.")
    ).toBeInTheDocument();
    expect(call).toHaveBeenCalledWith({
      account: "0x1111111111111111111111111111111111111111",
      to: "0xCaAc2b43b1b40eDBFAdDB5aebde9A90a27E1A3be",
      data: "0x",
      value: TOP_UP,
    });

    await userEvent.click(sendButton());

    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(sendTransactionAsync).toHaveBeenCalledWith({
      account: ADDRESS,
      chainId: 1,
      to: SUBSCRIPTIONS,
      data: "0x",
      value: TOP_UP,
    });
    expect(returnedData()).toEqual({ v: 1, id: ID, ok: true, value: HASH });
    expect(
      screen.getByRole("link", { name: "View the transaction on Etherscan" })
    ).toHaveAttribute("href", `https://etherscan.io/tx/${HASH}`);
  });

  it("words a closed wallet prompt for a transaction and lets the user send again", async () => {
    sendTransactionAsync.mockRejectedValueOnce(
      Object.assign(new Error("User rejected"), { code: 4001 })
    );
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByText("Checked: this transaction would go through now.")
    ).toBeInTheDocument();
    await userEvent.click(sendButton());
    expect(
      await screen.findByText(
        "You closed the request in your wallet. Nothing was sent. Send again, or decline."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/Sign again/)).not.toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
    // The Send button is still there, and sending again works.
    await userEvent.click(sendButton());
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(returnedData()).toEqual({ v: 1, id: ID, ok: true, value: HASH });
  });

  it("blocks a transaction that would fail and can check again", async () => {
    call.mockRejectedValue(
      new ExecutionRevertedError({ message: "Claim inactive" })
    );
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("alert")
          .some((element) =>
            /This transaction would fail/.test(element.textContent ?? "")
          )
      ).toBe(true)
    );
    expect(sendButton()).toBeDisabled();
    call.mockResolvedValue({ data: "0x" });
    await userEvent.click(screen.getByRole("button", { name: "Check again" }));
    await waitFor(() => expect(sendButton()).toBeEnabled());
  });

  it("lets the user send anyway when the check cannot run", async () => {
    call.mockRejectedValue(new Error("network down"));
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByText(/could not be checked right now/)
    ).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Send anyway" }));
    expect(sendButton()).toBeEnabled();
    expect(sendButton()).toHaveAccessibleDescription(
      /could not be checked right now/
    );
  });

  it("asks for confirmation of a high-impact transaction", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, 2n * 10n ** 18n))}
      />
    );
    expect(
      await screen.findByText("This sends more than 1 ETH.")
    ).toBeInTheDocument();
    await screen.findByText("Checked: this transaction would go through now.");
    expect(sendButton()).toBeDisabled();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "I understand" })
    );
    expect(sendButton()).toBeEnabled();
  });

  it("refuses a transaction outside the allow-list", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(OTHER, 1n))}
      />
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /will not ask your wallet to send this transaction/
    );
    expect(
      screen.queryByRole("button", { name: "Send in wallet" })
    ).not.toBeInTheDocument();
    expect(call).not.toHaveBeenCalled();
  });

  it("asks for the request's network before sending", async () => {
    account = { isConnected: true, address: ADDRESS, chainId: 11_155_111 };
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByRole("button", { name: "Switch network" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Send in wallet" })
    ).not.toBeInTheDocument();
  });

  it("offers no Send with less than 45 seconds left", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP, 30_000))}
      />
    );
    expect(
      await screen.findByText(/Less than a minute is left/)
    ).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
  });

  it("offers no Decline while the wallet prompt is open or after a wallet error", async () => {
    let fail!: (error: Error) => void;
    sendTransactionAsync.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject;
        })
    );
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByText("Checked: this transaction would go through now.")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
    await userEvent.click(sendButton());
    // The prompt is open: a decline here could not stop the wallet sending.
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Decline" })
      ).not.toBeInTheDocument()
    );
    fail(new Error("wallet disconnected"));
    // After a wallet error the wallet may still send: still no Decline.
    await waitFor(() =>
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0)
    );
    expect(
      screen.queryByRole("button", { name: "Decline" })
    ).not.toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });

  it("offers Decline again once the wallet refused the prompt", async () => {
    sendTransactionAsync.mockRejectedValueOnce(
      Object.assign(new Error("User rejected"), { code: 4001 })
    );
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByText("Checked: this transaction would go through now.")
    ).toBeInTheDocument();
    await userEvent.click(sendButton());
    await userEvent.click(
      await screen.findByRole("button", { name: "Decline" })
    );
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(returnedData()).toEqual({
      v: 1,
      id: ID,
      ok: false,
      code: "rejected",
    });
  });

  it("offers neither Send nor Decline after a reload while the wallet may still send", async () => {
    // An earlier load of this page put the request to the wallet.
    markWalletAsked(ID, "earlier-load");
    __resetWalletAskedMemoryForTests();
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByText(/This request is already with your wallet/)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Decline" })
    ).not.toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
  });

  it("hides Decline when another tab puts the request to the wallet", async () => {
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByRole("button", { name: "Decline" })
    ).toBeInTheDocument();
    act(() => {
      markWalletAsked(ID, "other-tab");
      globalThis.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Decline" })
      ).not.toBeInTheDocument()
    );
  });

  it("never opens a second wallet prompt after a wallet error", async () => {
    sendTransactionAsync.mockRejectedValueOnce(new Error("relay dropped"));
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByText("Checked: this transaction would go through now.")
    ).toBeInTheDocument();
    await userEvent.click(sendButton());
    await waitFor(() => expect(sendButton()).toBeDisabled());
    expect(
      screen.queryByRole("button", { name: "Decline" })
    ).not.toBeInTheDocument();
    expect(sendTransactionAsync).toHaveBeenCalledTimes(1);
  });

  it("keeps Send and Decline away after a wallet error when storage throws", async () => {
    const getItem = Storage.prototype.getItem;
    const setItem = Storage.prototype.setItem;
    const blocked = (key: string) => key.startsWith("6529-wallet-asked:");
    jest
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(function (this: Storage, key: string) {
        if (blocked(key)) throw new DOMException("blocked", "SecurityError");
        return getItem.call(this, key);
      });
    jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, key: string, value: string) {
        if (blocked(key)) throw new DOMException("blocked", "SecurityError");
        setItem.call(this, key, value);
      });
    sendTransactionAsync.mockRejectedValueOnce(new Error("relay dropped"));
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(SUBSCRIPTIONS, TOP_UP))}
      />
    );
    expect(
      await screen.findByText("Checked: this transaction would go through now.")
    ).toBeInTheDocument();
    await userEvent.click(sendButton());
    await waitFor(() => expect(sendButton()).toBeDisabled());
    expect(
      screen.queryByRole("button", { name: "Decline" })
    ).not.toBeInTheDocument();
    expect(sendTransactionAsync).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it("does not tell the app a refused transaction was declined while the wallet has it", async () => {
    // Another tab, running other code, already put this request to the wallet.
    markWalletAsked(ID, "other-tab");
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope(OTHER, 1n))}
      />
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /will not ask your wallet to send this transaction/
    );
    expect(
      screen.getByText(/This request is already with your wallet/)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Tell 6529 Desktop and close" })
    ).not.toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });
});
