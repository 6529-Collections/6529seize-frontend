import type { Hex } from "viem";

import { encodeCe } from "@/lib/chain/codec/ce";
import { ChainCodecError } from "@/lib/chain/codec/errors";
import { PENDING_CLAIM, PENDING_CLAIM_BODY } from "@/lib/chain/codec/ops";
import { checkBodyRules } from "@/lib/chain/codec/rules";
import "@/i18n/namespaces/transactions";

import type { DraftAsk } from "./checkedDraft";
import type { HeldItem } from "./reads";
import { plainAmount, type Say } from "./send";

/**
 * Claim's checks, as the 6529 validator app's Claim makes them (held.js):
 * what can be claimed, the soonest to go back first, a claim of up to 16
 * whose fee comes only from what it claims, and the claim's request.
 *
 * Under held transfers (rule version 11 and on) a claim is always signed
 * by the wallet for itself, principal zero, bound or not: the chain refuses
 * any other principal (0x020C), and the total arrives in the claiming
 * wallet (chain-exec handlers/pending.rs).
 */

const ZERO32: Hex = `0x${"00".repeat(32)}`;
const lower = (value: string): string => value.toLowerCase();

/**
 * The address a held transfer came from: its sender as an address, or as
 * an address word (twelve zero bytes, then the address); null otherwise.
 */
export function senderAddress(sender: string): Hex | null {
  const s = lower(sender);
  if (/^0x[0-9a-f]{40}$/.test(s)) {
    return s as Hex;
  }
  return /^0x0{24}[0-9a-f]{40}$/.test(s) ? `0x${s.slice(26)}` : null;
}

/** What can be claimed: a transfer holding more than 0. */
export const claimable = (items: readonly HeldItem[]): HeldItem[] =>
  items.filter((item) => item.amount > 0n);

