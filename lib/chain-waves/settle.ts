import { keccak256, type Hex } from "viem";
import type { Config } from "wagmi";
import { SETTLEMENT_REQUEST } from "@/lib/chain/codec/ops";
import { chainGateway, type ChainDraft } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  draftOperation,
  submitAndAwait,
} from "@/lib/chain-identity/operation";
import { readWalletBalance } from "@/lib/chain-identity/state";
import { chainOperation, type ChainOperationRequest } from "./ops";
import { isDueSettlement, readSettlement, settlePlan } from "./settlement";
import { walletSigning } from "./signing";

/**
 * SETTLEMENT_REQUEST (0x0609, P61 1.16): counts a due result of a decision,
 * or as much of it as one request can. Anyone sends it. The connected
 * wallet signs it with principal zero and pays the fee from its own
 * balance; a session key never signs it. Loaded only when a page settles.
 */

const NONCE_LANES = 16n;
/**
 * A settle stuck that long can't be included any more, so its nonce lane
 * frees.
 */
const SETTLE_VALID_MS = 10 * 60_000;
/** Room for a node clock a little ahead of this one. */
const CLOCK_ROOM_MS = 60_000;
/**
 * The fee doesn't depend on who signs: with no wallet connected, the
 * estimate is drafted for the zero address. Nothing is signed for it.
 */
const ESTIMATE_SIGNER: Hex = `0x${"00".repeat(20)}`;
const DECIMAL = /^\d+$/;

/**
 * The nonce lane a decision's settle signs on: keccak256(decisionId) mod
 * 16, so one wallet's settles of different decisions mostly sign on
 * different nonce lanes.
 */
export const settleLane = (decisionId: Hex): number =>
  Number(BigInt(keccak256(decisionId)) % NONCE_LANES);

/** SETTLEMENT_REQUEST as a draft request, signed by `wallet` on its nonce lane. */
export function settlementRequest(
  input: {
    readonly decisionId: Hex;
    readonly occurrence: number;
    readonly maxEntries: number;
  },
  wallet: Hex
): ChainOperationRequest {
  const operation = chainOperation(
    SETTLEMENT_REQUEST.name,
    SETTLEMENT_REQUEST.primaryType,
    `0x${"00".repeat(32)}`,
    { kind: "wallet", address: wallet },
    {
      decisionId: input.decisionId.toLowerCase(),
      occurrence: input.occurrence,
      maxEntries: input.maxEntries,
    }
  );
  return {
    ...operation,
    request: {
      ...operation.request,
      principal: null,
      nonceLane: settleLane(input.decisionId),
      validForMs: SETTLE_VALID_MS,
    },
  };
}

/** The fee the payer must hold: the draft's worst case at today's fees. */
const feeOf = (draft: ChainDraft): bigint =>
  BigInt(DECIMAL.test(draft.fee.worst) ? draft.fee.worst : draft.fee.maxFee);

/** About what settling the decision's next request costs now. */
export async function estimateSettleFee(
  input: {
    readonly decisionId: Hex;
    readonly occurrence: number;
    readonly maxEntries: number;
  },
  wallet: Hex | null,
  signal?: AbortSignal
): Promise<bigint> {
  const { request } = settlementRequest(input, wallet ?? ESTIMATE_SIGNER);
  return feeOf(await chainGateway.draft(request, signal));
}

/** The result is no longer due: someone settled it first. */
const alreadySettled = () =>
  new ChainOperationError("rejected", "Already settled", "RESULT_NOT_DUE");

/**
 * Throws, before anything is signed, when the wallet holds less than the
 * fee: the chain would refuse the request (FEE_UNCOVERED). `needed` is the
 * fee, in base units.
 */
