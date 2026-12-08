import {
  ApiDropForgeActionStateEnum as ActionState,
  type ApiDropForgeAction,
} from "@/generated/models/ApiDropForgeAction";

export function isDropForgeActionBlocked(
  action: ApiDropForgeAction,
  now = Date.now()
): boolean {
  if (action.disabled_reason || action.waiting_for_finalized_supply)
    return false;
  return (
    action.state === ActionState.Failed ||
    (action.state === ActionState.Signed && action.wallet_blocked === true) ||
    (action.state === ActionState.Pending &&
      (action.wallet_blocked === true ||
        (Boolean(action.attempt_error) &&
          getDropForgeActionRetryAt(action, now) === undefined)))
  );
}

export function getDropForgeActionRetryAt(
  action: ApiDropForgeAction,
  now = Date.now()
): number | undefined {
  if (
    action.state === ActionState.Pending &&
    !action.disabled_reason &&
    !action.waiting_for_finalized_supply &&
    typeof action.retry_at === "number" &&
    Number.isFinite(action.retry_at) &&
    action.retry_at * 1000 > now &&
    (action.wallet_blocked === true || Boolean(action.attempt_error))
  ) {
    return action.retry_at;
  }
  return undefined;
}
