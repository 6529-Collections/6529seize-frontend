import type { Query } from "@tanstack/react-query";
import { watchesProfile } from "@/services/api/network-display";
import { QueryKey } from "./query-keys";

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

function isChainIdentityDisplay(queryKey: Query["queryKey"]) {
  const [, group, part] = queryKey;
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
        "rules",
        "approvals",
        "made",
        "validators",
      ].includes(String(part)) && queryKey[3] !== "block"
    );
  return [
    "identity",
    "by-wallet",
    "balances",
    "given",
    "join-requests",
    "rating-allowance",
  ].includes(String(group));
}

export function isNetworkDisplay(query: Query) {
  const [kind, group, part] = query.queryKey;
  if (kind === QueryKey.PROFILE)
    return typeof group === "string" && watchesProfile(group);
  if (kind === QueryKey.CHAIN_IDENTITY)
    return isChainIdentityDisplay(query.queryKey);
  if (kind === QueryKey.DROPS)
    return (
      typeof group === "object" &&
      group !== null &&
      "context" in group &&
      group.context === "network-pending-entries"
    );
  if (kind === QueryKey.COMPETITION_RESOURCE)
    return (
      part === "leaderboard" ||
      part === "activity" ||
      (part === "voters" && query.queryKey[3] === "display")
    );
  if (kind === QueryKey.PROXY_TDH)
    return (
      (group === "lists" && query.state.error?.name !== "PtdhTooManyError") ||
      group === "identity" ||
      group === "grant" ||
      group === "by-wallet"
    );
  if (kind === QueryKey.DROP) {
    if (
      typeof group === "object" &&
      group &&
      "view" in group &&
      group.view === "vote-summary"
    )
      return true;
    return [
      "chain-poll",
      "chain-wave-receipt",
      "chain-wave-revision",
      "chain-entry-versions",
      "chain-entry-content",
      "chain-voter-votes",
      "chain-decision",
    ].includes(String(group));
  }
  return DISPLAY.has(kind);
}
