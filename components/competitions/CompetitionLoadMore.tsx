"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import { COMPETITION_BUTTON } from "./CompetitionState";
export function CompetitionLoadMore({
  query,
  label,
  refreshing = false,
}: {
  readonly refreshing?: boolean;
  readonly label?: string;
  readonly query: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    fetchNextPage: () => unknown;
  };
}) {
  const locale = useBrowserLocale();
  return query.hasNextPage ? (
    <button
      type="button"
      className={COMPETITION_BUTTON}
      disabled={query.isFetchingNextPage}
      aria-disabled={refreshing || undefined}
      aria-busy={refreshing || undefined}
      onClick={() => {
        if (!refreshing) void query.fetchNextPage();
      }}
    >
      {label ?? t(locale, "competitions.more")}
    </button>
  ) : null;
}
