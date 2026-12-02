import { keccak256, type Hex } from "viem";
import type { Config } from "wagmi";
import { SETTLEMENT_REQUEST } from "@/lib/chain/codec/ops";
import {
  chainGateway,
  ChainGatewayError,
  type ChainDraft,
} from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  draftOperation,
  submitAndAwait,
} from "@/lib/chain-identity/operation";
import { readWalletBalance } from "@/lib/chain-identity/state";
import { chainOperation, type ChainOperationRequest } from "./ops";
import {
  isDueSettlement,
  readSettlement,
  settlePlan,
  type ChainSettlement,
  type SettlePlan,
} from "./settlement";
import { walletSigning } from "./signing";

/**
 * SETTLEMENT_REQUEST (0x0609, P61 1.16): counts a due result of a decision,
 * or as much of it as one request can. Anyone sends it. The connected
 * wallet signs it with principal zero and pays the fee from its own
 * balance; a session key never signs it. Loaded only when a page settles.
 */

/**
 * The nonce lanes a settle signs on. A decision's requests take
 * SETTLE_LANES[keccak256(decisionId) mod 5]. Every client uses the same
 * set, so a decision gets the same lane everywhere. Lane 0 carries the
 * wallet's other principal-zero transactions (BALANCE_TRANSFER,
 * IDENTITY_CREATE), lanes 2 and 3 other changes, and on lanes 8 to 15 a
 * wallet with rules signs only with its safety signers (0x0212
 * SIGNER_THRESHOLD).
 */
const SETTLE_LANES = [1, 4, 5, 6, 7] as const;
/** A request is valid that long; one no block took by then can't be any more. */
const SETTLE_VALID_MS = 10 * 60_000;
/**
 * Room past a request's window, by the chain's time, before its lane
 * frees: clocks across the network differ.
 */
const CLOCK_ROOM_MS = 600_000;
/**
 * With no wallet connected, the estimate is drafted for the zero address,
 * a wallet with no rules. Under rule version 9 a wallet with rules also
 * pays for reading them, so a connected wallet's estimate is its own.
 * Nothing is signed for an estimate.
 */
const ESTIMATE_SIGNER: Hex = `0x${"00".repeat(20)}`;
const DECIMAL = /^\d+$/;
/** The node's refusal of a draft over the most work one may reserve. */
const OVER_WORK = /more than the \d+ a transaction may reserve/;

export const TOO_MUCH_WORK =
  "Even one entry is more work than this wallet's request can hold. Choose another wallet.";

/** The nonce lane a decision's settle signs on (SETTLE_LANES). */
export const settleLane = (decisionId: Hex): number =>
  SETTLE_LANES[
    Number(BigInt(keccak256(decisionId)) % BigInt(SETTLE_LANES.length))
  ] ?? SETTLE_LANES[0];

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

const isOverWork = (error: unknown): boolean =>
  error instanceof ChainGatewayError &&
  error.status === 400 &&
  OVER_WORK.test(error.message);

/**
 * What a wallet's request is known to hold, by decision: the smallest size
 * the node refused for its work, and the largest that drafted since. The
 * node sizes requests for a wallet with no rules (chain-api `settle_fit`),
 * so a wallet with rules can be refused the node's size.
 */
interface Sized {
  readonly hi: number;
  lo: number | null;
}
const sizes = new Map<string, Sized>();

/**
 * The size to try: the node's until it is refused; then half the smallest
 * refused until one drafts; then halfway between the largest that drafted
 * and the smallest refused, until they meet.
 */
function capOf(sized: Sized | undefined): number | null {
  if (sized === undefined) {
    return null;
  }
  if (sized.lo === null) {
    return Math.max(1, Math.floor(sized.hi / 2));
  }
  return sized.hi - sized.lo > 1
    ? Math.floor((sized.lo + sized.hi) / 2)
    : sized.lo;
}

/** The plan at the size to try next for this wallet's request. */
function planToTry(row: ChainSettlement, key: string): SettlePlan {
  const plan = settlePlan(row, capOf(sizes.get(key)));
  if (plan === null) {
    throw new ChainOperationError(
      "rejected",
      "This request can't be sized yet. It tries again in a minute."
    );
  }
  return plan;
}

