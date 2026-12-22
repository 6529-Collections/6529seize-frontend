import "@/i18n/namespaces/wave-drop-controls";
import type { ReactNode as UiTextNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { tRich } from "@/i18n/messages";
import { formatRank } from "@/helpers/formatRank";
import { formatInteger } from "@/i18n/format";

interface MemesLeaderboardDropRankProps {
  readonly rank: number | null;
}

const getRankColorClass = (rank: number): string => {
  switch (rank) {
    case 1:
      return "tw-text-amber-400";
    case 2:
      return "tw-text-iron-300";
    case 3:
      return "tw-text-amber-600";
    default:
      return "tw-text-iron-500";
  }
};

export default function MemesLeaderboardDropRank({
  rank,
}: MemesLeaderboardDropRankProps) {
  const locale = useBrowserLocale();

  if (rank === null || !Number.isFinite(rank)) {
    return null;
  }

  const normalizedRank = Math.trunc(rank);
  if (normalizedRank <= 0) {
    return null;
  }

  const rankText = formatRank(locale, normalizedRank);

  return (
    <div
      className={`tw-flex tw-h-10 tw-min-w-[34px] tw-flex-shrink-0 tw-items-center ${getRankColorClass(
        normalizedRank
      )}`}
    >
      <span className="tw-sr-only">
        {tRich<UiTextNode>(locale, "waveDropControls.wavePostRankValue", {
          value: locale.startsWith("en-")
            ? rankText
            : formatInteger(locale, normalizedRank),
        })}
      </span>
      <span
        aria-hidden="true"
        className="tw-text-sm tw-font-semibold tw-leading-none"
      >
        {rankText}
      </span>
    </div>
  );
}
