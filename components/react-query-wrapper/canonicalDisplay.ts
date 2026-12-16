import type { Query, QueryClient } from "@tanstack/react-query";
import { publicEnv } from "@/config/env";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { QueryKey } from "./query-keys";

const SAMPLE_MS = 2_000;
const DISPLAY = new Set<unknown>([
  QueryKey.PROFILE_RATER_CIC_STATE,
  QueryKey.PROFILE_LOGS,
  QueryKey.PROFILE_RATERS,
  QueryKey.PROFILE_REP_RATINGS,
  QueryKey.PROFILE_RATING_LIST,
  QueryKey.PROFILE_REP_CATEGORY_CONTRIBUTORS,
  "REP_CONTRIBUTORS",
  QueryKey.REP_OVERVIEW,
  QueryKey.REP_CATEGORIES,
  QueryKey.CIC_OVERVIEW,
  QueryKey.IDENTITY_ACTIVITY,
  QueryKey.PROFILE_WAVE_ACTIVITY,
  QueryKey.WAVE_POLLS,
  QueryKey.DROP_POLL_VOTERS,
  QueryKey.WAVE_REP_RATING,
  QueryKey.WAVE_REP_OVERVIEW,
  QueryKey.WAVE_REP_CATEGORIES,
  QueryKey.WAVE_REP_CATEGORY_CONTRIBUTORS,
  QueryKey.WAVE_REP_LOGS,
  QueryKey.WAVE_DECISIONS,
  QueryKey.DROPS_LEADERBOARD,
  QueryKey.COMPETITION_DROP_CONTEXT,
  QueryKey.DROP_VOTE_LOGS,
  QueryKey.DROP_VOTERS,
  QueryKey.WAVE_VOTERS,
  QueryKey.ACTIVE_WAVE_VOTES,
]);

export function isNetworkDisplay(query: Pick<Query, "queryKey" | "state">) {
  const [kind, group, part] = query.queryKey;
  if (kind === QueryKey.CHAIN_IDENTITY) {
    if (group === "transactions")
      return [
        "balances",
        "held",
        "identity",
        "tx",
        "request",
        "by-wallet",
        "by-id",
      ].includes(String(part));
    if (group === "identity-page")
      return (
        [
          "identity",
          "history",
          "holdings",
          "approvals",
          "made",
          "validators",
        ].includes(String(part)) && query.queryKey[3] !== "block"
      );
    return [
      "identity",
      "by-wallet",
      "join-requests",
      "rating-allowance",
    ].includes(String(group));
  }
  if (kind === QueryKey.DROPS)
    return (
      typeof group === "object" &&
      group !== null &&
      "context" in group &&
      group.context === "network-pending-entries"
    );
  if (kind === QueryKey.COMPETITION_RESOURCE)
    return part === "leaderboard" || part === "activity";
  if (kind === QueryKey.PROXY_TDH)
    return group === "identity" || group === "grant" || group === "by-wallet";
  if (kind === QueryKey.DROP) {
    if (
      typeof group === "object" &&
      group &&
      "view" in group &&
      group.view === "vote-summary"
    )
      return true;
    if (
      [
        "chain-poll",
        "chain-wave-receipt",
        "chain-wave-revision",
        "chain-entry-versions",
        "chain-entry-content",
        "chain-voter-votes",
        "chain-decision",
      ].includes(String(group))
    )
      return true;
    const drop = query.state.data as
      | { poll?: unknown; chain_id?: unknown }
      | undefined;
    return Boolean(drop?.poll ?? drop?.chain_id);
  }
  return DISPLAY.has(kind);
}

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

// A denied preview stays hidden. Only a changed stamp, viewer or explicit
// refresh should retry it. Transient failures still use the normal recovery.
function retryDisplay(query: Query) {
  const { error, status } = query.state;
  if (status !== "error") return false;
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
        predicate: (q) =>
          isNetworkDisplay(q) || q.queryKey[0] === QueryKey.PROFILE,
      });
      const refresh = new Set<Query>();
      for (const q of targets) {
        if (!changed && !dirty.has(q) && !retryDisplay(q)) continue;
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
    controller.abort();
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onResume);
  };
}
