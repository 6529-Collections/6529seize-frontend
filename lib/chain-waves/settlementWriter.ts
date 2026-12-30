import type { Hex } from "viem";
import type { Config } from "wagmi";
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import {
  ChainGatewayError,
  chainGateway,
  type ChainDraft,
} from "@/lib/chain-identity/gateway";
import {
  ChainNonceGoneError,
  ChainOperationError,
} from "@/lib/chain-identity/operation";
import { readWalletBalance } from "@/lib/chain-identity/state";
import {
  countHeldUntil,
  holdCount,
  releaseCount,
  SETTLE_WINDOW_MS,
} from "./countHolds";
import { sendWalletWrite, type ChainEntryStage } from "./entryWriters";
import { chainIdOf, LegacyObjectKind } from "./ids";
import {
  entriesToCount,
  readSettlement,
  type ChainSettlement,
} from "./settlement";
import { settlementRequest } from "./settlementOps";
import {
  assertGatewayReady,
  walletSigning,
  type ChainSigning,
} from "./signing";

/**
 * Counting a decision's due result on the 6529 Network: SETTLEMENT_REQUEST,
 * signed by the connected wallet for itself (settlementOps.ts). Any wallet
 * can send it; it names no identity, and its own $fake6529 pays the fee.
 * Like the other waves writers, it is held before any read while the 6529
 * Network connection catches up (assertGatewayReady in signing.ts).
 * It reads where the result stands at the head and refuses what the chain
 * would refuse before anything is signed, since a refusal in a block still
 * takes its fee. It reads again before the wallet is asked: a count
 * someone else closed meanwhile would be refused in a block. It returns
 * once a block holds it; its block is then followed until final
 * (inBlockWatch.ts). From the wallet's signature until a block takes it,
 * or its time passes, this browser sends no second count of that result
 * (countHolds.ts). 6529 Desktop's wallet takes a forwarded one (its table
 * lists SettlementRequest), so it runs there too.
 */

/**
 * This site's own refusals of a count, by name: each before anything is
 * signed, or, for COUNT_HELD_UNSENT, after the signature and before
 * anything is sent. The pages word each from its message
 * (settleRefusalWords.ts); the sentence here is the same en-US text, for a
 * reader with no locale. None of these names is one the 6529 Network
 * gives a refusal.
 */
export const COUNT_REFUSALS = {
  NOT_ON_CHAIN: "This decision isn't on the 6529 Network.",
  NO_RESULT_TIMES:
    "This decision has no result times, so it has no result to count.",
  NOT_DUE:
    "This decision has no result waiting to be counted. It may have just been counted. Nothing was signed.",
  COUNTED_MEANWHILE:
    "Someone counted this result since you opened it. Nothing was signed.",
  FEE_SHORT:
    "This wallet doesn't have enough $fake6529 to pay the fee. Nothing was signed. With this wallet selected, open Transactions and choose Find the $fake6529 faucet. Count again once funded.",
  LATE_DRAFT:
    "The 6529 Network gateway drafted this count to stay open longer than this site allows. Nothing was signed. Try again.",
  COUNT_HELD:
    "A count of this result sent from this browser isn't in a block yet, so nothing was signed. Check again in a few minutes.",
  COUNT_HELD_UNSENT:
    "A count of this result sent from this browser isn't in a block yet, so this one wasn't sent. Check again in a few minutes.",
} as const;

export type CountRefusal = keyof typeof COUNT_REFUSALS;

/**
 * A count signed and sent that no block took in time, in en-US. The pages
 * word it from its message (useChainResultCount.ts).
 */
export const COUNT_PENDING =
  "Your count was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you count again.";

const refuse = (name: CountRefusal): never => {
  throw new ChainOperationError("rejected", COUNT_REFUSALS[name], name);
};

