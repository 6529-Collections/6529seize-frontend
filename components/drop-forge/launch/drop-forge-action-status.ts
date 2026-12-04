import {
  ApiDropForgeActionStateEnum as ActionState,
  type ApiDropForgeAction,
} from "@/generated/models/ApiDropForgeAction";

export function isDropForgeActionBlocked(action: ApiDropForgeAction): boolean {
  return (
    action.state === ActionState.Failed ||
    action.wallet_blocked === true ||
    (action.state === ActionState.Pending &&
      Boolean(action.attempt_error) &&
      getDropForgeActionRetryAt(action) === undefined)
  );
}

export function getDropForgeActionRetryAt(
  action: ApiDropForgeAction
): number | undefined {
  if (
    action.state === ActionState.Pending &&
    typeof action.retry_at === "number" &&
    Number.isFinite(action.retry_at) &&
    (action.wallet_blocked === true || Boolean(action.attempt_error))
  ) {
    return action.retry_at;
  }
  return undefined;
}
