import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { entryGateway } from "./entryGateway";
import { wavesGateway } from "./gateway";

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
  /** Null while the node can't size a request yet. */
  readonly maxEntriesPerRequest: number | null;
  /** The gateway's own request, while due. */
  readonly draft: {
    readonly body: { readonly maxEntries?: number };
  } | null;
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
interface SettlePlan {
  /** Entries counted so far by a count under way. */
  readonly counted: number;
  /** The request about to be sent, from 1, and how many it takes in all. */
  readonly n: number;
  readonly m: number;
  /** The next request's `maxEntries`: what is left, from 1 to one request's most. */
  readonly maxEntries: number;
}

/**
 * The plan for a due row. One request counts at most `maxEntriesPerRequest`
 * entries; the request that counts the last one closes the count, and a
 * count of no entries closes at once (chain-exec `decisions/count.rs`). So
 * a count of `activeEntries` takes ceil(activeEntries / fit) requests, at
 * least one, and a count under way has ceil(next / fit) behind it.
 */
export function settlePlan(row: ChainSettlement): SettlePlan {
  const total = row.activeEntries;
  const next = row.count?.stage === "scoring" ? row.count.next : 0;
  const counted = isCount(next) ? Math.min(next, total) : 0;
  const gatewayFit = row.draft?.body.maxEntries;
  let fit = 1;
  if (isCount(row.maxEntriesPerRequest) && row.maxEntriesPerRequest >= 1) {
    fit = row.maxEntriesPerRequest;
  } else if (isCount(gatewayFit) && gatewayFit >= 1) {
    fit = gatewayFit;
  }
  const left = total - counted;
  const done = Math.ceil(counted / fit);
  const rest = Math.max(1, Math.ceil(left / fit));
  return {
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

/**
 * The due results in scope, each as its settlement row. The decision reads
 * say whether anything is due; a row is read only for a due one.
 */
export async function dueSettlements(
  scope: SettleScope,
  signal?: AbortSignal
): Promise<readonly ChainSettlement[]> {
  let due: readonly Hex[];
  if (scope.decisionId === null) {
    const decisions = await entryGateway.getWaveDecisions(scope.waveId, signal);
    due = decisions
      .filter(
        (decision) =>
          decision.due && lower(decision.waveId) === lower(scope.waveId)
      )
      .map((decision) => decision.decisionId);
  } else {
    const decision = await wavesGateway.getDecision(scope.decisionId, signal);
    const inScope =
      decision !== null &&
      lower(decision.decisionId) === lower(scope.decisionId) &&
      (scope.waveId === null ||
        lower(decision.waveId) === lower(scope.waveId));
    due = inScope && decision.due ? [scope.decisionId] : [];
  }
  const rows = await Promise.all(
    due.map(async (id) => {
      const row = await readSettlement(id, signal);
      return isDueSettlement(row, id) ? row : null;
    })
  );
  return rows.filter((row): row is ChainSettlement => row !== null);
}