interface ChainCountInput {
  /** The decision's chain id, or its 6529.io id when it was imported. */
  readonly decisionId: string;
  /** 6529.io's id for the wave, which the pages hold the write under. */
  readonly scope: string;
  readonly onStage?: ((stage: ChainEntryStage) => void) | undefined;
  /** Once the wallet has signed: the write's id and its expiry (ms). */
  readonly onSigned?:
    | ((txId: Hex, expiresAt: number | null) => void)
    | undefined;
  /**
   * The draft's fee at today's prices (base units), once the draft is
   * checked and right before the wallet is asked.
   */
  readonly onFee?: ((fee: bigint) => void) | undefined;
  /** The result the dialog showed, from 0. */
  readonly shown?: { readonly occurrence: number } | undefined;
}

/** A count a block holds: the result it counted and the entries it asked for. */
interface ChainCountReceipt {
  readonly decisionId: Hex;
  readonly txId: Hex;
  readonly occurrence: number;
  readonly maxEntries: number;
}

/**
 * The result, unless it can't be counted now: the decision is on the 6529
 * Network, counts results, and has one waiting (the chain's checks 1 to
 * 4), and it is still the result the dialog showed.
 */
function countable(
  settlement: ChainSettlement | null,
  shown: ChainCountInput["shown"]
): ChainSettlement {
  if (settlement === null) {
    return refuse("NOT_ON_CHAIN");
  }
  if (!settlement.counted) {
    refuse("NO_RESULT_TIMES");
  }
  if (!settlement.due) {
    refuse("NOT_DUE");
  }
  if (shown !== undefined && shown.occurrence !== settlement.occurrence) {
    refuse("COUNTED_MEANWHILE");
  }
  return settlement;
}

/**
 * The wallet's own $fake6529, or null when the gateway can't answer: then
 * the chain decides, and it refuses an uncovered fee before any block, so
 * no fee is taken.
 */
async function walletBalanceOrNull(
  wallet: Hex,
  signal: AbortSignal | undefined
): Promise<bigint | null> {
  try {
    const { currencyAsset } = await chainGateway.getOps(signal);
    return await readWalletBalance(wallet, currencyAsset, signal);
  } catch (error) {
    if (signal?.aborted !== true && error instanceof ChainGatewayError) {
      return null;
    }
    throw error;
  }
}

/** The draft's fee at today's prices, or null when it gives none. */
const worstFee = (draft: ChainDraft): bigint | null =>
  /^\d+$/.test(draft.fee.worst) ? BigInt(draft.fee.worst) : null;

/**
 * Whether a count this call signed surely won't land: a block refused it,
 * the gateway refused its submit, or another write from this browser took
 * its nonce before it went out. Anything else after the signature, a wait
 * its caller stopped included, may still land: its hold stays until its
 * expiry or until the head moves on.
 */
function surelyEnded(error: unknown, signal: AbortSignal | undefined): boolean {
  if (error instanceof ChainNonceGoneError) {
    return true;
  }
  if (error instanceof ChainOperationError) {
    return error.reason === "failed";
  }
  // A submit with no answer is followed until it shows up (submitAndAwait
  // in operation.ts), so a gateway error here is a refusal, unless the
  // caller stopped the write.
  return (
    error instanceof ChainGatewayError &&
    error.status > 0 &&
    error.status < 502 &&
    signal?.aborted !== true
  );
}

/**
 * The wallet's signing, checking the draft before the wallet is asked: it
 * expires by `latestMs`, the result is still the one counted and still
 * waiting, no count of it from this browser is held, and the wallet holds
 * the fee at today's prices (the draft's `worst`; a block's base fee can
 * raise it, which the chain then refuses before any block, with no fee
 * taken). It then tells `onFee` that fee. Once the wallet has signed, it
 * reads the holds again before it holds the result, and sends nothing when
 * another count went first.
 */
