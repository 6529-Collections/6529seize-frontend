import { InvalidVotePage, VotePageChanged } from "@/services/api/vote-page";
import { takeNetworkActivityRecheck } from "@/services/api/activity-display";
import type {
  Query,
  QueryCacheNotifyEvent,
  QueryClient,
} from "@tanstack/react-query";
import { publicEnv } from "@/config/env";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { trimRepCategorySources } from "@/services/api/network-display";
import { QueryKey } from "./query-keys";
import { isNetworkDisplay } from "./canonicalDisplayQueries";

const SAMPLE_MS = 2_000;

type Stamp = {
  readonly network?: string;
  readonly height?: number;
  readonly root?: string;
};
type Status =
  | {
      readonly ready?: boolean;
      readonly head?: Stamp | null;
      readonly finalized?: Stamp | null;
    }
  | undefined;
type Read = (signal: AbortSignal) => Promise<Status>;

function headKey(status: Status) {
  const head = status?.head;
  const expected = publicEnv.NEXT_PUBLIC_CHAIN_NETWORK_ID?.trim().toLowerCase();
  if (
    status?.ready !== true ||
    !head ||
    !Number.isSafeInteger(head.height) ||
    (head.height ?? -1) < 0 ||
    typeof head.network !== "string" ||
    !/^0x[0-9a-f]{64}$/i.test(head.network) ||
    (expected && head.network.toLowerCase() !== expected) ||
    typeof head.root !== "string" ||
    !/^0x[0-9a-f]{64}$/i.test(head.root)
  )
    return null;
  return [
    head.network,
    head.height,
    head.root,
    status.finalized?.height,
    status.finalized?.root,
  ].join(":");
}

function updateCategorySources(query: QueryCacheNotifyEvent["query"]) {
  const key: unknown = query.queryKey;
  if (!Array.isArray(key)) return;
  const kind: unknown = key[0];
  const scope: unknown = key[1];
  if (
    kind !== QueryKey.REP_CATEGORIES ||
    scope === null ||
    typeof scope !== "object" ||
    !("handleOrWallet" in scope) ||
    typeof scope.handleOrWallet !== "string" ||
    !("direction" in scope) ||
    (scope.direction !== "incoming" && scope.direction !== "outgoing") ||
    !query.isActive()
  )
    return;

  const data: unknown = query.state.data;
  if (data === null || typeof data !== "object" || !("pages" in data)) return;
  const pages: unknown = data.pages;
  if (!Array.isArray(pages) || !pages.length) return;
  if (
    pages.every(
      (page: unknown, index) =>
        page !== null &&
        typeof page === "object" &&
        "page" in page &&
        page.page === index + 1 &&
        "next" in page &&
        page.next === index + 1 < pages.length
    )
  )
    trimRepCategorySources(scope.handleOrWallet, scope.direction, pages.length);
}

// A denied preview stays hidden. Only a changed stamp, viewer or explicit
// refresh should retry it. Transient failures still use the normal recovery.
function retryDisplay(query: Query) {
  const { error, status } = query.state;
  if (status !== "error") return false;
  if (error instanceof VotePageChanged || error instanceof InvalidVotePage)
    return false;
  if (
    query.meta?.["sitePreview"] !== true ||
    typeof error !== "object" ||
    error === null ||
    !("status" in error)
  )
    return true;
  return error.status !== 401 && error.status !== 403 && error.status !== 404;
}

async function readHead(signal: AbortSignal) {
  const { chainGateway } = await import("@/lib/chain-identity/gateway");
  return chainGateway.getStatus(signal);
}

/** Watch only visible, active reads. A replacement block can have the same height.
 * Reread complete server snapshots so a reorg removes effects, including a
 * rating by someone else. No receipt or browser clock authorizes an action. */
export function followCanonicalDisplay(
  client: QueryClient,
  read: Read = readHead
) {
  if (!getChainGatewayUrl()) return;
  const cache = client.getQueryCache();
  const controller = new AbortController();
  const { signal } = controller;
  let previous: string | null = null;
  let pending = false;
  const dirty = new WeakSet<Query>();
  // A mounted sibling can observe a rollback while a fresh cached tab is
  // closed. Remember the last stamp observed for each active query.
  const observed = new WeakMap<QueryCacheNotifyEvent["query"], string>();
  const unsubscribe = cache.subscribe((event) => {
    if (event.type !== "updated") return;
    if (event.action.type === "success" && !event.action.manual)
      updateCategorySources(event.query);
    if (previous !== null && event.action.type === "fetch")
      observed.set(event.query, previous);
  });
  const paused = () => signal.aborted || document.hidden;
  const tick = async () => {
    if (paused() || pending) return;
    const active = cache.findAll({
      type: "active",
      predicate: isNetworkDisplay,
    });
    if (!active.length) {
      previous = null;
      return;
    }
    pending = true;
    try {
      const stamp = headKey(await read(signal));
      if (!stamp || paused()) return;
      const changed = stamp !== previous;
      previous = stamp;
      const targets = cache.findAll({
        type: "active",
        predicate: isNetworkDisplay,
      });
      const refresh = new Set<Query>();
      for (const q of targets) {
        const last = observed.get(q);
        observed.set(q, stamp);
        const recheck =
          q.state.fetchStatus === "idle" &&
          q.state.status === "success" &&
          takeNetworkActivityRecheck(q);
        if (
          !recheck &&
          !changed &&
          (last === stamp ||
            (last === undefined && q.state.status === "error")) &&
          !dirty.has(q) &&
          !retryDisplay(q)
        )
          continue;
        if (q.state.fetchStatus !== "idle") {
          dirty.add(q);
          continue;
        }
        dirty.delete(q);
        refresh.add(q);
      }
      if (refresh.size)
        void client.refetchQueries(
          { type: "active", predicate: (q) => refresh.has(q) },
          { cancelRefetch: false }
        );
    } catch {
      // A failed status read cannot establish a new block. Keep the last view.
    } finally {
      pending = false;
    }
  };
  const onResume = () => {
    if (!document.hidden) void tick();
  };
  document.addEventListener("visibilitychange", onResume);
  const timer = window.setInterval(() => void tick(), SAMPLE_MS);
  return () => {
    unsubscribe();
    controller.abort();
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onResume);
  };
}
