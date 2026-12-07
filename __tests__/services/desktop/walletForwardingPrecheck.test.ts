/**
 * @jest-environment-options {"url": "http://localhost:6529/"}
 */
import { toHex } from "viem";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { isDesktopShell } from "@/helpers/desktop-shell";
import { parseWalletRequest } from "@/lib/desktop/wallet-forwarding";
import {
  buildDropSignatureContext,
  readWalletPayloadHash,
  shortWalletPayloadHash,
} from "@/lib/desktop/walletRequestContext";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import {
  buildNetworkVectors,
  NETWORK_VECTOR_ID,
  NETWORK_VECTOR_NOW,
  NETWORK_VECTOR_WALLET,
} from "@/__tests__/fixtures/desktop-wallet-network/vectors";
import {
  desktopWalletAcceptsContext,
  desktopWalletSignsNetwork,
  desktopWalletSignsSafeTx,
  showDesktopWalletRefusal,
  showDesktopWalletSafeTxRefusal,
  showDesktopWalletTransactionRefusal,
} from "@/services/desktop/desktopBrowserWallet";
import { desktopWalletTrades } from "@/lib/desktop/wallet-market/trades";
import {
  buildSafeTxVectors,
  SAFE_TX_SIGNER,
} from "@/__tests__/fixtures/desktop-wallet-safe-tx/vectors";
import { walletForwardingPrecheck } from "@/services/desktop/walletForwardingPrecheck";
import {
  buildMarketVectors,
  MARKET_VECTOR_FROM,
} from "@/__tests__/fixtures/desktop-wallet-market/vectors";
import {
  __resetWalletRequestContextsForTests,
  rememberWalletRequestContext,
} from "@/services/desktop/walletRequestContexts";
import { buildDropSignatureMessage } from "@/services/wallet-signatures/structured-wallet-signatures";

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
jest.mock("@/helpers/desktop-shell", () => ({
  isDesktopShell: jest.fn(),
  getDesktopWallet: jest.fn(() => null),
}));
jest.mock("@/lib/desktop/wallet-market/trades", () => ({
  desktopWalletTrades: jest.fn(() => false),
  setDesktopTradeActions: jest.fn(),
}));
jest.mock("@/services/desktop/desktopBrowserWallet", () => ({
  desktopWalletAcceptsContext: jest.fn(),
  desktopWalletSignsNetwork: jest.fn(() => false),
  desktopWalletSignsSafeTx: jest.fn(() => false),
  showDesktopWalletRefusal: jest.fn(),
  showDesktopWalletSafeTxRefusal: jest.fn(),
  showDesktopWalletTransactionRefusal: jest.fn(),
}));

const ADDRESS = "0x1111111111111111111111111111111111111111";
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
const FINGERPRINT = shortWalletPayloadHash(
  readWalletPayloadHash(MESSAGE, "drop")!
);

const requestFor = (text: string) => {
  const parsed = parseWalletRequest(
    {
      method: "personal_sign",
      params: [toHex(text), ADDRESS],
      address: ADDRESS,
      chainId: 1,
    },
    [1]
  );
  if (!parsed.ok) throw new Error(parsed.problem);
  return parsed.value;
};

