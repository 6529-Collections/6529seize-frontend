import type { QueryFunctionContext } from "@tanstack/react-query";
import type { ActivityLogParamsConverted } from "@/components/profile-activity/ProfileActivityLogs";
import {
  convertActivityLogParams,
  INITIAL_ACTIVITY_LOGS_PARAMS,
} from "@/helpers/profile-logs.helpers";

const first = convertActivityLogParams({
  params: INITIAL_ACTIVITY_LOGS_PARAMS,
  disableActiveGroup: true,
});

// Each query already includes the viewer. Keep no payload, account, or URL.
// A slow superseded response must never consume or reset a newer read's budget.
type Read = { fallback: "queued" | "used" | undefined };
const reads = new WeakMap<object, Read>();

export function observeNetworkActivity(
  params: ActivityLogParamsConverted,
  { client, queryKey }: Pick<QueryFunctionContext, "client" | "queryKey">
) {
  if (
    params.page !== first.page ||
    params.page_size !== first.page_size ||
    params.log_type !== first.log_type ||
    Object.keys(params).length !== 3
  )
    return;
  const query = client.getQueryCache().find({ queryKey, exact: true });
  if (!query) return;
  const read: Read = {
    fallback: reads.get(query)?.fallback ? "used" : undefined,
  };
  reads.set(query, read);
  return (source: string | null) => {
    if (source === "completed") read.fallback = undefined;
    else if (source === "finalized") read.fallback ??= "queued";
  };
}

/** Called only on an eligible idle tick. A changed block already causes
 * a normal read, which also uses any outstanding recheck. */
export function takeNetworkActivityRecheck(query: object) {
  const read = reads.get(query);
  if (read?.fallback !== "queued") return false;
  read.fallback = "used";
  return true;
}