/** A size the node drafted: the largest known to fit, once one was refused. */
function recordDrafted(key: string, n: number): void {
  const sized = sizes.get(key);
  if (sized !== undefined && (sized.lo === null || n > sized.lo)) {
    sized.lo = n;
  }
}

/** A size the node refused for its work; at one entry, nothing fits. */
function recordRefused(key: string, n: number): void {
  if (n <= 1) {
    throw new ChainOperationError("rejected", TOO_MUCH_WORK);
  }
  const lo = sizes.get(key)?.lo ?? null;
  sizes.set(key, { hi: n, lo: lo !== null && lo < n ? lo : null });
}

/**
 * The next request's draft for this wallet, halving it on the node's
 * refusal for work until one drafts, and the plan it was drafted for.
 */
async function draftSized(
  row: ChainSettlement,
  wallet: Hex,
  draft: (operation: ChainOperationRequest) => Promise<ChainDraft>
): Promise<{ readonly draft: ChainDraft; readonly plan: SettlePlan }> {
  const key = `${row.decisionId.toLowerCase()}:${wallet.toLowerCase()}`;
  for (;;) {
    const plan = planToTry(row, key);
    const n = plan.maxEntries;
    const drafted = await draft(
      settlementRequest(
        { decisionId: row.decisionId, occurrence: row.occurrence, maxEntries: n },
        wallet
      )
    ).catch((refusal: unknown) => {
      if (!isOverWork(refusal)) {
        throw refusal;
      }
      recordRefused(key, n);
      return null;
    });
    if (drafted !== null) {
      recordDrafted(key, n);
      return { draft: drafted, plan };
    }
  }
}

/** About what settling the decision's next request costs now, and its plan. */
export async function estimateSettleFee(
  row: ChainSettlement,
  wallet: Hex | null,
  signal?: AbortSignal
): Promise<{ readonly fee: bigint; readonly plan: SettlePlan }> {
  const { draft, plan } = await draftSized(
    row,
    wallet ?? ESTIMATE_SIGNER,
    (operation) => chainGateway.draft(operation.request, signal)
  );
  return { fee: feeOf(draft), plan };
}

/** The result is no longer due: someone settled it first. */
const alreadySettled = () =>
  new ChainOperationError("rejected", "Already settled", "RESULT_NOT_DUE");

