import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { entryGateway } from "./entryGateway";
import { wavesGateway, type ChainDecision } from "./gateway";

/**
 * A decision's due result as the gateway's settlement route gives it
 * (`/v1/decisions/{id}/settlement`): whether it is due, the occurrence a
 * SETTLEMENT_REQUEST names, the entries its count reads, how far a count
 * under way has got, and the most entries one request can count.
 */
export interface ChainSettlement {
  readonly decisionId: Hex;
  readonly due: boolean;
  readonly occurrence: number;
  readonly resultTime: number;
  readonly activeEntries: number;
  /** The count under way: `next` entries counted while `stage` is "scoring". */
  readonly count: {
    readonly status: string;
    readonly stage: string;
    readonly next: number;
  } | null;
  /**
   * The most entries one request counts, sized for a wallet with no rules
   * (chain-api `settle_fit`); null while the node can't size a request.
   */
  readonly maxEntriesPerRequest: number | null;
}

/** A due result as a page shows it: its row and its decision's number. */
export interface DueSettlement {
  readonly row: ChainSettlement;
  /** The decision's number on the 6529 Network, when the gateway gives it. */
  readonly decisionNumber: number | null;
}

const HEAD = { at: "head" } as const;
const lower = (value: string): string => value.toLowerCase();
const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** The decision's settlement row at the head, or null when there is none. */
export const readSettlement = (
  decisionId: Hex,
  signal?: AbortSignal
): Promise<ChainSettlement | null> =>
  chainGatewayGet<ChainSettlement | null>(
    `/v1/decisions/${lower(decisionId)}/settlement`,
    { signal, query: HEAD, nullOn404: true }
  );

/**
 * Whether the row is a due result this page can settle: it names the
 * decision asked for, and its occurrence and entries are whole numbers.
 */
export const isDueSettlement = (
  row: ChainSettlement | null,
  decisionId: Hex
): row is ChainSettlement =>
  row !== null &&
  row.due === true &&
  lower(row.decisionId) === lower(decisionId) &&
  isCount(row.occurrence) &&
  isCount(row.activeEntries);

/** How a due result is settled, request by request. */
export interface SettlePlan {
  /** The most entries one request counts as the node sizes it. */
  readonly offered: number;
  /** That, or fewer for a wallet whose request can hold fewer. */
  readonly fit: number;
  /** Entries counted so far by a count under way. */
  readonly counted: number;
  /** The request about to be sent, from 1, and how many it takes in all. */
  readonly n: number;
  readonly m: number;
  /** The next request's `maxEntries`: what is left, from 1 to `fit`. */
  readonly maxEntries: number;
}

/**
 * The plan for a due row, or null while the node can't size a request.
 * One request counts at most `fit` entries; the request that counts the
 * last one closes the count, and a count of no entries closes at once
 * (chain-exec `decisions/count.rs`). So a count of `activeEntries` takes
 * ceil(activeEntries / fit) requests, at least one, and a count under way
 * has ceil(next / fit) behind it. `cap`: the most this wallet's request
 * can hold, when that is known to be less than the node's size.
 */
export function settlePlan(
  row: ChainSettlement,
  cap: number | null = null
): SettlePlan | null {
  const offered = row.maxEntriesPerRequest;
  if (!isCount(offered) || offered < 1) {
    return null;
  }
  const fit = cap === null ? offered : Math.max(1, Math.min(offered, cap));
  const total = row.activeEntries;
  const next = row.count?.stage === "scoring" ? row.count.next : 0;
  const counted = isCount(next) ? Math.min(next, total) : 0;
  const left = total - counted;
  const done = Math.ceil(counted / fit);
  const rest = Math.max(1, Math.ceil(left / fit));
  return {
    offered,
    fit,
    counted,
    n: done + 1,
    m: done + rest,
    maxEntries: Math.min(fit, Math.max(1, left)),
  };
}

/** Where a page looks for due results: one decision, or a wave's. */
export type SettleScope =
  | { readonly decisionId: Hex; readonly waveId: Hex | null }
  | { readonly decisionId: null; readonly waveId: Hex };

/** The decision's number, which the gateway gives beside its other fields. */
const numberOf = (decision: ChainDecision): number | null => {
  const value = (decision as unknown as { readonly number?: unknown }).number;
  return isCount(value) ? value : null;
};

/**
 * The due results in scope. The decision reads say whether anything is
 * due; a row is read only for a due one.
 */
export async function dueSettlements(
  scope: SettleScope,
  signal?: AbortSignal
): Promise<readonly DueSettlement[]> {
  let due: readonly ChainDecision[];
  if (scope.decisionId === null) {
    const decisions = await entryGateway.getWaveDecisions(scope.waveId, signal);
    due = decisions.filter(
      (decision) =>
        decision.due && lower(decision.waveId) === lower(scope.waveId)
    );
  } else {
    const decision = await wavesGateway.getDecision(scope.decisionId, signal);
    const inScope =
      decision !== null &&
      lower(decision.decisionId) === lower(scope.decisionId) &&
      (scope.waveId === null ||
        lower(decision.waveId) === lower(scope.waveId));
    due = inScope && decision.due ? [decision] : [];
  }
  const found = await Promise.all(
    due.map(async (decision) => {
      const row = await readSettlement(decision.decisionId, signal);
      return isDueSettlement(row, decision.decisionId)
        ? { row, decisionNumber: numberOf(decision) }
        : null;
    })
  );
  return found.filter((item): item is DueSettlement => item !== null);
}
