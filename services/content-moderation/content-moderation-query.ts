import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentitySubscriptionActions } from "@/generated/models/ApiIdentitySubscriptionActions";
import type { QueryClient } from "@tanstack/react-query";

export const MODERATION_QUEUE_QUERY_KEY = [
  QueryKey.CONTENT_MODERATION_REPORTS,
] as const;

export const SUSPENDED_MODERATION_PROFILES_QUERY_KEY = [
  QueryKey.CONTENT_MODERATION_REPORTS,
  "suspended-profiles",
] as const;

export const BLOCK_ACTIVITY_QUERY_KEY = [
  QueryKey.CONTENT_MODERATION_REPORTS,
  "block-activity",
] as const;

export const ENCRYPTED_REPORTS_QUERY_KEY = [
  QueryKey.CONTENT_MODERATION_REPORTS,
  "encrypted-reports",
] as const;

export const PUBLIC_PROFILE_MODERATION_STATUS_QUERY_KEY = [
  QueryKey.CONTENT_MODERATION_REPORTS,
  "public-profile-status",
] as const;

export const BLOCKED_PROFILES_QUERY_KEY = [
  QueryKey.CONTENT_MODERATION_BLOCKED_PROFILES,
] as const;

export const MY_CONTENT_MODERATION_REPORTS_QUERY_KEY = [
  QueryKey.CONTENT_MODERATION_REPORTS,
  "mine",
] as const;

export const clearPersonalReportQueries = (
  queryClient: QueryClient,
  keepProfileId?: string | null
): void => {
  queryClient.removeQueries({
    queryKey: MY_CONTENT_MODERATION_REPORTS_QUERY_KEY,
    predicate: (query) => !keepProfileId || query.queryKey[2] !== keepProfileId,
  });
};

const CONTENT_PRESENTATION_QUERY_ROOTS = [
  QueryKey.DROP,
  QueryKey.DROPS,
  QueryKey.DROP_REACTIONS,
  QueryKey.DROPS_LEADERBOARD,
  QueryKey.PROFILE_DROPS,
  QueryKey.IDENTITY_NOTIFICATIONS,
  QueryKey.CONNECTED_ACCOUNT_UNREAD_NOTIFICATIONS,
  QueryKey.DM_DROPS_UNREAD,
  QueryKey.WAVES_OVERVIEW,
  QueryKey.WAVES_V2,
  QueryKey.PROFILE_CIC_STATEMENTS,
  QueryKey.PROFILE,
  QueryKey.GROUP,
  QueryKey.GROUPS,
] as const;

export const MODERATION_CHECKS_QUERY_KEY = [
  QueryKey.CONTENT_MODERATION_REPORTS,
  "checks",
] as const;

export const isPrivateModerationQuery = (
  queryKey: readonly unknown[]
): boolean =>
  queryKey[0] === QueryKey.CONTENT_MODERATION_REPORTS &&
  [
    "OPEN",
    "RESOLVED",
    "suspended-profiles",
    "block-activity",
    "checks",
  ].includes(String(queryKey[1]));

export const clearPrivateModerationQueries = (
  queryClient: QueryClient,
  keepProfileId?: string | null
): void => {
  // Removal cancels in-flight requests as well as forgetting their evidence.
  queryClient.removeQueries({
    predicate: (query) =>
      isPrivateModerationQuery(query.queryKey) &&
      (!keepProfileId || query.queryKey[2] !== keepProfileId),
  });
  const mutations = queryClient.getMutationCache();
  for (const mutation of mutations.getAll()) {
    if (isPrivateModerationQuery(mutation.options.mutationKey ?? []))
      mutations.remove(mutation);
  }
};

export const invalidateContentModerationPresentation = async (
  queryClient: QueryClient
): Promise<void> => {
  await Promise.allSettled(
    CONTENT_PRESENTATION_QUERY_ROOTS.map((queryKey) =>
      queryClient.invalidateQueries({ queryKey: [queryKey] })
    )
  );
};

const profileBlockChangeListeners = new Set<() => void>();

export function subscribeToProfileBlockChanges(
  listener: () => void
): () => void {
  profileBlockChangeListeners.add(listener);
  return () => {
    profileBlockChangeListeners.delete(listener);
  };
}

export const reconcileIdentityFollowingAfterBlockChange = async (
  queryClient: QueryClient,
  profileHandle: string | null | undefined
): Promise<void> => {
  profileBlockChangeListeners.forEach((listener) => listener());
  if (profileHandle) {
    // Preserve legacy eager clearing; viewer-scoped entries must only refetch.
    // This helper has no viewer identity and must not overwrite other accounts.
    queryClient.setQueryData<ApiIdentitySubscriptionActions>(
      [QueryKey.IDENTITY_FOLLOWING_ACTIONS, profileHandle],
      { actions: [] }
    );
  }
  await Promise.allSettled([
    queryClient.invalidateQueries({
      queryKey: [QueryKey.IDENTITY_FOLLOWING],
    }),
    queryClient.invalidateQueries({
      queryKey: [QueryKey.IDENTITY_FOLLOWING_ACTIONS],
    }),
    queryClient.invalidateQueries({
      queryKey: [QueryKey.IDENTITY_FOLLOWERS],
    }),
    queryClient.invalidateQueries({
      queryKey: [QueryKey.IDENTITY_NOTIFICATIONS],
    }),
  ]);
};
