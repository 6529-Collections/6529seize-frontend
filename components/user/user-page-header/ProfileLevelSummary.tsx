import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { useId, useState, type ReactNode } from "react";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import ProfileAscent from "./ProfileAscent";
import ProfileLevelExplorer from "./ProfileLevelExplorer";
import type { LevelChart } from "./ProfileLevelScale";
import ProfileScoreSplit, { type ScoreSummary } from "./ProfileScoreSplit";

const compareClass =
  "tw-inline-flex -tw-my-1 tw-min-h-[29px] tw-items-center tw-gap-1 tw-border-0 tw-bg-transparent tw-p-0 tw-text-[13px] tw-leading-[21px] tw-text-iron-400 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300";

type Sheet = "closed" | "level" | number;

export default function ProfileLevelSummary({
  title,
  total,
  summary,
  tdh,
  rep,
  chart,
  percent,
  points,
}: {
  readonly title: string;
  readonly total: ReactNode;
  readonly summary: ScoreSummary;
  readonly tdh: number;
  readonly rep: number;
  readonly chart: LevelChart;
  readonly percent: string;
  readonly points: ReactNode;
}) {
  const locale = useBrowserLocale();
  const panel = useId();
  const [sheet, setSheet] = useState<Sheet>("closed");
  const comparing = typeof sheet === "number";
  const compareLabel = t(locale, "identityPage.scale.explore");
  const showLevel = () => setSheet("level");
  const close = () => setSheet("closed");
  const compare = (
    <button
      type="button"
      className={compareClass}
      aria-haspopup={sheet === "closed" ? "dialog" : undefined}
      onClick={() => setSheet(Math.max(chart.level, 1))}
    >
      {compareLabel}
      <ChevronRightIcon
        aria-hidden="true"
        className="tw-size-3.5 tw-stroke-2 rtl:tw-rotate-180"
      />
    </button>
  );
  return (
    <div
      data-profile-level=""
      className="tw-mt-[34px] tw-min-w-0 tw-tabular-nums tw-text-iron-50 [overflow-wrap:anywhere]"
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-2">
        <button
          type="button"
          aria-haspopup="dialog"
          className="-tw-my-1 tw-min-h-[29px] tw-border-0 tw-bg-transparent tw-p-0 tw-text-lg tw-font-semibold tw-leading-[21px] tw-tracking-tight tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300"
          onClick={showLevel}
        >
          {title}
        </button>
        {compare}
      </div>
      <ProfileScoreSplit tdh={tdh} rep={rep} summary={summary} />
      <div className="tw-mt-[21px] tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-2 tw-text-[13px] tw-leading-[21px] tw-text-iron-400">
        <span>{points}</span>
        <span className="tw-ms-auto">{percent}</span>
      </div>
      <MobileWrapperDialog
        isOpen={sheet !== "closed"}
        title={comparing ? compareLabel : title}
        onClose={close}
        onBack={comparing ? showLevel : undefined}
        focusTitleOnOpen
        showHeaderCloseButton
        enableDragToClose
        showScrollbar
        surfaceClassName="tw-bg-iron-950"
      >
        <div className="tw-min-w-0 tw-tabular-nums tw-text-iron-50 [overflow-wrap:anywhere]">
          <div hidden={comparing} className="tw-px-4 sm:tw-px-6">
            <div data-level-detail="" className="tw-@container">
              {total}
              <ProfileScoreSplit
                tdh={tdh}
                rep={rep}
                summary={summary}
                detailed
              />
              <ProfileAscent
                {...chart}
                expanded={comparing}
                panel={panel}
                onOpen={(_, pick) => setSheet(pick)}
              />
              <div className="tw-mt-2 tw-flex tw-justify-end">{compare}</div>
            </div>
          </div>
          {comparing && (
            <ProfileLevelExplorer
              id={panel}
              level={chart.level}
              score={chart.score}
              initial={sheet}
              onClose={showLevel}
              inSheet
            />
          )}
        </div>
      </MobileWrapperDialog>
      <div className="tw-relative -tw-mx-[9px] tw-mt-2">
        <div aria-hidden="true" inert className="tw-pointer-events-none">
          <ProfileAscent
            {...chart}
            expanded={false}
            panel={panel}
            onOpen={showLevel}
            preview
          />
        </div>
        <button
          type="button"
          className="tw-absolute tw-inset-0 tw-w-full tw-touch-pan-y tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-outline focus-visible:tw-outline-primary-300"
          aria-haspopup="dialog"
          aria-label={t(locale, "identityPage.scale.chart")}
          onClick={showLevel}
        />
      </div>
    </div>
  );
}
