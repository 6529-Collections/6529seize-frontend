import "@/i18n/namespaces/user-collected-stats";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import CommonCardSkeleton from "@/components/utils/animation/CommonCardSkeleton";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiRecentTdhHistoryItem } from "@/generated/models/ApiRecentTdhHistoryItem";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";
import { getTdhHistoryMessage } from "./tdh-history.messages";
import UserPageStatsActivityTDHHistoryCharts from "./UserPageStatsActivityTDHHistoryCharts";

export default function UserPageStatsActivityTDHHistory({
  profile,
  locale = DEFAULT_LOCALE,
}: {
  readonly profile: ApiIdentity;
  readonly locale?: SupportedLocale | undefined;
}) {
  const { isFetching, data: tdhHistory } = useQuery({
    queryKey: [QueryKey.WALLET_TDH_HISTORY, profile.consolidation_key],
    enabled: !!profile?.consolidation_key,
    queryFn: () =>
      commonApiFetch<ApiRecentTdhHistoryItem[]>({
        endpoint: `recent_tdh_history/${profile.consolidation_key}`,
      }),
  });

  let content;

  if (isFetching) {
    content = (
      <div className="tw-mt-2 tw-h-96 tw-w-full sm:tw-mt-4">
        <span className="tw-sr-only">
          {getTdhHistoryMessage(
            "user.collected.stats.tdhHistory.loading",
            undefined,
            locale
          )}
        </span>
        <CommonCardSkeleton />
      </div>
    );
  } else if (tdhHistory && tdhHistory.length > 0) {
    content = (
      <UserPageStatsActivityTDHHistoryCharts
        tdhHistory={tdhHistory}
        locale={locale}
      />
    );
  } else {
    content = (
      <div className="tw-mt-2 tw-overflow-x-auto tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.08] tw-bg-white/[0.02] lg:tw-mt-4">
        <output className="tw-block tw-px-4 tw-py-5 tw-text-meta/5 tw-font-normal tw-italic tw-text-iron-500 sm:tw-px-6">
          {getTdhHistoryMessage(
            "user.collected.stats.tdhHistory.empty",
            undefined,
            locale
          )}
        </output>
      </div>
    );
  }

  return (
    <div className="tw-mt-4 md:tw-mt-5">
      <div className="tw-flex">
        <h3 className="tw-mb-0 tw-text-lg/7 tw-font-semibold tw-text-iron-100 md:tw-text-xl/7">
          {getTdhHistoryMessage(
            "user.collected.stats.tdhHistory.title",
            undefined,
            locale
          )}
        </h3>
      </div>
      {content}
    </div>
  );
}
