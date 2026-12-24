import { NETWORK_MUSEUM_AIRDROP_ACTION } from "@/constants/network-museum-airdrop";
import { act, renderHook, waitFor } from "@testing-library/react";
import { ConnectorNotConnectedError } from "@wagmi/core";
import { useLaunchClaimState } from "@/components/drop-forge/launch/useLaunchClaimState";
import { useLaunchClaimWrites } from "@/components/drop-forge/launch/useLaunchClaimWrites";
import { RESEARCH_AIRDROP_ADDRESS } from "@/constants/constants";

type WriteParams = Parameters<typeof useLaunchClaimWrites>[0];
interface HarnessOptions {
  researchAirdropCount?: number;
  data?: `0x${string}`;
  error?: WriteParams["claimWrite"]["error"];
  receiptSuccess?: boolean;
  receiptHash?: `0x${string}`;
  repricedHash?: `0x${string}` | undefined;
  receiptError?: Error;
  failManual?: boolean;
}

const WALLET_A = "0x0000000000000000000000000000000000000001";
const WALLET_B = "0x0000000000000000000000000000000000000002";
const writeContract = jest.fn();
const setToast = jest.fn();
const refetchOnChainClaim = jest.fn(async () => undefined);
const updateMintingClaimAction = jest.fn(async () => undefined);

function testClaimWrite(
  data: HarnessOptions["data"],
  error: HarnessOptions["error"]
): WriteParams["claimWrite"] {
  const variables = {
    abi: [],
    address: WALLET_A,
    functionName: "airdrop",
  } as const;
  const idle = {
    writeContract,
    writeContractAsync: writeContract,
    reset: jest.fn(),
    context: undefined,
    submittedAt: 0,
    variables: undefined,
    data: undefined,
    error: null,
    status: "idle",
    isIdle: true,
    isError: false,
    isPending: false,
    isSuccess: false,
    isPaused: false,
    failureCount: 0,
    failureReason: null,
  } as const;
  if (error) {
    return {
      ...idle,
      variables,
      error,
      status: "error",
      isIdle: false,
      isError: true,
    };
  }
  if (data) {
    return {
      ...idle,
      data,
      variables,
      status: "success",
      isIdle: false,
      isSuccess: true,
    };
  }
  return idle;
}

function useTestWrites({
  researchAirdropCount = 18,
  data,
  error,
  receiptSuccess = false,
  receiptHash,
  repricedHash,
  receiptError,
  failManual = false,
}: HarnessOptions = {}) {
  const state = useLaunchClaimState(42);
  const actions = useLaunchClaimWrites({
    claimId: 42,
    state,
    setToast,
    forgeMintingChain: { id: 11155111 },
    forgeMintingContract: WALLET_A,
    claimWrite: testClaimWrite(data, error),
    payArtistWrite: { error: null } as WriteParams["payArtistWrite"],
    waitClaimWrite: {
      isSuccess: receiptSuccess,
      data: receiptHash ? { transactionHash: receiptHash } : undefined,
      error: receiptError,
    } as WriteParams["waitClaimWrite"],
    repricedClaimTransaction: {
      current:
        data && repricedHash
          ? { original: data, replacement: repricedHash }
          : null,
    },
    waitPayArtistWrite: {
      isSuccess: false,
      error: null,
    } as WriteParams["waitPayArtistWrite"],
    refetchOnChainClaim,
    updateMintingClaimAction,
    manifoldClaim: null,
    phaseData: [],
    selectedPhaseConfig: null,
    isInitialized: true,
    researchAirdropCount,
    payArtistAmountWei: null,
    payArtistResolvedAddressTrimmed: "",
    payArtistAddressValid: false,
    executeAirdrop: async (_batch, write) => {
      if (failManual) throw new Error("Manual coordination failed");
      await write();
    },
    executeManual: async (write) => {
      if (failManual) throw new Error("Manual coordination failed");
      write();
    },
    executePayment: async (write) => write(),
    runConnectedAction: (action) => action(),
  });
  return { actions, state };
}

