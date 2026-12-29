"use client";

import { useDecisionActivity } from "@/hooks/competitions/useDecisionVotes";
import { useCompetition } from "@/contexts/CompetitionContext";
import type { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { WaveLeaderboardRightSidebarActivityLog } from "@/components/waves/leaderboard/sidebar/WaveLeaderboardRightSidebarActivityLog";
import { useCompetitionDropNavigation } from "@/hooks/competitions/useCompetitionDropNavigation";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import { CompetitionState, COMPETITION_BUTTON } from "./CompetitionState";
import { CompetitionVotesSkeleton } from "./CompetitionVotesSkeleton";

export default function CompetitionVoteActivity() {
  const { competition } = useCompetition();
  const onDropClick = useCompetitionDropNavigation();
  const locale = useBrowserLocale();
  const query = useDecisionActivity({
    waveId: competition.wave_id,
    competitionId: competition.id,
  });
  if (!query.data)
    return query.isError ? (
      <CompetitionState error retry={query.restart} />
    ) : (
      <CompetitionVotesSkeleton variant="activity" />
    );
  const logs = query.data.pages.flatMap((page) => page.data);
  if (!logs.length)
    return query.isError ? (
      <CompetitionState error retry={query.restart} />
    ) : (
      <CompetitionState empty />
    );
  return (
    <div className="tw-w-full tw-max-w-6xl [&_span.tw-font-medium.tw-normal-nums]:!tw-font-normal [&_span.tw-font-semibold.tw-tabular-nums]:!tw-font-semibold">
      {query.freshness && (
        <p aria-live="polite" className="tw-mb-3 tw-text-sm tw-text-iron-300">
          {t(locale, query.freshness)}
        </p>
      )}
      {logs.map((log) => (
        <WaveLeaderboardRightSidebarActivityLog
          key={log.id}
          log={log}
          creditType={competition.voting.credit_type as ApiWaveCreditType}
          onDropClick={() => onDropClick({ id: log.drop_id })}
        />
      ))}
      {query.isError ? (
        <CompetitionState error retry={query.restart} />
      ) : (
        query.hasNextPage && (
          <button
            type="button"
            className={`${COMPETITION_BUTTON} tw-mt-4`}
            disabled={query.isFetchingNextPage}
            aria-disabled={query.isRefetching || undefined}
            aria-busy={query.isRefetching || undefined}
            onClick={() => {
              if (!query.isRefetching) void query.fetchNextPage();
            }}
          >
            {t(locale, "competitions.more")}
          </button>
        )
      )}
    </div>
  );
}