/** The chain's names for a request that came after the count closed. */
const NOT_DUE_NAMES = new Set(["RESULT_NOT_DUE", "DECISION_NOT_OPEN"]);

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
 * A wallet's settle on a nonce lane, held from the press, before the node
 * drafts it and picks its nonce: while this page prepares it (no txId),
 * then while it may still be included (until `until`, the chain's time).
 * Two settles on one nonce lane would draft the same nonce, and both would
 * stall.
 */
interface LaneHold {
  txId: Hex | null;
  until: number;
}
const holds = new Map<string, LaneHold>();

const stillSending = () =>
  new ChainOperationError(
    "rejected",
    "This wallet is still sending a settle request. Try again when it finishes."
  );

/**
 * Whether a sent request is out of the way: a block holds it, or the node
 * has never seen it and its head is past the request's window. A request
 * the node still holds ("pending"), or a check that got no answer, keeps
 * the lane. Only the chain's time counts, never this browser's clock.
 */
async function cleared(hold: LaneHold, signal?: AbortSignal): Promise<boolean> {
  if (hold.txId === null) {
    return false;
  }
  const status = await chainGateway
    .getTx(hold.txId, signal)
    .catch(() => undefined);
  if (status !== null) {
    return status !== undefined && status.status !== "pending";
  }
  const node = await chainGateway.getStatus(signal).catch(() => undefined);
  const headTime = node?.head?.time;
  return typeof headTime === "number" && headTime > hold.until;
}

/** Takes the nonce lane for a settle, or refuses while one is in flight. */
async function takeLane(key: string, signal?: AbortSignal): Promise<LaneHold> {
  const current = holds.get(key);
  if (current !== undefined && !(await cleared(current, signal))) {
    throw stillSending();
  }
  // Another settle may have taken the lane while the check read the chain.
  if (holds.get(key) !== current) {
    throw stillSending();
  }
  const hold: LaneHold = { txId: null, until: Number.POSITIVE_INFINITY };
  holds.set(key, hold);
  return hold;
}

const release = (key: string, hold: LaneHold): void => {
  if (holds.get(key) === hold) {
    holds.delete(key);
  }
};

/**
 * When the signed request can no longer be included, in the chain's time;
 * without a window, only a block's word frees its lane.
 */
function expiresAtOf(draft: ChainDraft): number {
  const header = draft.typedData.message["header"] as
    | Readonly<Record<string, unknown>>
    | undefined;
  const expiresAt = Number(header?.["expiresAt"]);
  return Number.isFinite(expiresAt) ? expiresAt : Number.POSITIVE_INFINITY;
}

/**
 * Whether the request is certainly not in flight after this error: a
 * block refused it, or the gateway refused to take it. A lost answer, a
 * busy gateway or a page that stopped waiting may leave it in flight.
 */
const outOfFlight = (error: unknown): boolean =>
  (error instanceof ChainOperationError && error.reason === "failed") ||
  (error instanceof ChainGatewayError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 408 &&
    error.status !== 429);

/**
 * A block's refusal because the count had closed, with the fee the request
 * paid when the chain says it (`feePaid`); other errors as they are.
 */
async function withFeePaid(
  failure: unknown,
  txId: Hex,
  signal?: AbortSignal
): Promise<unknown> {
  if (
    !(failure instanceof ChainOperationError) ||
    failure.reason !== "failed" ||
    failure.resultName === null ||
    !NOT_DUE_NAMES.has(failure.resultName)
  ) {
    return failure;
  }
  const status = await chainGateway.getTx(txId, signal).catch(() => null);
  const feePaid = status?.result?.feePaid;
  return new ChainOperationError(
    "failed",
    "Already settled",
    failure.resultName,
    feePaid !== undefined && DECIMAL.test(feePaid) ? { feePaid } : {}
  );
}

/** Where a settle is: the wallet's prompt is open, or it was sent. */
export type SettleStage = "wallet" | "sending";

/**
 * The checked request for the decision's due result at `occurrence`, and
 * the wallet's signature: the row read again, the request drafted at a
 * size the wallet's request holds and checked, the fee checked against the
 * wallet's balance, then one signature.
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
  const { draft } = await draftSized(row, wallet, (operation) =>
    draftOperation(operation.request, operation.primaryType, signal)
  );
  await assertFeeCovered(wallet, draft, signal);
  onStage?.("wallet");
  const sig = await walletSigning(config, wallet).signer.sign(draft);
  return { draft, sig };
}

/**
 * Settles the decision's due result at `occurrence`, or the next part of
 * it, and waits until the request is final. Throws "Already settled" when
 * the result is no longer due (with `feePaid` when a block took the
 * request and charged it), and refuses a second settle from the wallet on
 * a nonce lane whose request may still be in flight.
 */
export async function settleResult(
  config: Config,
  wallet: Hex,
  input: { readonly decisionId: Hex; readonly occurrence: number },
  onStage?: (stage: SettleStage) => void,
  signal?: AbortSignal
): Promise<void> {
  const key = `${wallet.toLowerCase()}:${settleLane(input.decisionId)}`;
  const hold = await takeLane(key, signal);
  let signed: { readonly draft: ChainDraft; readonly sig: Hex };
  try {
    signed = await signedSettle(config, wallet, input, onStage, signal);
  } catch (error) {
    release(key, hold);
    throw error;
  }
  hold.txId = signed.draft.txId;
  hold.until = expiresAtOf(signed.draft) + CLOCK_ROOM_MS;
  onStage?.("sending");
  try {
    await submitAndAwait(
      signed.draft,
      [{ role: 0, keyType: 1, sig: signed.sig }],
      signal,
      "final"
    );
  } catch (error) {
    // Otherwise the lane stays held until a block has the request or the
    // chain is past its window, as the next settle on it checks.
    if (outOfFlight(error)) {
      release(key, hold);
    }
    throw await withFeePaid(error, signed.draft.txId, signal);
  }
  release(key, hold);
}
