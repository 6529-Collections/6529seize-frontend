import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { WagmiContext } from "wagmi";
import { startChainRatingProgress } from "@/components/chain-identity/chainRatingProgress";
import { fetchChainRuleVersion } from "@/components/chain-identity/chainRuleVersion";
import { useChainRatingWriter } from "@/components/chain-identity/useChainRatingWriter";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { writeChainRating } from "@/lib/chain-identity/ratingWriter";

const mockSetToast = jest.fn();
const mockStage = jest.fn();
const mockStop = jest.fn();
const OWN_WALLET = "0x00000000000000000000000000000000000000aa";
const OTHER_WALLET = "0x00000000000000000000000000000000000000bb";
/** The signed-in identity: one wallet, OWN_WALLET. */
const SIGNED_IN = {
  handle: "alice",
  display: "alice",
  primary_wallet: OWN_WALLET,
  wallets: [{ wallet: OWN_WALLET, display: "alice.eth", tdh: 1 }],
} as unknown as ApiIdentity;
let mockAuth: Record<string, unknown> = {};
let mockWallet: string | undefined = OWN_WALLET;

jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  fetchChainRuleVersion: jest.fn(async () => 7),
}));
jest.mock("@/components/chain-identity/chainRatingProgress", () => ({
  startChainRatingProgress: jest.fn(),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockAuth,
}));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => true,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({ address: mockWallet }),
}));
jest.mock("@/lib/chain-identity/ratingWriter", () => ({
  writeChainRating: jest.fn(),
}));