async function assertFeeCovered(
  wallet: Hex,
  draft: ChainDraft,
  signal?: AbortSignal
): Promise<void> {
  const needed = feeOf(draft);
  const { currencyAsset } = await chainGateway.getOps(signal);
  const balance = await readWalletBalance(wallet, currencyAsset, signal);
  if (balance < needed) {
    throw new ChainOperationError(
      "rejected",
      "This wallet doesn't hold enough $fake6529 for the fee.",
      null,
      { needed: needed.toString() }
    );
  }
}

/**
 * The (payer, nonce lane) pairs with a settle in flight on this page. Two
 * settles on one nonce lane would draft the same nonce, and both would
 * stall.
 */
const inFlight = new Set<string>();

/** How long a sent request may still be included, from its signed window. */
function msUntilExpiry(draft: ChainDraft): number {
  const header = draft.typedData.message["header"] as
    | Readonly<Record<string, unknown>>
    | undefined;
  const expiresAt = Number(header?.["expiresAt"]);
  const left = Number.isFinite(expiresAt)
    ? expiresAt - Date.now()
    : SETTLE_VALID_MS;
  return Math.min(Math.max(left, 0), SETTLE_VALID_MS) + CLOCK_ROOM_MS;
}

/** Where a settle is: the wallet's prompt is open, or it was sent. */
export type SettleStage = "wallet" | "sending";

/**
 * The checked request for the decision's due result at `occurrence`, and
 * the wallet's signature: the row read again, the request drafted and
 * checked, the fee checked against the wallet's balance, then one
 * signature.
 */
async function signedSettle(
  config: Config,
  wallet: Hex,
  input: { readonly decisionId: Hex; readonly occurrence: number },
  onStage: ((stage: SettleStage) => void) | undefined,
  signal: AbortSignal | undefined
): Promise<{ readonly draft: ChainDraft; readonly sig: Hex }> {
  const row = await readSettlement(input.decisionId, signal);
  if (
    !isDueSettlement(row, input.decisionId) ||
    row.occurrence !== input.occurrence
  ) {
    throw alreadySettled();
  }
  const { maxEntries } = settlePlan(row);
  const operation = settlementRequest(
    { decisionId: input.decisionId, occurrence: row.occurrence, maxEntries },
    wallet
  );
  const draft = await draftOperation(
    operation.request,
    operation.primaryType,
    signal
  );
  await assertFeeCovered(wallet, draft, signal);
  onStage?.("wallet");
  const sig = await walletSigning(config, wallet).signer.sign(draft);
  return { draft, sig };
}

/**
 * Settles the decision's due result at `occurrence`, or the next part of
 * it, and waits until the request is final. Throws "Already settled"
 * (RESULT_NOT_DUE) when the result is no longer due, and refuses a second
 * settle from the wallet on a nonce lane still in flight.
 */
export async function settleResult(
  config: Config,
  wallet: Hex,
  input: { readonly decisionId: Hex; readonly occurrence: number },
  onStage?: (stage: SettleStage) => void,
  signal?: AbortSignal
): Promise<void> {
  const key = `${wallet.toLowerCase()}:${settleLane(input.decisionId)}`;
  if (inFlight.has(key)) {
    throw new ChainOperationError(
      "rejected",
      "This wallet is still sending a settle request. Try again when it finishes."
    );
  }
  inFlight.add(key);
  let signed: { readonly draft: ChainDraft; readonly sig: Hex };
  try {
    signed = await signedSettle(config, wallet, input, onStage, signal);
  } catch (error) {
    inFlight.delete(key);
    throw error;
  }
  onStage?.("sending");
  try {
    await submitAndAwait(
      signed.draft,
      [{ role: 0, keyType: 1, sig: signed.sig }],
      signal,
      "final"
    );
  } catch (error) {
    // Sent, but its block isn't known: the nonce lane stays taken until the
    // request can't be included any more.
    if (error instanceof ChainOperationError && error.reason === "timeout") {
      setTimeout(() => inFlight.delete(key), msUntilExpiry(signed.draft));
    } else {
      inFlight.delete(key);
    }
    throw error;
  }
  inFlight.delete(key);
}
