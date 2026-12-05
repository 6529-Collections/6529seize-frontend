import React from "react";
import clsx from "clsx";
import { useWave } from "@/hooks/useWave";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { ApiWaveDecision } from "@/generated/models/ApiWaveDecision";
import { WaveWinnersEmpty } from "./WaveWinnersEmpty";
import { WaveWinnersTimelineLoading } from "./WaveWinnersTimelineLoading";
import { WaveWinnersDrops } from "./drops/WaveWinnersDrops";
import type { DropContentPresentation } from "@/components/waves/drops/dropContentPresentation";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { formatDate, formatTime } from "@/i18n/format";
import {
  withDisplayTimeZone,
  withDisplayTimeZoneDate,
} from "@/lib/display-time-zone/displayTimeZone";

// Decision times are instants shown in the display time zone: the day flips
// at that zone's midnight, and the clock time names the zone when it is not
// the device's own.
const DECISION_DATE_FORMAT = {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
} satisfies Intl.DateTimeFormatOptions;
const DECISION_TIME_FORMAT = {
  hour: "numeric",
  minute: "2-digit",
} satisfies Intl.DateTimeFormatOptions;

interface WaveWinnersTimelineProps {
  readonly onDropClick: (drop: ExtendedDrop) => void;
  readonly decisionPoints: ApiWaveDecision[];
  readonly wave: ApiWave;
  readonly isLoading: boolean;
  readonly contentPresentation?: DropContentPresentation | undefined;
  readonly outcomesVisible?: boolean | undefined;
}

export const WaveWinnersTimeline: React.FC<WaveWinnersTimelineProps> = ({
  onDropClick,
  decisionPoints,
  wave,
  isLoading,
  contentPresentation,
  outcomesVisible = true,
}) => {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const { isMemesWave: compactOnPhone } = useWave(wave);
  const railDisplay = compactOnPhone ? "tw-hidden md:tw-block" : undefined;
  const railIndent = compactOnPhone ? "md:tw-ml-6" : "tw-ml-6";

  if (isLoading) {
    return <WaveWinnersTimelineLoading compactOnPhone={compactOnPhone} />;
  }

  const hasAnyWinners = decisionPoints.some(
    (point) => point.winners.length > 0
  );

  if (decisionPoints.length === 0 || !hasAnyWinners) {
    return <WaveWinnersEmpty />;
  }

  const sortedDisplayPoints = [...decisionPoints]
    .filter((point) => point.winners.length > 0)
    .sort(
      (a, b) =>
        new Date(b.decision_time).getTime() -
        new Date(a.decision_time).getTime()
    );

  return (
    <div className="tw-overflow-y-auto tw-pt-4 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 hover:tw-scrollbar-thumb-iron-300">
      <div className="tw-relative">
        <div
          aria-hidden="true"
          data-testid="winners-timeline-rail"
          className={clsx(
            "tw-absolute tw-bottom-0 tw-left-2 tw-top-0 tw-w-px tw-bg-iron-700/80 lg:tw-left-[19px]",
            railDisplay
          )}
        />

        <div className="tw-space-y-6">
          {sortedDisplayPoints.map((point) => {
            const formattedDate = formatDate(
              locale,
              point.decision_time,
              withDisplayTimeZoneDate(zone, DECISION_DATE_FORMAT)
            );
            const formattedTime = formatTime(
              locale,
              point.decision_time,
              withDisplayTimeZone(zone, DECISION_TIME_FORMAT)
            );

            return (
              <div
                key={`decision-${point.decision_time}`}
                className="group tw-relative"
              >
                <div
                  className={clsx("tw-mb-2 lg:tw-mb-3 lg:tw-ml-10", railIndent)}
                >
                  <div className="tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1">
                    <div className="tw-relative">
                      <div
                        aria-hidden="true"
                        className={clsx(
                          "tw-absolute -tw-left-6 tw-top-1/2 tw-z-10 -tw-translate-y-1/2 lg:-tw-left-7",
                          railDisplay
                        )}
                      >
                        <div className="tw-flex tw-size-4 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-iron-700/50 tw-bg-iron-800 tw-transition-all group-hover:tw-border-iron-500">
                          <div className="tw-size-2 tw-rounded-full tw-bg-iron-500 tw-transition-all group-hover:tw-size-2.5 group-hover:tw-bg-iron-400"></div>
                        </div>
                      </div>

                      <h3 className="tw-m-0 tw-text-sm tw-font-medium tw-tracking-wide tw-text-iron-300">
                        {formattedDate}
                      </h3>
                    </div>

                    <span className="tw-text-xs tw-font-normal tw-tracking-wide tw-text-iron-400">
                      {formattedTime}
                    </span>
                  </div>
                </div>

                <div className={clsx("tw-mb-6", railIndent)}>
                  <div className="lg:tw-px-4 lg:tw-pb-4">
                    <WaveWinnersDrops
                      winners={point.winners}
                      onDropClick={onDropClick}
                      wave={wave}
                      isLoading={false}
                      contentPresentation={contentPresentation}
                      outcomesVisible={outcomesVisible}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
