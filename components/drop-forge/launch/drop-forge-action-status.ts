import {
  ApiDropForgeActionStateEnum as ActionState,
  type ApiDropForgeAction,
} from "@/generated/models/ApiDropForgeAction";

function getScheduledRetry(action: ApiDropForgeAction): number | undefined {
  const { retry_at: retry } = action;
  if (typeof retry === "number" && Number.isFinite(retry) && retry > 0) {
    return retry;
  }
  return undefined;
}

export function isDropForgeActionBlocked(action: ApiDropForgeAction): boolean {
  if (action.disabled_reason || action.waiting_for_finalized_supply)
    return false;
  return (
    action.state === ActionState.Failed ||
    (action.state === ActionState.Signed && action.wallet_blocked === true) ||
    (action.state === ActionState.Pending &&
      (action.wallet_blocked === true ||
        (Boolean(action.attempt_error) &&
          getScheduledRetry(action) === undefined)))
  );
}

export function getDropForgeActionRetryAt(
  action: ApiDropForgeAction,
  now = Date.now()
): number | undefined {
  if (action.disabled_reason || action.waiting_for_finalized_supply)
    return undefined;
  const retry = getScheduledRetry(action);
  if (
    retry !== undefined &&
    retry * 1000 > now &&
    (action.state === ActionState.Signed ||
      (action.state === ActionState.Pending &&
        (action.wallet_blocked === true || Boolean(action.attempt_error))))
  ) {
    return retry;
  }
  return undefined;
}