describe("airdrop transaction summaries", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  it.each(["Airdrop Artist", "Airdrop Team", "Airdrop Subscriptions"] as const)(
    "counts the copies and distinct wallets actually sent by %s",
    (actionLabel) => {
      const { result } = renderHook(() => useTestWrites());
      act(() => {
        result.current.actions.runAirdropWrite({
          actionLabel,
          ...(actionLabel === "Airdrop Subscriptions"
            ? { manualCategory: "phase0" }
            : {}),
          entries: [
            { wallet: WALLET_A, amount: 1 },
            { wallet: WALLET_B, amount: 3 },
            { wallet: WALLET_A, amount: 2 },
            { wallet: "invalid", amount: 50 },
            { wallet: WALLET_B, amount: 0 },
          ],
        });
      });
      expect(result.current.state.claimTxModal?.airdrop).toEqual({
        quantity: "6",
        walletCount: 2,
      });
      expect(writeContract).toHaveBeenCalledWith(
        expect.objectContaining({
          functionName: "airdrop",
          args: [WALLET_A, 42n, [WALLET_A, WALLET_B, WALLET_A], [1n, 3n, 2n]],
        })
      );
    }
  );

  it("does not apply an earlier Museum receipt timeout to another transaction", () => {
    const { result, rerender } = renderHook(useTestWrites, {
      initialProps: {},
    });
    act(() => {
      result.current.actions.runAirdropWrite({
        actionLabel: "Airdrop Network Museum",
        mintingClaimAction: NETWORK_MUSEUM_AIRDROP_ACTION,
        entries: [{ wallet: WALLET_A, amount: 1 }],
      });
    });
    act(() =>
      rerender({ data: "0x111", receiptError: new Error("RPC timeout") })
    );
    act(() =>
      rerender({ data: "0x222", receiptSuccess: true, receiptHash: "0x222" })
    );
    expect(updateMintingClaimAction).not.toHaveBeenCalled();
    expect(result.current.actions.museumReceipt).toBeUndefined();
  });

  it("recognizes a Museum receipt after a transient wait error and restores it after remounting", async () => {
    updateMintingClaimAction.mockRejectedValueOnce(
      new Error("Could not save completion")
    );
    const { result, rerender, unmount } = renderHook(useTestWrites, {
      initialProps: {},
    });
    act(() => {
      result.current.actions.runAirdropWrite({
        actionLabel: "Airdrop Network Museum",
        mintingClaimAction: NETWORK_MUSEUM_AIRDROP_ACTION,
        entries: [{ wallet: WALLET_A, amount: 1 }],
      });
    });
    const hash = `0x${"12".repeat(32)}` as const;
    act(() => {
      rerender({
        data: hash,
        receiptError: new Error("Receipt RPC unavailable"),
      });
    });
    expect(updateMintingClaimAction).not.toHaveBeenCalled();
    await act(async () => {
      rerender({ data: hash, receiptHash: hash, receiptSuccess: true });
    });
    expect(result.current.actions.museumReceipt).toMatchObject({
      hash,
      chainId: 11155111,
    });
    expect(updateMintingClaimAction).toHaveBeenCalledWith({
      action: NETWORK_MUSEUM_AIRDROP_ACTION,
      completed: true,
    });
    unmount();
    const restored = renderHook(() => useTestWrites({}));
    expect(restored.result.current.actions.museumReceipt).toEqual({
      hash,
      chainId: 11155111,
    });
  });

  it.each([
    { repricedHash: "0x456", expectedHash: "0x456" },
    { repricedHash: undefined, expectedHash: undefined },
  ] as const)(
    "uses a matching gas repricing and ignores an unrelated replacement ($expectedHash)",
    ({ repricedHash, expectedHash }) => {
      const { result, rerender } = renderHook(useTestWrites, {
        initialProps: {},
      });
      act(() => {
        result.current.actions.runAirdropWrite({
          actionLabel: "Airdrop Network Museum",
          mintingClaimAction: NETWORK_MUSEUM_AIRDROP_ACTION,
          entries: [{ wallet: WALLET_A, amount: 1 }],
        });
      });
      act(() => {
        rerender({
          data: "0x123",
          receiptHash: "0x456",
          repricedHash,
          receiptSuccess: true,
        });
      });
      expect(result.current.actions.museumReceipt?.hash).toBe(expectedHash);
      if (expectedHash) {
        expect(updateMintingClaimAction).toHaveBeenCalledWith({
          action: NETWORK_MUSEUM_AIRDROP_ACTION,
          completed: true,
        });
      } else {
        expect(updateMintingClaimAction).not.toHaveBeenCalled();
        expect(result.current.state.claimTxModal?.status).toBe("error");
      }
    }
  );

  it.each([
    { receiptHash: "0x123", repricedHash: undefined, expected: "0x123" },
    { receiptHash: "0x456", repricedHash: "0x456", expected: "0x456" },
    { receiptHash: "0x456", repricedHash: undefined, expected: undefined },
  ] as const)(
    "only completes Artist for the original or verified repricing ($expected)",
    ({ receiptHash, repricedHash, expected }) => {
      const { result, rerender } = renderHook(useTestWrites, {
        initialProps: {},
      });
      act(() => {
        result.current.actions.runAirdropWrite({
          actionLabel: "Airdrop Artist",
          mintingClaimAction: "ARTIST_AIRDROP",
          entries: [{ wallet: WALLET_A, amount: 1 }],
        });
      });
      rerender({
        data: "0x123",
        receiptHash,
        repricedHash,
        receiptSuccess: true,
      });
      if (expected) {
        expect(result.current.state.claimTxModal).toMatchObject({
          status: "success",
          txHash: expected,
        });
        expect(updateMintingClaimAction).toHaveBeenCalledWith({
          action: "ARTIST_AIRDROP",
          completed: true,
        });
      } else {
        expect(result.current.state.claimTxModal?.status).toBe("error");
        expect(updateMintingClaimAction).not.toHaveBeenCalled();
      }
    }
  );

  it("keeps Research's selected quantity fixed through submission and success", () => {
    const initialProps: HarnessOptions = {};
    const { result, rerender } = renderHook(useTestWrites, {
      initialProps,
    });
    act(() => result.current.actions.runResearchAirdropWrite(null));
    expect(writeContract).toHaveBeenCalledWith(
      expect.objectContaining({
        args: [WALLET_A, 42n, [RESEARCH_AIRDROP_ADDRESS], [18n]],
      })
    );
    for (const props of [
      { researchAirdropCount: 10 },
      { researchAirdropCount: 10, data: "0x123" as const },
      {
        researchAirdropCount: 0,
        data: "0x123" as const,
        receiptHash: "0x123" as const,
        receiptSuccess: true,
      },
    ]) {
      rerender(props);
      expect(result.current.state.claimTxModal?.airdrop).toEqual({
        quantity: "18",
        walletCount: 1,
      });
    }
    expect(result.current.state.claimTxModal?.status).toBe("success");
  });

  it.each(["wallet", "receipt", "coordination"] as const)(
    "retains the quantity after a %s failure",
    async (failure) => {
      const initialProps: HarnessOptions = {
        failManual: failure === "coordination",
      };
      const { result, rerender } = renderHook(useTestWrites, {
        initialProps,
      });
      act(() => result.current.actions.runResearchAirdropWrite(null));
      if (failure === "wallet") {
        const error = Object.assign(new ConnectorNotConnectedError(), {
          name: "ConnectorNotConnectedError" as const,
        });
        rerender({ error });
      }
      if (failure === "receipt") {
        rerender({ data: "0x123", receiptError: new Error("Reverted") });
      }
      await waitFor(() => {
        expect(result.current.state.claimTxModal?.status).toBe("error");
      });
      expect(result.current.state.claimTxModal?.airdrop).toEqual({
        quantity: "18",
        walletCount: 1,
      });
    }
  );
});