function byText(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

/** The soonest to go back first; by id where two go back together. */
export function soonestFirst(items: readonly HeldItem[]): HeldItem[] {
  return [...items].sort(
    (a, b) => a.expiresAt - b.expiresAt || byText(a.pendingId, b.pendingId)
  );
}

/** The transfers a claim takes by default: the soonest, up to `max`. */
export const defaultPick = (items: readonly HeldItem[], max: number): Hex[] =>
  soonestFirst(claimable(items))
    .slice(0, max)
    .map((item) => item.pendingId);

/** A claim of `chosen` at a fee of at most `most`: what arrives, or why not. */
export type ClaimCheck =
  | {
      readonly ok: true;
      readonly total: bigint;
      readonly arrives: bigint | null;
    }
  | { readonly ok: false; readonly total: bigint | null; readonly why: Say };

export function claimCheck(
  chosen: readonly HeldItem[],
  most: bigint | null,
  max: number,
  date: (ms: number) => string
): ClaimCheck {
  if (chosen.length === 0) {
    return {
      ok: false,
      total: null,
      why: { tone: "bad", key: "transactions.claim.check.none" },
    };
  }
  if (chosen.length > max) {
    return {
      ok: false,
      total: null,
      why: {
        tone: "bad",
        key: "transactions.claim.check.tooMany",
        values: { max },
      },
    };
  }
  const total = chosen.reduce((sum, item) => sum + item.amount, 0n);
  // The fee comes only from what is claimed: at or under the most it can
  // be, nothing would arrive, and the chain refuses less (0x0305).
  if (most !== null && total <= most) {
    const soonest = soonestFirst(chosen)[0];
    return {
      ok: false,
      total,
      why:
        chosen.length === 1 && soonest !== undefined
          ? {
              tone: "bad",
              key: "transactions.claim.check.tooSmallOne",
              values: { date: date(soonest.expiresAt) },
            }
          : { tone: "bad", key: "transactions.claim.check.tooSmallMany" },
    };
  }
  return { ok: true, total, arrives: most === null ? null : total - most };
}

/** The claim's body: the chosen ids ascending, each once. */
export const claimBody = (ids: readonly string[]): { pendingIds: Hex[] } => ({
  pendingIds: [...new Set(ids.map(lower))].sort((a, b) =>
    a < b ? -1 : Number(a > b)
  ) as Hex[],
});

/**
 * What the wallet's signature request shows for a claim, to compare before
 * signing, as the 6529 validator app's Claim table says it (held.js
 * check): each pendingId's last 8 characters, in the order the body and
 * the wallet list them, with the transfer it is; and, once the draft is
 * back, the fee limit as the wallet writes it, base units with all 18
 * decimal places, with its plain reading.
 */
export interface ClaimWalletCheck {
  readonly ids: readonly {
    readonly end: string;
    readonly item: HeldItem | null;
  }[];
  /** The signed maxFee; null until the draft is back. */
  readonly maxFeeRaw: string | null;
  readonly maxFee: string | null;
}

const endsOf = (pendingIds: readonly string[], items: readonly HeldItem[]) => {
  const byId = new Map(items.map((item) => [lower(item.pendingId), item]));
  return pendingIds.map((id) => ({
    end: lower(id).slice(-8),
    item: byId.get(lower(id)) ?? null,
  }));
};

/** The card for a claim not drafted yet: the body's order, no fee limit. */
export function claimWalletCheck(
  ids: readonly string[],
  items: readonly HeldItem[]
): ClaimWalletCheck {
  return {
    ids: endsOf(claimBody(ids).pendingIds, items),
    maxFeeRaw: null,
    maxFee: null,
  };
}

/**
 * The card read from the typed data's message the wallet is given:
 * body.pendingIds in its own order and header.maxFee. Null for a message
 * that isn't a claim's.
 */
export function claimSignedCheck(
  message: Readonly<Record<string, unknown>>,
  items: readonly HeldItem[]
): ClaimWalletCheck | null {
  const header = message["header"];
  const body = message["body"];
  const ids =
    typeof body === "object" && body !== null
      ? (body as Readonly<Record<string, unknown>>)["pendingIds"]
      : undefined;
  const fee =
    typeof header === "object" && header !== null
      ? (header as Readonly<Record<string, unknown>>)["maxFee"]
      : undefined;
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    !ids.every(
      (id) => typeof id === "string" && /^0x[0-9a-fA-F]{64}$/.test(id)
    ) ||
    typeof fee !== "string" ||
    !/^\d{1,39}$/.test(fee)
  ) {
    return null;
  }
  const maxFee = BigInt(fee);
  return {
    ids: endsOf(ids as string[], items),
    maxFeeRaw: maxFee.toString(),
    maxFee: plainAmount(maxFee),
  };
}

/** PENDING_CLAIM of `ids` by `wallet` for itself, lane 0, no sponsor. */
export function claimAsk(wallet: string, ids: readonly string[]): DraftAsk {
  return {
    opType: "PENDING_CLAIM",
    opVersion: 1,
    principal: null,
    keyType: 1,
    signer: lower(wallet) as Hex,
    nonceLane: 0,
    body: claimBody(ids),
  };
}

/**
 * Why a claim request can't be signed, or null: a principal that isn't
 * zero (the chain refuses it, 0x020C), or a body the codec or step 6
 * refuses (none, a zero id, more than 16).
 */
export function claimAskProblem(ask: {
  readonly principal: Hex | null;
  readonly body: Readonly<Record<string, unknown>>;
}): Say | null {
  if (ask.principal !== null && lower(ask.principal) !== ZERO32) {
    return { tone: "bad", key: "transactions.refused.claim.principal" };
  }
  const ids = ask.body["pendingIds"];
  if (!Array.isArray(ids) || ids.length === 0) {
    return { tone: "bad", key: "transactions.claim.check.none" };
  }
  try {
    const body = { pendingIds: ids as Hex[] };
    encodeCe(PENDING_CLAIM_BODY, body);
    const problem = checkBodyRules(PENDING_CLAIM, body, {
      principal: ZERO32,
      headerNotBefore: 0n,
    });
    return problem === null
      ? null
      : { tone: "bad", key: "transactions.claim.check.none" };
  } catch (error) {
    if (error instanceof ChainCodecError) {
      return {
        tone: "bad",
        key: "transactions.claim.check.tooMany",
        values: { max: 16 },
      };
    }
    throw error;
  }
}