const wrapper = ({ children }: { readonly children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <WagmiContext.Provider value={{} as never}>
      {children}
    </WagmiContext.Provider>
  </QueryClientProvider>
);

const profile = { handle: "rated_one", wallets: [] } as unknown as ApiIdentity;

beforeEach(() => {
  jest.clearAllMocks();
  (startChainRatingProgress as jest.Mock).mockReturnValue({
    stage: mockStage,
    stop: mockStop,
  });
  mockWallet = OWN_WALLET;
  mockAuth = {
    setToast: mockSetToast,
    connectedProfile: SIGNED_IN,
    fetchingProfile: false,
    activeProfileProxy: null,
  };
});

it("says the fee before the wallet signs in place of this browser's key", async () => {
  (writeChainRating as jest.Mock).mockImplementation(
    async (
      _config: unknown,
      _wallet: unknown,
      input: { readonly onWalletFee?: (maxFee: bigint) => void }
    ) => {
      input.onWalletFee?.(412_500_000_000_000_000n);
    }
  );
  const { result } = renderHook(() => useChainRatingWriter(), { wrapper });
  await result.current?.({
    matter: "REP",
    profile,
    category: "Art",
    amount: 5,
  });
  expect(mockSetToast).toHaveBeenCalledWith({
    message:
      "This rating's fee, at most 0.4125 $fake6529, is more than this browser's key signs on its own. Check your wallet.",
    type: "warning",
  });
});

it("says nothing extra when the key or the wallet signs as usual", async () => {
  (writeChainRating as jest.Mock).mockResolvedValue(undefined);
  const { result } = renderHook(() => useChainRatingWriter(), { wrapper });
  await result.current?.({
    matter: "NIC",
    profile,
    category: null,
    amount: -2,
  });
  expect(writeChainRating).toHaveBeenCalledWith(
    {},
    OWN_WALLET,
    expect.objectContaining({
      matter: "NIC",
      value: -2n,
      category: null,
      ruleVersion: 7,
    })
  );
  expect(mockSetToast).not.toHaveBeenCalled();
});

describe("the progress toast", () => {
  const rate = async () => {
    const { result } = renderHook(() => useChainRatingWriter(), { wrapper });
    await result.current?.({
      matter: "REP",
      profile,
      category: "Art",
      amount: 5,
    });
  };

  it("follows the rating's steps and goes away once a block holds it", async () => {
    (writeChainRating as jest.Mock).mockImplementation(
      async (
        _config: unknown,
        _wallet: unknown,
        input: { readonly onStage?: (stage: string) => void }
      ) => {
        input.onStage?.("waiting");
        expect(mockStop).not.toHaveBeenCalled();
      }
    );
    await rate();
    expect(startChainRatingProgress).toHaveBeenCalledWith("en-US");
    expect(mockStage.mock.calls).toEqual([["waiting"]]);
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it("goes away when the rating fails, and the caller gets the reason", async () => {
    const refusal = new Error("refused");
    (writeChainRating as jest.Mock).mockRejectedValue(refusal);
    await expect(rate()).rejects.toBe(refusal);
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it("never stops the rating when it can't start", async () => {
    (startChainRatingProgress as jest.Mock).mockImplementation(() => {
      throw new Error("no words");
    });
    (writeChainRating as jest.Mock).mockResolvedValue(undefined);
    await rate();
    expect(writeChainRating).toHaveBeenCalledTimes(1);
  });
});

/** Rates once and gives the refusal, or null when the rating went ahead. */
const rateRefusal = async (): Promise<ChainOperationError | null> => {
  (writeChainRating as jest.Mock).mockResolvedValue(undefined);
  const { result } = renderHook(() => useChainRatingWriter(), { wrapper });
  try {
    await result.current?.({
      matter: "REP",
      profile,
      category: "Art",
      amount: 5,
    });
    return null;
  } catch (error) {
    return error as ChainOperationError;
  }
};

describe("the wallet that signs", () => {
  it("rates with another of the signed-in identity's wallets", async () => {
    const second = "0x00000000000000000000000000000000000000cc";
    mockAuth = {
      ...mockAuth,
      connectedProfile: {
        ...SIGNED_IN,
        wallets: [
          ...(SIGNED_IN.wallets ?? []),
          { wallet: second, display: second, tdh: 0 },
        ],
      },
    };
    mockWallet = second;
    await expect(rateRefusal()).resolves.toBeNull();
    expect(writeChainRating).toHaveBeenCalledWith(
      {},
      second,
      expect.objectContaining({ matter: "REP" })
    );
  });

  it("refuses a wallet of another identity before anything is read or signed", async () => {
    mockWallet = OTHER_WALLET;
    const refusal = await rateRefusal();
    expect(refusal).toBeInstanceOf(ChainOperationError);
    expect(refusal?.reason).toBe("signer_mismatch");
    expect(refusal?.resultName).toBe("OTHER_IDENTITY_WALLET");
    expect(refusal?.message).toBe(
      "Your wallet is on 0x0000…00bb, which isn't one of alice's wallets. Switch your wallet to one of alice's, then try again."
    );
    expect(fetchChainRuleVersion).not.toHaveBeenCalled();
    expect(writeChainRating).not.toHaveBeenCalled();
  });

  it("refuses a proxy, as the waves writes do", async () => {
    mockAuth = { ...mockAuth, activeProfileProxy: { id: "proxy-1" } };
    const refusal = await rateRefusal();
    expect(refusal?.resultName).toBe("PROXY_ACTIVE");
    expect(writeChainRating).not.toHaveBeenCalled();
  });

  it("refuses with no wallet connected", async () => {
    mockWallet = undefined;
    const refusal = await rateRefusal();
    expect(refusal?.resultName).toBe("NO_WALLET");
    expect(writeChainRating).not.toHaveBeenCalled();
  });

  it("waits for the identity while it loads, and asks to sign in once it loaded as none", async () => {
    mockAuth = { ...mockAuth, connectedProfile: null, fetchingProfile: true };
    expect((await rateRefusal())?.resultName).toBe("IDENTITY_LOADING");
    mockAuth = { ...mockAuth, connectedProfile: null, fetchingProfile: false };
    expect((await rateRefusal())?.resultName).toBe("NOT_SIGNED_IN");
    expect(writeChainRating).not.toHaveBeenCalled();
  });
});