describe("walletForwardingPrecheck", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetWalletRequestContextsForTests();
    jest.mocked(isDesktopShell).mockReturnValue(true);
    jest.mocked(desktopWalletAcceptsContext).mockReturnValue(true);
  });

  it("adds the remembered content and the fingerprint to a drop signature", () => {
    const context = buildDropSignatureContext({
      drop: DROP,
      termsOfService: null,
    });
    rememberWalletRequestContext(MESSAGE, () => context);
    expect(walletForwardingPrecheck(requestFor(MESSAGE))).toEqual({
      fingerprint: FINGERPRINT,
      context,
    });
    // Taken once.
    expect(walletForwardingPrecheck(requestFor(MESSAGE))).toEqual({
      fingerprint: FINGERPRINT,
    });
  });

  it("sends no content the page would not show, or to a shell that does not accept it", () => {
    rememberWalletRequestContext(MESSAGE, () =>
      buildDropSignatureContext({ drop: DROP, termsOfService: "other" })
    );
    expect(walletForwardingPrecheck(requestFor(MESSAGE))).toEqual({
      fingerprint: FINGERPRINT,
    });

    jest.mocked(desktopWalletAcceptsContext).mockReturnValue(false);
    rememberWalletRequestContext(MESSAGE, () =>
      buildDropSignatureContext({ drop: DROP, termsOfService: null })
    );
    expect(walletForwardingPrecheck(requestFor(MESSAGE))).toEqual({
      fingerprint: FINGERPRINT,
    });
  });

  it("keeps nothing on the web", () => {
    jest.mocked(isDesktopShell).mockReturnValue(false);
    const build = jest.fn(() => "{}");
    rememberWalletRequestContext(MESSAGE, build);
    expect(build).not.toHaveBeenCalled();
    expect(walletForwardingPrecheck(requestFor(MESSAGE))).toEqual({
      fingerprint: FINGERPRINT,
    });
  });

  it("refuses what the page would refuse", () => {
    expect(walletForwardingPrecheck(requestFor("free text"))).toBeNull();
    expect(showDesktopWalletRefusal).toHaveBeenCalledTimes(1);
  });

  it("sends a Safe transaction only to a 6529 Desktop with the same table", () => {
    const vector = buildSafeTxVectors().find(
      (item) => item.name === "a batch of registrations on both registries"
    )!;
    const parsed = parseWalletRequest(
      {
        method: "eth_signTypedData_v4",
        params: [SAFE_TX_SIGNER, vector.payload],
        address: SAFE_TX_SIGNER,
        chainId: vector.chainId,
      },
      [vector.chainId]
    );
    if (!parsed.ok) throw new Error(parsed.problem);
    jest.mocked(desktopWalletSignsSafeTx).mockReturnValue(false);
    expect(walletForwardingPrecheck(parsed.value)).toBeNull();
    expect(showDesktopWalletSafeTxRefusal).toHaveBeenCalled();
    jest.mocked(desktopWalletSignsSafeTx).mockReturnValue(true);
    expect(walletForwardingPrecheck(parsed.value)).toEqual({
      fingerprint: null,
    });
  });

  it("sends a 6529 Network signature only to a 6529 Desktop with the same table", () => {
    const clock = jest.spyOn(Date, "now").mockReturnValue(NETWORK_VECTOR_NOW);
    setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID });
    try {
      for (const name of ["vote-set", "fee-drip", "settlement-request"]) {
        const vector = buildNetworkVectors().find(
          (item) => item.name === name
        )!;
        const parsed = parseWalletRequest(
          {
            method: vector.method,
            params: [...vector.params],
            address: NETWORK_VECTOR_WALLET,
            chainId: 1,
          },
          [1]
        );
        if (!parsed.ok) throw new Error(parsed.problem);
        jest.mocked(desktopWalletSignsNetwork).mockReturnValue(false);
        jest.mocked(showDesktopWalletRefusal).mockClear();
        expect(walletForwardingPrecheck(parsed.value)).toBeNull();
        expect(showDesktopWalletRefusal).toHaveBeenCalledTimes(1);
        jest.mocked(desktopWalletSignsNetwork).mockReturnValue(true);
        expect(walletForwardingPrecheck(parsed.value)).toEqual({
          fingerprint: null,
        });
      }
    } finally {
      setTestPublicEnv({});
      clock.mockRestore();
    }
  });

  it("never sends a settle on a lane other than its decision's", () => {
    const clock = jest.spyOn(Date, "now").mockReturnValue(NETWORK_VECTOR_NOW);
    setTestPublicEnv({ NEXT_PUBLIC_CHAIN_NETWORK_ID: NETWORK_VECTOR_ID });
    jest.mocked(desktopWalletSignsNetwork).mockReturnValue(true);
    try {
      for (const name of [
        "settlement-request-lane-of-hex-text",
        "settlement-request-money-lane-0",
        "settlement-request-safety-lane-8",
      ]) {
        const vector = buildNetworkVectors().find(
          (item) => item.name === name
        )!;
        const parsed = parseWalletRequest(
          {
            method: vector.method,
            params: [...vector.params],
            address: NETWORK_VECTOR_WALLET,
            chainId: 1,
          },
          [1]
        );
        if (!parsed.ok) throw new Error(parsed.problem);
        jest.mocked(showDesktopWalletRefusal).mockClear();
        expect(walletForwardingPrecheck(parsed.value)).toBeNull();
        expect(showDesktopWalletRefusal).toHaveBeenCalledTimes(1);
      }
    } finally {
      jest.mocked(desktopWalletSignsNetwork).mockReturnValue(false);
      setTestPublicEnv({});
      clock.mockRestore();
    }
  });

  it("sends a trade only to a 6529 Desktop with the same market table", () => {
    const { transactions, orders } = buildMarketVectors();
    const buy = transactions.find((item) => item.name === "buy-gradient-eth")!;
    const parsedBuy = parseWalletRequest(
      {
        method: "eth_sendTransaction",
        params: [buy.tx],
        address: MARKET_VECTOR_FROM,
        chainId: 1,
      },
      [1]
    );
    if (!parsedBuy.ok) throw new Error(parsedBuy.problem);
    jest.mocked(desktopWalletTrades).mockReturnValue(false);
    // A transaction refusal throws, marked as never reaching the shell.
    expect(() => walletForwardingPrecheck(parsedBuy.value)).toThrow(
      expect.objectContaining({
        desktopForwarding: { code: "refused", reason: "app-refused" },
      })
    );
    expect(showDesktopWalletTransactionRefusal).toHaveBeenCalled();
    jest.mocked(desktopWalletTrades).mockReturnValue(true);
    expect(walletForwardingPrecheck(parsedBuy.value)).toEqual({
      fingerprint: null,
    });
    // A listing is a signature: refused with the signature wording.
    const listing = orders.find((item) => item.name === "list-gradient")!;
    const parsedListing = parseWalletRequest(
      {
        method: "eth_signTypedData_v4",
        params: [MARKET_VECTOR_FROM, listing.typedData],
        address: MARKET_VECTOR_FROM,
        chainId: 1,
      },
      [1]
    );
    if (!parsedListing.ok) throw new Error(parsedListing.problem);
    jest.mocked(desktopWalletTrades).mockReturnValue(false);
    jest.mocked(showDesktopWalletRefusal).mockClear();
    expect(walletForwardingPrecheck(parsedListing.value)).toBeNull();
    expect(showDesktopWalletRefusal).toHaveBeenCalled();
  });
});
