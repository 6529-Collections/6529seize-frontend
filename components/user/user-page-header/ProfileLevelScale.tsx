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
import { levelPoints, levelPointsKey } from "./user-page-header.messages";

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
    const count = formatInteger(locale, needed);
    return t(locale, "identityPage.scale.gap", {
      count: levelPoints(locale, needed, count),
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
      points: tRich(locale, "identityPage.scale.gap", {
        count: tRich(locale, levelPointsKey(locale, range.needed), {
          count: (
            <bdi key="gap" className="tw-font-semibold tw-text-iron-50">
              {fmt(range.needed)}
            </bdi>
          ),
        }),
        level: nextLevel,
      }),
      tooltip: (
        <ProfileLevelTooltip content={progress} place="bottom">
          <span className="tw-font-medium tw-text-iron-400 tw-underline tw-decoration-iron-500 tw-decoration-dotted tw-underline-offset-4 hover:tw-text-iron-100">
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
  readonly gap: string;
  readonly progress: ReactNode;
};

function LevelRuler({
  outlet,
  ...chart
}: LevelChart & { readonly outlet: Outlet | undefined }) {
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
      <ProfileAscent
        {...chart}
        expanded={selection !== null}
        panel={id}
        onOpen={open}
      />
      <div className="tw-mt-2 tw-flex tw-justify-end tw-text-[13px]">
        <button
          className="tw-inline-flex tw-min-h-8 tw-items-center tw-gap-2 tw-border-0 tw-bg-transparent tw-p-0 tw-font-medium tw-text-primary-300 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300"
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
      className={
        summary
          ? "tw-text-[13px] tw-text-iron-400"
          : "tw-ms-auto tw-text-[13px] tw-font-medium tw-text-iron-300"
      }
    >
      {tRich(locale, "identityPage.scale.desktopScore", {
        score: (
          <bdi
            key="score"
            className={
              summary
                ? "tw-font-semibold tw-text-iron-50"
                : "tw-text-sm tw-font-semibold tw-text-iron-50"
            }
          >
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
        points={progress.chart.points}
      />
    );
  }
  return (
    <div
      className={
        summary
          ? "tw-mt-[21px] tw-rounded-xl tw-bg-iron-950 tw-p-[13px] tw-text-[13px] tw-tabular-nums tw-leading-[21px] tw-text-iron-400 [overflow-wrap:anywhere]"
          : "tw-mb-4 tw-w-full tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-5 tw-tabular-nums tw-text-iron-50 tw-@container [overflow-wrap:anywhere] lg:tw-col-start-2 lg:tw-row-span-3 lg:tw-row-start-2 lg:tw-mb-0 lg:tw-self-start lg:tw-justify-self-end lg:tw-border-t-0 lg:tw-pt-4"
      }
      data-profile-level=""
    >
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3">
        <strong
          className={
            summary
              ? "tw-text-lg tw-tracking-tight tw-text-iron-50"
              : "tw-text-lg tw-tracking-tight sm:tw-text-xl lg:tw-text-2xl"
          }
        >
          {title}
        </strong>
        {total}
      </div>
      {coherent && (
        <>
          <ProfileScoreSplit tdh={tdh} rep={rep} summary={summary} />
          {chart && <LevelRuler key={level} {...chart} outlet={outlet} />}
          {progress && !progress.chart && (
            <span className="tw-col-span-full tw-text-sm tw-text-iron-100">
              {progress.gap}
            </span>
          )}
        </>
      )}
    </div>
  );
}
