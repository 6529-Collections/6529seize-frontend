"use client";

import { useCallback } from "react";
import type { Hex } from "viem";
import { useAccount } from "wagmi";

import type { SentTransaction } from "./txWait";

/**
 * Asks the connected wallet for a transaction it sent, for its nonce and the
 * fee it offers. A transaction whose fee is too low may never reach the site's
 * own node, and the wallet is then the only place that still knows it. It is a
 * read (`eth_getTransactionByHash`); a wallet that does not answer gives null.
 */
export function useWalletTransaction(): (hash: Hex) => Promise<SentTransaction | null> {
  const { connector } = useAccount();
  return useCallback(
    async (hash: Hex) => {
      const provider = (await connector?.getProvider()) as
        | { request?: (args: { method: string; params: readonly unknown[] }) => Promise<unknown> }
        | undefined;
      const found = (await provider?.request?.({ method: "eth_getTransactionByHash", params: [hash] })) as
        | { nonce?: unknown; maxFeePerGas?: unknown; gasPrice?: unknown }
        | null
        | undefined;
      if (!found || typeof found.nonce !== "string") return null;
      const fee = typeof found.maxFeePerGas === "string" ? found.maxFeePerGas : found.gasPrice;
      return { nonce: Number(BigInt(found.nonce)), feeCap: typeof fee === "string" ? BigInt(fee) : null };
    },
    [connector]
  );
}
