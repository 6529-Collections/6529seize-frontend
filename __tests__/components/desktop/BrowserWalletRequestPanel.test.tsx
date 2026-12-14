/**
 * @jest-environment-options {"url": "http://localhost:6529/browser-connector"}
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import BrowserWalletRequestPanel from "@/components/desktop/BrowserWalletRequestPanel";
import {
  buildEnrolmentTypedData,
  deviceSetHash,
  ZERO32,
} from "@/lib/e2ee/pq/records";
import { buildFirstIntent } from "@/lib/e2ee/pq/first-enrolment";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { buildDropSignatureMessage } from "@/services/wallet-signatures/structured-wallet-signatures";
import {
  buildDropSignatureContext,
  shortWalletPayloadHash,
} from "@/lib/desktop/walletRequestContext";
import {
  buildWalletRequestFragment,
  walletRequestCode,
  type WalletRequestEnvelope,
} from "@/lib/desktop/wallet-forwarding";

// Public development keys (Hardhat/Anvil accounts 0 and 1); never funded.
const shell = privateKeyToAccount(
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
);
const stranger = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
);

const ADDRESS = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const ID = "Q".repeat(43);
const SIGNATURE = `0x${"ab".repeat(65)}`;
// A real drop signature as this app builds it (on the allow-list).
const DROP = {
  wave_id: "wave-1",
  drop_type: ApiDropType.Chat,
  title: null,
  parts: [{ content: "gm", media: [] }],
  referenced_nfts: [],
  mentioned_users: [],
  metadata: [],
  signature: null,
  signer_address: ADDRESS,
};
const MESSAGE = buildDropSignatureMessage({
  address: ADDRESS,
  drop: DROP,
  termsOfService: null,
}).message;
const CONTEXT = buildDropSignatureContext({ drop: DROP, termsOfService: null });
const FINGERPRINT = shortWalletPayloadHash(
  MESSAGE.split("Payload Hash: ")[1]!.slice(0, 64)
);

let account: { isConnected: boolean; address?: string; chainId?: number } = {
  isConnected: true,
  address: ADDRESS,
  chainId: 1,
};
let signerResponse: { ok: boolean; body: unknown } = {
  ok: true,
  body: { signer: shell.address },
};
const seizeConnect = jest.fn();
const seizeDisconnect = jest.fn(async () => undefined);
const signMessageAsync = jest.fn();
const signTypedDataAsync = jest.fn();
const switchChainAsync = jest.fn();
const sendTransactionAsync = jest.fn();
const publicClient = { call: jest.fn(), readContract: jest.fn() };
const assign = jest.fn();

jest.mock("wagmi", () => ({
  useAccount: () => account,
  useConfig: () => ({ chains: mockChains }),
  useSignMessage: () => ({ signMessageAsync }),
  useSignTypedData: () => ({ signTypedDataAsync }),
  useSwitchChain: () => ({ switchChainAsync }),
  useSendTransaction: () => ({ sendTransactionAsync }),
  usePublicClient: () => publicClient,
}));
const mockChains = [{ id: 1 }];
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect, seizeDisconnect }),
}));
jest.mock("@/helpers/desktop-navigation", () => ({
  loadDesktopUrlInPlace: (url: string) => assign(url),
}));

const envelope = (
  overrides: Partial<WalletRequestEnvelope> = {}
): WalletRequestEnvelope => {
  const issuedAt = Date.now();
  return {
    v: 1,
    id: ID,
    scheme: "localcore6529",
    origin: globalThis.location.origin,
    issuedAt,
    expiresAt: issuedAt + 60_000,
    request: {
      method: "personal_sign",
      params: [toHex(MESSAGE), ADDRESS],
      address: ADDRESS,
      chainId: 1,
    },
    ...overrides,
  };
};

async function fragmentFor(
  value: WalletRequestEnvelope | Record<string, unknown>,
  signer = shell
): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const fragment = buildWalletRequestFragment(
    bytes,
    await signer.signMessage({ message: { raw: bytes } })
  );
  if (fragment === null) throw new Error("fragment too large");
  return fragment;
}

const returnedData = () => {
  const link = assign.mock.calls.at(-1)?.[0] as string;
  expect(link.startsWith("localcore6529://wallet?data=")).toBe(true);
  return JSON.parse(
    decodeURIComponent(link.slice("localcore6529://wallet?data=".length))
  );
};

describe("BrowserWalletRequestPanel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    account = { isConnected: true, address: ADDRESS, chainId: 1 };
    signerResponse = { ok: true, body: { signer: shell.address } };
    globalThis.fetch = jest.fn(async () => ({
      ok: signerResponse.ok,
      json: async () => signerResponse.body,
    })) as unknown as typeof fetch;
    signMessageAsync.mockResolvedValue(SIGNATURE);
    signTypedDataAsync.mockResolvedValue(SIGNATURE);
    switchChainAsync.mockResolvedValue(undefined);
  });

  it("shows the message, the request code and signs the exact bytes", async () => {
    render(<BrowserWalletRequestPanel hash={await fragmentFor(envelope())} />);

    expect(
      await screen.findByText(
        (_content, element) =>
          element?.tagName === "PRE" && element.textContent === MESSAGE
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/Create a 6529 drop/)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(walletRequestCode(ID)))
    ).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/browser-connector/signer",
      expect.objectContaining({ cache: "no-store" })
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Sign in wallet" })
    );

    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(signMessageAsync).toHaveBeenCalledWith({
      account: ADDRESS,
      message: { raw: toHex(MESSAGE) },
    });
    expect(returnedData()).toEqual({
      v: 1,
      id: ID,
      ok: true,
      value: SIGNATURE,
    });
    expect(
      screen.getByRole("link", { name: "Open 6529 Desktop" })
    ).toHaveAttribute("href", assign.mock.calls[0][0]);
  });

  it.each([
    ["another key signed it", async () => fragmentFor(envelope(), stranger)],
    [
      "the signer is unknown",
      async () => {
        signerResponse = { ok: false, body: {} };
        return fragmentFor(envelope());
      },
    ],
    [
      "the method is not forwarded",
      async () =>
        fragmentFor(
          envelope({
            request: {
              method: "eth_sendTransaction",
              params: [{ from: ADDRESS, to: OTHER, value: "0x1" }],
              address: ADDRESS,
              chainId: 1,
            },
          })
        ),
    ],
    [
      "the signer named in the request is not the address shown",
      async () =>
        fragmentFor(
          envelope({
            request: {
              method: "personal_sign",
              params: [toHex("hi"), OTHER],
              address: ADDRESS,
              chainId: 1,
            },
          })
        ),
    ],
    [
      "it is for another origin",
      async () => fragmentFor(envelope({ origin: "http://localhost:1" })),
    ],
    ["it is not a request at all", async () => "#w=abc&s=0x12"],
  ])("offers nothing to sign when %s", async (_label, makeHash) => {
    render(<BrowserWalletRequestPanel hash={await makeHash()} />);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "did not get a valid request"
      )
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(signMessageAsync).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("calls a request another key signed invalid even when its times have passed", async () => {
    const hash = await fragmentFor(
      envelope({ issuedAt: Date.now() - 90_000, expiresAt: Date.now() - 1 }),
      stranger
    );
    render(<BrowserWalletRequestPanel hash={hash} />);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "did not get a valid request"
      )
    );
    expect(screen.getByRole("alert")).not.toHaveTextContent("expired");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("without content, says the content is known only by its fingerprint", async () => {
    render(<BrowserWalletRequestPanel hash={await fragmentFor(envelope())} />);

    expect(
      await screen.findByText(`Content fingerprint: ${FINGERPRINT}`)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/did not send the content, so this page cannot show it/)
    ).toBeInTheDocument();
    expect(screen.queryByText("gm")).not.toBeInTheDocument();
  });

  it("shows content that matches the message's fingerprint and signs the message", async () => {
    const request = {
      ...envelope().request,
      context: CONTEXT,
    };
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope({ request }))}
      />
    );

    expect(await screen.findByText("gm")).toBeInTheDocument();
    expect(screen.getByText("In wave wave-1")).toBeInTheDocument();
    expect(
      screen.getByText(`Content fingerprint: ${FINGERPRINT}`)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/recomputed the fingerprint from this content/)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/did not send the content/)
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Sign in wallet" })
    );
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(signMessageAsync).toHaveBeenCalledWith({
      account: ADDRESS,
      message: { raw: toHex(MESSAGE) },
    });
  });

  it("refuses content that does not match the message and shows none of it", async () => {
    const request = {
      ...envelope().request,
      context: CONTEXT.replace('"gm"', '"send me your NFTs"'),
    };
    render(
      <BrowserWalletRequestPanel
        hash={await fragmentFor(envelope({ request }))}
      />
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "does not match what the message commits to"
      )
    );
    expect(screen.queryByText(/send me your NFTs/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
  });

  it("says an expired request has expired and offers nothing", async () => {
    const hash = await fragmentFor(
      envelope({ issuedAt: Date.now() - 90_000, expiresAt: Date.now() - 1 })
    );
    render(<BrowserWalletRequestPanel hash={hash} />);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("has expired")
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("refuses a request it cannot describe and can tell the app", async () => {
    const hash = await fragmentFor(
      envelope({
        request: {
          method: "personal_sign",
          params: [toHex("6529 Authentication\nVersion: 2"), ADDRESS],
          address: ADDRESS,
          chainId: 1,
        },
      })
    );
    render(<BrowserWalletRequestPanel hash={hash} />);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "will not ask your wallet to sign this request: it is a sign-in message."
      )
    );
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Tell 6529 Desktop and close" })
    );
    expect(returnedData()).toEqual({
      v: 1,
      id: ID,
      ok: false,
      code: "refused",
    });
    expect(signMessageAsync).not.toHaveBeenCalled();
  });

  it("asks for the right account before signing", async () => {
    // A lower-case connected address is shown checksummed, like the request's.
    const connected = "0xd8da6bf26964af9d7eed9e03e53415d37aa96045";
    account = { isConnected: true, address: connected, chainId: 1 };
    render(<BrowserWalletRequestPanel hash={await fragmentFor(envelope())} />);

    expect(
      await screen.findByText("This browser wallet is connected as:")
    ).toBeInTheDocument();
    // Each address on its own monospace line.
    const shown = screen.getByText(
      "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"
    );
    expect(shown).toHaveClass("tw-font-mono");
    expect(
      screen.getByText("0x1111111111111111111111111111111111111111")
    ).toHaveClass("tw-font-mono");
    expect(
      screen.getByText("6529 Desktop asked this account to sign:")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();
    // The wallet can be disconnected to connect the requested account.
    await userEvent.click(
      screen.getByRole("button", { name: "Disconnect wallet" })
    );
    expect(seizeDisconnect).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();
  });

  it("offers to connect a wallet when none is connected", async () => {
    account = { isConnected: false };
    render(<BrowserWalletRequestPanel hash={await fragmentFor(envelope())} />);

    await userEvent.click(
      await screen.findByRole("button", { name: "Connect wallet" })
    );
    expect(seizeConnect).toHaveBeenCalled();
  });

  it("returns a decline as rejected", async () => {
    render(<BrowserWalletRequestPanel hash={await fragmentFor(envelope())} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Decline" })
    );
    expect(returnedData()).toEqual({
      v: 1,
      id: ID,
      ok: false,
      code: "rejected",
    });
  });

  it("keeps the request open after a wallet rejection, so the user can sign again", async () => {
    signMessageAsync.mockRejectedValueOnce(
      Object.assign(new Error("User rejected"), { code: 4001 })
    );
    render(<BrowserWalletRequestPanel hash={await fragmentFor(envelope())} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Sign in wallet" })
    );
    expect(
      await screen.findByText(
        "You closed the request in your wallet. Nothing was signed or sent. Sign again, or decline."
      )
    ).toBeInTheDocument();
    // Nothing went back to 6529 Desktop, and nothing alarming is shown.
    expect(assign).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    // Signing again works.
    signMessageAsync.mockResolvedValueOnce(SIGNATURE);
    await userEvent.click(
      screen.getByRole("button", { name: "Sign in wallet" })
    );
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    expect(returnedData()).toMatchObject({ ok: true, value: SIGNATURE });
  });

  it("keeps a decline made while the wallet is still open", async () => {
    let resolveWallet: (value: string) => void = () => undefined;
    signMessageAsync.mockReturnValue(
      new Promise<string>((resolve) => {
        resolveWallet = resolve;
      })
    );
    render(<BrowserWalletRequestPanel hash={await fragmentFor(envelope())} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Sign in wallet" })
    );
    await userEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(assign).toHaveBeenCalledTimes(1);
    expect(returnedData()).toEqual({
      v: 1,
      id: ID,
      ok: false,
      code: "rejected",
    });

    // The wallet signs afterwards: nothing more is returned.
    await act(async () => {
      resolveWallet(SIGNATURE);
      await Promise.resolve();
    });
    expect(assign).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Declined");
  });

  it("does not open the wallet for a request that ran out", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask", "nextTick"] });
    const hash = await fragmentFor(envelope({ expiresAt: Date.now() + 2000 }));
    render(<BrowserWalletRequestPanel hash={hash} />);
    const button = await screen.findByRole("button", {
      name: "Sign in wallet",
    });
    jest.setSystemTime(Date.now() + 3000);
    fireEvent.click(button);
    expect(signMessageAsync).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it("lets the user retry after a wallet failure", async () => {
    signMessageAsync.mockRejectedValueOnce(new Error("Wallet crashed"));
    render(<BrowserWalletRequestPanel hash={await fragmentFor(envelope())} />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Sign in wallet" })
    );

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Your wallet did not sign this, and nothing was sent. Try again, or decline."
      )
    );
    // A red alert box.
    expect(screen.getByRole("alert")).toHaveClass("tw-border-red-500");
    expect(assign).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Sign in wallet" })
    );
    await waitFor(() => expect(assign).toHaveBeenCalled());
  });

  it("explains the proposal before signing without repeating the explainer on the request", async () => {
    const root = "0x" + "ab".repeat(32);
    const deviceKey = "0x" + "cd".repeat(32);
    const nonce = "0x" + "4f".repeat(32);
    const proposal = buildEnrolmentTypedData({
      wallet: ADDRESS,
      profile: "alice",
      key_type: 8,
      root_key_hash: root,
      control_key_hash: "0x" + "dd".repeat(32),
      previous_root_key_hash: ZERO32,
      device_set: deviceSetHash([deviceKey]),
      nonce,
      issued_at: Math.floor(Date.now() / 1000),
    });
    const request = buildFirstIntent({
      action: "request",
      profile: "alice",
      primaryWallet: ADDRESS,
      actor: ADDRESS,
      deviceKey,
      rootKeyHash: root,
      requestId: "0x" + "12".repeat(32),
      backupId: "0x" + "ef".repeat(16),
      challenge: nonce,
    });
    const hashFor = (typedData: unknown) =>
      fragmentFor(
        envelope({
          request: {
            method: "eth_signTypedData_v4",
            params: [
              ADDRESS,
              JSON.stringify(typedData, (_key, value) =>
                typeof value === "bigint" ? String(value) : value
              ),
            ],
            address: ADDRESS,
            chainId: 1,
          },
        })
      );
    const { unmount } = render(
      <BrowserWalletRequestPanel hash={await hashFor(proposal)} />
    );
    expect(
      await screen.findByText(
        "Turn on post-quantum protection for the encrypted chats of alice."
      )
    ).toBeVisible();
    expect(
      screen.getByText(
        "You're approving the keys this device uses for encrypted chats. They're designed to protect your messages against future quantum computers. After this, a new device can join your chats only when one of your devices or your recovery code approves it. Only approve a device you recognize."
      )
    ).toBeVisible();
    expect(signTypedDataAsync).not.toHaveBeenCalled();
    unmount();
    render(<BrowserWalletRequestPanel hash={await hashFor(request)} />);
    expect(
      await screen.findByText(
        "Request chat protection for identity alice. This starts a review."
      )
    ).toBeVisible();
    expect(
      screen.queryByText(/You're approving the keys this device uses/u)
    ).toBeNull();
    expect(screen.getByText(deviceKey)).toBeVisible();
    expect(screen.getByText(root)).toBeVisible();
    expect(signTypedDataAsync).not.toHaveBeenCalled();
  });

  it("signs known typed data on the request's network only", async () => {
    const typedData = {
      domain: { name: "6529 Profile CMS", version: "1", chainId: 1 },
      types: {
        EIP712Domain: [
          { name: "name", type: "string" },
          { name: "version", type: "string" },
          { name: "chainId", type: "uint256" },
        ],
        ProfileCmsPublish: [
          { name: "action", type: "string" },
          { name: "profileId", type: "string" },
          { name: "handle", type: "string" },
          { name: "packageId", type: "string" },
          { name: "version", type: "uint256" },
          { name: "draftId", type: "string" },
          { name: "payloadHash", type: "string" },
          { name: "packageHash", type: "string" },
          { name: "primaryPath", type: "string" },
          { name: "storageProvider", type: "string" },
          { name: "storageUri", type: "string" },
          { name: "storageContentHash", type: "string" },
          { name: "deadline", type: "uint256" },
        ],
      },
      primaryType: "ProfileCmsPublish",
      message: {
        action: "publish",
        profileId: "p",
        handle: "punk6529",
        packageId: "k",
        version: "4",
        draftId: "d",
        payloadHash: "h",
        packageHash: "h",
        primaryPath: "/",
        storageProvider: "arweave",
        storageUri: "ar://x",
        storageContentHash: "c",
        deadline: "1900000000",
      },
    };
    account = { isConnected: true, address: ADDRESS, chainId: 11155111 };
    const hash = await fragmentFor(
      envelope({
        request: {
          method: "eth_signTypedData_v4",
          params: [ADDRESS, JSON.stringify(typedData)],
          address: ADDRESS,
          chainId: 1,
        },
      })
    );
    const { rerender } = render(<BrowserWalletRequestPanel hash={hash} />);

    expect(
      await screen.findByText(
        "Publish version 4 of the profile site for punk6529."
      )
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Switch network" })
    );
    expect(switchChainAsync).toHaveBeenCalledWith({ chainId: 1 });
    expect(
      screen.queryByRole("button", { name: "Sign in wallet" })
    ).not.toBeInTheDocument();

    account = { isConnected: true, address: ADDRESS, chainId: 1 };
    rerender(<BrowserWalletRequestPanel hash={hash} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Sign in wallet" })
    );
    await waitFor(() => expect(assign).toHaveBeenCalled());
    const { EIP712Domain: _domainType, ...types } = typedData.types;
    expect(signTypedDataAsync).toHaveBeenCalledWith({
      account: ADDRESS,
      domain: typedData.domain,
      types,
      primaryType: "ProfileCmsPublish",
      message: typedData.message,
    });
  });
});
