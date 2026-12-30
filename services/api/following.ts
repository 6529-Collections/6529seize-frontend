import type { ApiOutgoingIdentitySubscriptionsPage } from "@/generated/models/ApiOutgoingIdentitySubscriptionsPage";
import { commonApiFetch } from "@/services/api/common-api";

export async function fetchFollowingPage(
  page: number,
  signal: AbortSignal,
  pageSize = 100
) {
  const [response, { parseFollowingPage }] = await Promise.all([
    commonApiFetch<ApiOutgoingIdentitySubscriptionsPage>({
      endpoint: "identity-subscriptions/outgoing/IDENTITY",
      params: { page: String(page), page_size: String(pageSize) },
      signal,
    }),
    import("./following-page"),
  ]);
  return parseFollowingPage(response);
}
