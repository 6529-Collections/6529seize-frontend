import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { commonApiFetch } from "@/services/api/common-api";

type FetchGroupOptions = Pick<
  Parameters<typeof commonApiFetch>[0],
  "signal" | "cache" | "errorMode"
>;

export function fetchGroupById(
  groupId: string,
  options?: FetchGroupOptions
): Promise<ApiGroupDetails> {
  return commonApiFetch<ApiGroupDetails>({
    ...options,
    endpoint: `groups/${encodeURIComponent(groupId)}`,
  });
}
