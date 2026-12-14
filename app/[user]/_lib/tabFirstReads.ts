import type { ActivityLogParams } from "@/components/profile-activity/ProfileActivityLogs";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getProfileLogTypes } from "@/helpers/profile-logs.helpers";
import { getAppCommonHeaders } from "@/helpers/server.app.helpers";
import { profileQueryViewer } from "@/services/auth/profile-query-viewer";
import { ProfileActivityFilterTargetType } from "@/types/enums";
import {
  dehydrate,
  defaultShouldDehydrateQuery,
  type DehydratedState,
  type QueryClient,
} from "@tanstack/react-query";
import { headers } from "next/headers";

/** The first page of an identity's Activity Log, every matter and type. */
export function firstActivityLogParams(
  profile: ApiIdentity
): ActivityLogParams {
  return {
    page: 1,
    pageSize: 10,
    logTypes: getProfileLogTypes({ logTypes: [] }),
    matter: null,
    targetType: ProfileActivityFilterTargetType.ALL,
    handleOrWallet: (
      profile.handle ??
      profile.wallets?.[0]?.wallet ??
      ""
    ).toLowerCase(),
    groupId: null,
  };
}

/**
 * What a profile tab's first reads need: the API headers, the request's own
 * headers and the viewer the reads are keyed by. Null when the request isn't
 * a document navigation: fetch requests can reuse the browser cache, and
 * speculative document loads may go unused.
 */
export async function tabFirstReadContext() {
  const [apiHeaders, requestHeaders] = await Promise.all([
    getAppCommonHeaders(),
    headers(),
  ]);
  const fetchMode = requestHeaders.get("sec-fetch-mode");
  const purpose =
    requestHeaders.get("sec-purpose") ?? requestHeaders.get("purpose") ?? "";
  if (
    purpose.startsWith("prefetch") ||
    (fetchMode && fetchMode !== "navigate")
  ) {
    return null;
  }
  const authorization = apiHeaders["Authorization"];
  const viewer = profileQueryViewer(
    authorization?.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : null
  );
  return { apiHeaders, requestHeaders, viewer };
}

/**
 * Dehydrates pending queries too, so each response travels in its own RSC
 * chunk and the observers can join those requests after hydration.
 */
export function dehydrateTabReads(queryClient: QueryClient): DehydratedState {
  return dehydrate(queryClient, {
    shouldDehydrateQuery: (query) =>
      defaultShouldDehydrateQuery(query) || query.state.status === "pending",
  });
}
