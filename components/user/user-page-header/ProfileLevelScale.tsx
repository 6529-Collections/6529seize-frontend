import { useMinWidth } from "@/hooks/useMinWidth";
import ProfileAscent from "./ProfileAscent";
import ProfileLevelSummary from "./ProfileLevelSummary";
import ProfileScoreSplit, { type ScoreSummary } from "./ProfileScoreSplit";
import { composition, lastExactLevel } from "./profileChartModel";
import { useId, useState, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { MessageLocale } from "@/i18n/locales";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber, formatPercent } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelWindow, threshold } from "./profileLevelRange";
import dynamic from "next/dynamic";
import ProfileLevelTooltip from "./ProfileLevelTooltip";
import { levelGap } from "./user-page-header.messages";

const ProfileLevelExplorer = dynamic(() => import("./ProfileLevelExplorer"), {
  loading: () => (
    <div
      aria-busy="true"
      className="tw-mt-5 tw-h-64 tw-rounded-xl tw-bg-iron-950"
    />
  ),
});

type Outlet = RefObject<HTMLDivElement | null>;
type Selection = {
  readonly sequence: number;
  readonly pick: number;
  readonly source: HTMLButtonElement;
  readonly host: HTMLDivElement | null;
};

function levelProgress(
  locale: MessageLocale,
  level: number,
  score: number,
  range: ReturnType<typeof levelWindow>
) {
  function gapToNext(needed: number) {
    return levelGap(
      locale,
      needed,
      <bdi key="gap" className="tw-font-medium tw-text-iron-50">
        {formatInteger(locale, needed)}
      </bdi>,
      level + 1
    );
  }
  if (!range) {
    const debt = threshold(1)! - score;
    if (level !== 0 || score >= 0 || !Number.isSafeInteger(debt)) return null;
    return { gap: gapToNext(debt), chart: null };
  }
  const start = threshold(level)!;
  const target = threshold(level + 1)!;
  const earned = score - start;
  const step = target - start;
  const fraction = earned / step;
  const percent = formatPercent(locale, Math.min(0.9999, fraction), 2);
  const fmt = (n: number) => formatInteger(locale, n);
  const nextLevel = fmt(level + 1);
  const points = t(locale, "identityPage.scale.progress", {
    earned: formatNumber(locale, earned),
    count: fmt(step),
  });
  const progress = tRich(locale, "identityPage.scale.toward", {
    level: nextLevel,
    percent: <span key="percent">{percent}</span>,
    points: <span key="points">{points}</span>,
  });
  const label = tRich(locale, "identityPage.scale.progressPercent", {
    percent: (
      <bdi className="tw-font-medium tw-text-iron-50" key="percent">
        {percent}
      </bdi>
    ),
  });
  return {
    gap: gapToNext(range.needed),
    chart: {
      fraction,
      tooltip: (
        <ProfileLevelTooltip content={progress} place="bottom">
          <span className="tw-font-normal tw-text-iron-400 tw-underline tw-decoration-iron-500 tw-decoration-dotted tw-underline-offset-4 hover:tw-text-iron-100">
            {label}
          </span>
        </ProfileLevelTooltip>
      ),
    },
  };
}

export type LevelChart = {
  readonly level: number;
  readonly score: number;
  readonly share: number | null;
  readonly progress: number;
};

function LevelRuler({
  outlet,
  ...chart
}: LevelChart & {
  readonly outlet: Outlet | undefined;
}) {
  const { level } = chart;
  const locale = useBrowserLocale();
  const [selection, setSelection] = useState<Selection | null>(null);
  const id = useId();
  const sequence = useRef(0);
  function open(source: HTMLButtonElement, pick: number) {
    sequence.current += 1;
    setSelection({
      sequence: sequence.current,
      source,
      pick,
      host: outlet?.current ?? null,
    });
  }
  function close() {
    selection?.source.focus();
    setSelection(null);
  }
  const explorer = selection && (
    <ProfileLevelExplorer
      key={selection.sequence}
      id={id}
      {...chart}
      initial={selection.pick}
      onClose={close}
    />
  );
  const comparisonToggle = (
    <button
      className="tw-inline-flex tw-min-h-9 tw-items-center tw-gap-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-[13px] tw-font-medium tw-leading-6 tw-text-primary-300 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300"
      type="button"
      aria-expanded={selection !== null}
      aria-controls={selection ? id : undefined}
      onClick={(e) =>
        selection ? close() : open(e.currentTarget, Math.max(level, 1))
      }
    >
      {t(
        locale,
        selection
          ? "identityPage.scale.closeComparison"
          : "identityPage.scale.explore"
      )}
      <ChevronDownIcon
        aria-hidden="true"
        className={`tw-size-3.5 tw-stroke-2 ${selection ? "tw-rotate-180" : ""}`}
      />
    </button>
  );
  return (
    <>
      <ProfileAscent
        {...chart}
        comparisonToggle={comparisonToggle}
        expanded={selection !== null}
        panel={id}
        onOpen={open}
      />
      {selection?.host ? createPortal(explorer, selection.host) : explorer}
    </>
  );
}