function checkedSigning(
  signing: ChainSigning,
  {
    wallet,
    settlement,
    latestMs,
    signal,
    onFee,
    held,
  }: {
    readonly wallet: Hex;
    readonly settlement: ChainSettlement;
    readonly latestMs: number;
    readonly signal: AbortSignal | undefined;
    readonly onFee: ChainCountInput["onFee"];
    /** Set once this count holds the result: until when. */
    readonly held: { until: number | null };
  }
): ChainSigning {
  return {
    actor: signing.actor,
    signer: {
      keyType: signing.signer.keyType,
      sign: async (draft) => {
        const expiresAt = draftExpiresAt(draft);
        if (expiresAt === null || expiresAt > latestMs) {
          refuse("LATE_DRAFT");
        }
        const [now, balance] = await Promise.all([
          readSettlement(settlement.decisionId, signal),
          walletBalanceOrNull(wallet, signal),
        ]);
        const current =
          now !== null && now.due && now.occurrence === settlement.occurrence
            ? now
            : refuse("COUNTED_MEANWHILE");
        // Another page or tab of this browser may have signed a count of
        // this result since this one was checked: the wallet isn't asked.
        if (countHeldUntil(current, Date.now()) !== null) {
          refuse("COUNT_HELD");
        }
        const fee = worstFee(draft);
        if (balance !== null && fee !== null && balance < fee) {
          refuse("FEE_SHORT");
        }
        if (fee !== null) {
          onFee?.(fee);
        }
        const signature = await signing.signer.sign(draft);
        // One signed elsewhere while this wallet's prompt was open went
        // first: this one isn't sent.
        if (countHeldUntil(current, Date.now()) !== null) {
          refuse("COUNT_HELD_UNSENT");
        }
        // Held from the signature until a block takes it or its time
        // passes: no page, tab or reload of this browser counts the result
        // again meanwhile (countHolds.ts).
        const until = expiresAt ?? latestMs;
        holdCount(current, until);
        held.until = until;
        return signature;
      },
    },
  };
}

/**
 * Asks the 6529 Network to count the decision's due result, signed by the
 * connected wallet: up to as many entries as are left, and as one request
 * can score. A large result can take more than one; each counts on from
 * where the last stopped.
 */
export async function countChainResult(
  config: Config,
  wallet: Hex,
  input: ChainCountInput,
  signal?: AbortSignal
): Promise<ChainCountReceipt> {
  input.onStage?.("preparing");
  const decisionId = chainIdOf(input.decisionId, LegacyObjectKind.DECISION);
  if (decisionId === null) {
    return refuse("NOT_ON_CHAIN");
  }
  // Before any read, and before the wallet is asked.
  await assertGatewayReady(signal);
  const settlement = countable(
    await readSettlement(decisionId, signal),
    input.shown
  );
  // A count this browser signed that no block has taken yet holds this
  // one, whichever page or tab sent it.
  if (countHeldUntil(settlement, Date.now()) !== null) {
    refuse("COUNT_HELD");
  }
  const maxEntries = entriesToCount(settlement);
  const latestMs = Date.now() + SETTLE_WINDOW_MS;
  // This count's own hold, once the wallet has signed: it lets go of that
  // one only, never a hold another page or tab set.
  const held: { until: number | null } = { until: null };
  const sent = await sendWalletWrite(
    (actor) =>
      settlementRequest(actor, {
        decisionId: settlement.decisionId,
        occurrence: settlement.occurrence,
        maxEntries,
        expiresAt: latestMs,
      }),
    checkedSigning(walletSigning(config, wallet), {
      wallet,
      settlement,
      latestMs,
      signal,
      onFee: input.onFee,
      held,
    }),
    {
      pending: () => new ChainOperationError("timeout", COUNT_PENDING),
      onStage: input.onStage,
      onSigned: input.onSigned,
      signal,
      about: { scope: input.scope },
    }
  ).catch((error: unknown) => {
    // It stays held unless it surely won't land: a block refused it, or it
    // never went out. A count that ended before its signature held
    // nothing, and lets nothing go.
    if (held.until !== null && surelyEnded(error, signal)) {
      releaseCount(settlement, held.until);
    }
    throw error;
  });
  // A block took it.
  if (held.until !== null) {
    releaseCount(settlement, held.until);
  }
  return {
    decisionId: settlement.decisionId,
    txId: sent.txId,
    occurrence: settlement.occurrence,
    maxEntries,
  };
}
