import ProfileAscent from "./ProfileAscent";
import ProfileLevelSummary from "./ProfileLevelSummary";
import ProfileScoreSplit, { type ScoreSummary } from "./ProfileScoreSplit";
import { composition } from "./profileChartModel";
import { useId, useState, useRef, type ReactNode, type RefObject } from "react";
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
import ProfileLevelExplorer from "./ProfileLevelExplorer";
import ProfileLevelTooltip from "./ProfileLevelTooltip";
import { levelPointsKey } from "./user-page-header.messages";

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
    return tRich(locale, "identityPage.scale.gap", {
      count: tRich(locale, levelPointsKey(locale, needed), {
        count: (
          <bdi key="gap" className="tw-font-semibold tw-text-iron-50">
            {formatInteger(locale, needed)}
          </bdi>
        ),
      }),
      level: formatInteger(locale, level + 1),
    });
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
  const percent = formatPercent(locale, Math.min(0.9999, earned / step), 2);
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
  const label = t(locale, "identityPage.scale.progressPercent", { percent });
  return {
    gap: gapToNext(range.needed),
    chart: {
      label,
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
  readonly gap: ReactNode;
  readonly progress: ReactNode;
};

function LevelRuler({
  heading,
  children,
  outlet,
  ...chart
}: LevelChart & {
  readonly heading: ReactNode;
  readonly children: ReactNode;
  readonly outlet: Outlet | undefined;
}) {
  const { level, score } = chart;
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
      level={level}
      score={score}
      initial={selection.pick}
      onClose={close}
    />
  );
  return (
    <>
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-[13px]">
        {heading}
        <button
          className="tw-ms-auto tw-inline-flex tw-min-h-6 tw-items-center tw-gap-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-normal tw-leading-6 tw-text-iron-400 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-iron-200"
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
      </div>
      {children}
      <ProfileAscent
        {...chart}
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
  summary,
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
      (level === 602 && score >= threshold(602)!));
  const progress = coherent ? levelProgress(locale, level, score, range) : null;
  const title = t(locale, "identityPage.ring.captionLevel", {
    level: formatInteger(locale, level),
  });
  const total = coherent && (
    <span
      className={`tw-font-normal tw-text-iron-400 ${summary ? "tw-text-[13px]" : "tw-text-sm"}`}
    >
      {tRich(locale, "identityPage.scale.desktopScore", {
        score: (
          <bdi key="score" className="tw-font-semibold tw-text-iron-50">
            {formatNumber(locale, score)}
          </bdi>
        ),
      })}
    </span>
  );
  const chart =
    coherent && progress?.chart
      ? {
          level,
          score,
          share: composition(tdh, rep)?.fraction ?? null,
          gap: progress.gap,
          progress: progress.chart.tooltip,
        }
      : null;
  if (summary && chart && progress?.chart) {
    return (
      <ProfileLevelSummary
        key={level}
        chart={chart}
        title={title}
        total={total}
        summary={summary}
        tdh={tdh}
        rep={rep}
        percent={progress.chart.label}
      />
    );
  }
  const heading = (
    <div
      className={`tw-flex tw-min-w-0 tw-flex-wrap tw-items-baseline ${summary ? "tw-gap-x-3" : "tw-gap-x-[13px]"}`}
    >
      <strong
        className={`${summary ? "tw-text-lg" : "tw-text-xl tw-leading-6"} tw-font-semibold tw-tracking-tight tw-text-iron-50`}
      >
        {title}
      </strong>
      {total}
    </div>
  );
  const split = coherent && (
    <ProfileScoreSplit tdh={tdh} rep={rep} summary={summary} />
  );
  return (
    <div
      className={
        summary
          ? "tw-mt-[21px] tw-rounded-xl tw-bg-iron-950 tw-p-[13px] tw-text-[13px] tw-tabular-nums tw-leading-[21px] tw-text-iron-400 [overflow-wrap:anywhere]"
          : "tw-mt-[21px] tw-w-full tw-min-w-0 tw-tabular-nums tw-text-iron-50 tw-@container [overflow-wrap:anywhere] min-[1100px]:tw-mt-[30px]"
      }
      data-profile-level=""
    >
      {chart ? (
        <LevelRuler key={level} {...chart} outlet={outlet} heading={heading}>
          {split}
        </LevelRuler>
      ) : (
        <>
          {heading}
          {split}
          {progress && (
            <span className="tw-text-sm tw-text-iron-400">{progress.gap}</span>
          )}
        </>
      )}
    </div>
  );
}
