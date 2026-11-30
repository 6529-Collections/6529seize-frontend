import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import { commonApiFetch } from "@/services/api/common-api";

type FetchGroupOptions = Pick<
  Parameters<typeof commonApiFetch>[0],
  "signal" | "cache" | "errorMode"
>;

export function fetchGroupById(
  groupId: string,
  options?: FetchGroupOptions
): Promise<ApiGroupFull> {
  return commonApiFetch<ApiGroupFull>({
    ...options,
    endpoint: `groups/${encodeURIComponent(groupId)}`,
  });
}
