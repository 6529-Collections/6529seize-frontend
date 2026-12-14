import type { Hex } from "viem";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { networkSettleLane } from "@/lib/desktop/wallet-network/rules";
import { chainOperation, type ChainOperationRequest } from "./ops";

/**
 * SETTLEMENT_REQUEST (0x0609, opVersion 1, primary type SettlementRequest):
 * counts up to `maxEntries` entries of a decision's due result
 * `occurrence` (from 0). Field names follow chain-tx `wave_ops.rs`.
 *
 * A wallet sends it for itself: principal zero, so no identity is named
 * and the wallet's own $fake6529 pays the fee. Never a session key: the
 * chain refuses one. Its nonce comes from the decision's own settle
 * series (`networkSettleLane`), the one 6529 Desktop's wallet checks a
 * forwarded count against, apart from the series money moves in. The
 * draft expires at `expiresAt` (ms).
 */

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;

const NOT_WALLET =
  "Only a wallet can ask the 6529 Network to count a result. Nothing was signed.";

export const settlementRequest = (
  actor: ChainActor,
  input: {
    readonly decisionId: Hex;
    readonly occurrence: number;
    readonly maxEntries: number;
    readonly expiresAt: number;
  }
): ChainOperationRequest => {
  if (actor.kind !== "wallet") {
    throw new ChainOperationError("rejected", NOT_WALLET);
  }
  const decisionId = input.decisionId.toLowerCase() as Hex;
  const operation = chainOperation(
    "SETTLEMENT_REQUEST",
    "SettlementRequest",
    ZERO_WORD,
    actor,
    {
      decisionId,
      occurrence: input.occurrence,
      maxEntries: input.maxEntries,
    }
  );
  return {
    ...operation,
    request: {
      ...operation.request,
      nonceLane: networkSettleLane(decisionId),
      expiresAt: input.expiresAt,
    },
  };
};
