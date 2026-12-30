"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { TransactionReceipt } from "viem";
import { useWriteContract } from "wagmi";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";

import { errorNameOf, sendStreamTx, StreamTxError, type TxRequest, type TxState } from "./sendStreamTx";
import { useWalletTransaction } from "./useWalletTransaction";
import { useStreamWallet } from "./WalletGate";

export type { TxRequest, TxState } from "./sendStreamTx";

/** One Stream transaction with its state, refreshing every Stream read afterwards. */
export function useStreamTx() {
  const { address } = useStreamWallet();
  const { writeContractAsync } = useWriteContract();
  const queryClient = useQueryClient();
  const walletTransaction = useWalletTransaction();
  const [state, setState] = useState<TxState>({ phase: "idle" });

  const send = useCallback(
    async (request: TxRequest): Promise<TransactionReceipt | null> => {
      if (!address) return null;
      try {
        const receipt = await sendStreamTx({
          account: address,
          request,
          writeContractAsync: writeContractAsync as never,
          walletTransaction,
          onState: setState,
        });
        await queryClient.invalidateQueries({ queryKey: [QueryKey.STREAM_SEPOLIA] });
        return receipt;
      } catch (error) {
        // A transaction was sent, so the chain may have changed although the wait failed: show what it holds now.
        if (error instanceof StreamTxError && error.hash) {
          await queryClient.invalidateQueries({ queryKey: [QueryKey.STREAM_SEPOLIA] }).catch(() => undefined);
        }
        setState((previous) => ({
          phase: "error",
          hash: error instanceof StreamTxError ? error.hash : previous.hash,
          error: errorNameOf(error),
        }));
        return null;
      }
    },
    [address, queryClient, walletTransaction, writeContractAsync]
  );

  return { state, send };
}
