"use client";

import dynamic from "next/dynamic";
import { WaveLeaderboardLoading } from "@/components/waves/leaderboard/drops/WaveLeaderboardLoading";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-thread";

function WaveTabLoading() {
  const locale = useBrowserLocale();
  return (
    <div role="status" className="tw-p-4 tw-text-center tw-text-iron-400">
      {t(locale, "waves.loadingStatus")}
    </div>
  );
}

export const MyStreamWaveFAQ = dynamic(() => import("./MyStreamWaveFAQ"), {
  loading: WaveTabLoading,
});
export const MyStreamWavePolls = dynamic(() => import("./MyStreamWavePolls"), {
  loading: WaveTabLoading,
});
export const MyStreamWaveSales = dynamic(() => import("./MyStreamWaveSales"), {
  loading: WaveTabLoading,
});
export const MyStreamWaveSubmissions = dynamic(
  () => import("./MyStreamWaveSubmissions"),
  { loading: WaveTabLoading }
);
export const MyStreamWaveOutcome = dynamic(
  () => import("./MyStreamWaveOutcome"),
  {
    loading: WaveTabLoading,
  }
);
export const MyStreamWaveMyVotes = dynamic(
  () => import("./votes/MyStreamWaveMyVotes"),
  { loading: WaveTabLoading }
);
export const WaveWinners = dynamic(
  () =>
    import("@/components/waves/winners/WaveWinners").then(
      (mod) => mod.WaveWinners
    ),
  { loading: WaveTabLoading }
);

export const CompetitionHub = dynamic(
  () => import("@/components/competitions/CompetitionHub")
);

export const MyStreamWaveLeaderboard = dynamic(
  () => import("./MyStreamWaveLeaderboard"),
  { loading: () => <WaveLeaderboardLoading /> }
);
