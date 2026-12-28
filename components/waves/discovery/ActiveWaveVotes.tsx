"use client";

import { useActiveWaveVotes } from "@/hooks/useActiveWaveVotes";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { ActiveWaveVoteCard } from "./ActiveWaveVoteCard";
import { ActiveVotesHeader } from "./ActiveVotesHeader";
import { ActiveVotesSkeleton, VOTE_GRID_CLASSES } from "./ActiveVotesSkeleton";
import { MobileVoteList } from "./MobileVoteList";

export function ActiveWaveVotes({
  phone = false,
  hydrating = false,
}: {
  readonly phone?: boolean;
  readonly hydrating?: boolean;
}) {
  const locale = useBrowserLocale();
  const votes = useActiveWaveVotes();
  const loading = hydrating || votes.isPending;
  const pages = loading ? undefined : votes.data?.pages;
  const entries = pages?.flatMap((page) => page.data) ?? [];
  const count = pages?.[0]?.count;
  return (
    <section
      className="tw-px-4 tw-pb-6 tw-pt-[3px] tw-@container/vote-grid max-sm:tw-flex max-sm:tw-flex-col sm:tw-pt-4 md:tw-px-6 lg:tw-px-8"
      aria-label={t(locale, "waves.discovery.activeVotes")}
      aria-busy={loading}
    >
      {loading && (
        <output className="tw-sr-only">
          {t(locale, "waves.discovery.loading")}
        </output>
      )}
      <ActiveVotesHeader loading={loading} count={count} />
      {loading && <ActiveVotesSkeleton />}
      {!loading && votes.isError && (
        <p role="alert" className="tw-text-iron-400">
          {t(locale, "waves.discovery.error")}{" "}
          <button
            type="button"
            onClick={() => void votes.refetch()}
            className="tw-border-0 tw-bg-transparent tw-text-primary-300"
          >
            {t(locale, "waves.discovery.retry")}
          </button>
        </p>
      )}
      {!loading && !votes.isError && count === 0 && (
        <output className="tw-block tw-italic tw-text-iron-400">
          {t(locale, "waves.discovery.emptyVotes")}
        </output>
      )}
      {phone && entries.length > 0 && <MobileVoteList votes={entries} />}
      {!phone && entries.length > 0 && (
        <div className={VOTE_GRID_CLASSES}>
          {entries.map((vote) => (
            <ActiveWaveVoteCard key={vote.wave.id} vote={vote} />
          ))}
        </div>
      )}
      {!loading && votes.hasNextPage && (
        <button
          type="button"
          disabled={votes.isFetchingNextPage}
          aria-busy={votes.isFetchingNextPage}
          onClick={() => void votes.fetchNextPage()}
          className="tw-mt-6 tw-min-h-11 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-5 tw-text-sm tw-text-primary-300"
        >
          {t(
            locale,
            votes.isFetchingNextPage
              ? "waves.discovery.loading"
              : "waves.discovery.loadMore"
          )}
        </button>
      )}
    </section>
  );
}