export default function ProfileLevelScale({
  profile,
  observed,
  outlet,
  summary: compactHeader,
}: {
  readonly summary?: ScoreSummary | undefined;
  readonly outlet?: Outlet;
  readonly profile: Pick<ApiIdentity, "tdh" | "rep" | "level"> &
    Partial<Pick<ApiIdentity, "chain_id">>;
  readonly observed?: {
    readonly principalId?: ChainIdentity["principalId"];
    readonly level?: ChainIdentity["level"];
    readonly rep?: ChainIdentity["rep"] | null;
  } | null;
}) {
  const locale = useBrowserLocale();
  const inlineChart = useMinWidth(768);
  const summary = inlineChart ? undefined : compactHeader;
  const { level, tdh, rep } = profile;
  // The profile supplies the displayed level. A conflicting observation
  // invalidates progress even if both totals land in the same interval.
  const exact =
    Number.isSafeInteger(tdh) &&
    tdh >= 0 &&
    Number.isSafeInteger(rep) &&
    Number.isSafeInteger(tdh + rep) &&
    (!observed ||
      ((!profile.chain_id ||
        profile.chain_id.toLowerCase() ===
          observed.principalId?.toLowerCase()) &&
        (!observed.level || observed.level.level === level) &&
        (observed.level?.tdh === undefined ||
          observed.level.tdh === String(tdh)) &&
        (observed.rep === undefined || observed.rep?.total === String(rep))));
  const score = tdh + rep;
  if (!Number.isSafeInteger(level) || level < 0) return null;
  const range = exact ? levelWindow(level, score) : null;
  const coherent =
    exact &&
    (range !== null ||
      (level === 0 && score < 0) ||
      (level === lastExactLevel && score >= threshold(lastExactLevel)!));
  const progress = coherent ? levelProgress(locale, level, score, range) : null;
  const title = t(locale, "identityPage.ring.captionLevel", {
    level: formatInteger(locale, level),
  });
  const total = coherent && (
    <span className="tw-ms-auto tw-whitespace-nowrap tw-text-end tw-text-[13px] tw-font-normal tw-leading-5 tw-text-iron-400">
      {tRich(locale, "identityPage.scale.desktopScore", {
        score: (
          <bdi key="score" className="tw-font-medium tw-text-iron-50">
            {formatNumber(locale, score)}
          </bdi>
        ),
      })}
    </span>
  );
  const shares = coherent ? composition(tdh, rep) : null;
  const split = coherent && (
    <ProfileScoreSplit
      tdh={tdh}
      rep={rep}
      split={shares}
      progress={level === lastExactLevel ? 1 : progress?.chart?.fraction}
      handle={compactHeader?.handle}
    />
  );
  const chart =
    coherent && progress?.chart
      ? {
          level,
          score,
          share: shares?.fraction ?? null,
          progress: progress.chart.fraction,
        }
      : null;
  const details = (
    <>
      {split}
      {progress?.chart ? (
        <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-x-3 tw-text-[13px] tw-font-normal tw-proportional-nums tw-leading-5 tw-text-iron-400 max-[390px]:tw-tracking-tight max-[379px]:tw-text-[12px]">
          <div className="tw-flex tw-max-w-[50%] [&>button]:tw-text-start [&>button]:tw-text-[length:inherit] [&>button]:tw-proportional-nums [&>button]:tw-leading-5">
            {progress.chart.tooltip}
          </div>
          <span className="tw-min-w-0 tw-text-balance tw-text-end">
            {progress.gap}
          </span>
        </div>
      ) : (
        progress && (
          <div className="tw-mt-3 tw-text-[13px] tw-text-iron-400">
            {progress.gap}
          </div>
        )
      )}
    </>
  );
  if (summary && chart) {
    return (
      <ProfileLevelSummary
        key={level}
        chart={chart}
        title={title}
        total={total}
      >
        {details}
      </ProfileLevelSummary>
    );
  }
  const heading = (
    <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3">
      <strong className="tw-text-xl tw-font-semibold tw-leading-6 tw-tracking-tight tw-text-iron-50 md:tw-text-2xl md:tw-leading-7">
        {title}
      </strong>
      {total}
    </div>
  );
  return (
    <div
      className={
        summary
          ? "tw-mt-[21px] tw-rounded-xl tw-bg-iron-950 tw-p-4 tw-text-[13px] tw-proportional-nums tw-leading-[21px] tw-text-iron-400 [overflow-wrap:anywhere]"
          : "tw-mt-[21px] tw-w-full tw-min-w-0 tw-proportional-nums tw-text-iron-50 tw-@container [overflow-wrap:anywhere] max-md:tw-rounded-xl max-md:tw-bg-iron-950 max-md:tw-p-4 max-md:tw-text-[13px] max-md:tw-text-iron-400 min-[1100px]:tw-mt-[27px]"
      }
      data-profile-level=""
    >
      {heading}
      {details}
      {/* Before hydration, reserve the phone action row instead of showing
          the desktop chart above the one-time welcome scroll target. */}
      {chart && (
        <div className="tw-invisible tw-h-11 tw-overflow-hidden md:tw-visible md:tw-contents">
          <LevelRuler key={level} {...chart} outlet={outlet} />
        </div>
      )}
    </div>
  );
}
