import ProfileAscent from "./ProfileAscent";
import ProfileScoreSplit from "./ProfileScoreSplit";
import { composition } from "./profileChartModel";
import { useId, useState, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber, formatPercent } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelWindow, levelCost, threshold } from "./profileLevelRange";
import ProfileLevelExplorer from "./ProfileLevelExplorer";
import ProfileLevelTooltip from "./ProfileLevelTooltip";

type Outlet = RefObject<HTMLDivElement | null>;
type Selection = {
  readonly sequence: number;
  readonly pick: number;
  readonly source: HTMLButtonElement;
  readonly host: HTMLDivElement | null;
};

function StepInsight({
  level,
  onOpen,
}: {
  readonly level: number;
  readonly onOpen?: (button: HTMLButtonElement, pick: number) => void;
}) {
  const locale = useBrowserLocale();
  const [hint, setHint] = useState(false);
  const fmt = (n: number) => formatInteger(locale, n);
  const current = levelCost(level);
  const prior = levelCost(level - 1);
  const next = levelCost(level + 1);
  if (level === 0) return null;
  const rose = level <= 101 && level > 1 && current > prior;
  function insight() {
    if (level > 101)
      return t(locale, "identityPage.scale.growth", {
        rate: formatPercent(locale, (next - current) / current, 1),
      });
    if (rose)
      return t(locale, "identityPage.scale.rose", {
        before: fmt(prior),
        after: fmt(current),
      });
    if (current === next)
      return t(locale, "identityPage.scale.equal", { count: fmt(current) });
    return t(locale, "identityPage.scale.rises", {
      before: fmt(current),
      after: fmt(next),
    });
  }
  const text = insight();
  if (!onOpen) {
    const middle = rose ? level - 1 : level;
    return (
      <p className="tw-mb-0 tw-mt-2 tw-hidden tw-flex-wrap tw-gap-x-3 tw-text-xs tw-leading-5 tw-text-iron-200 lg:tw-flex">
        <bdi dir="ltr" className="tw-text-iron-300">
          {t(locale, "identityPage.scale.pair", {
            start: fmt(middle - 1),
            end: t(locale, "identityPage.scale.pair", {
              start: fmt(middle),
              end: fmt(middle + 1),
            }),
          })}
        </bdi>
        <span>{text}</span>
      </p>
    );
  }
  const label = t(locale, "identityPage.scale.step", {
    start: fmt(level - 1),
    end: fmt(level),
    count: fmt(current),
  });
  return (
    <button
      type="button"
      aria-label={t(locale, "identityPage.scale.insight", {
        insight: text,
        step: label,
      })}
      onFocus={() => setHint(true)}
      onBlur={() => setHint(false)}
      onMouseEnter={() => setHint(true)}
      onMouseLeave={() => setHint(false)}
      onClick={(e) => onOpen(e.currentTarget, level)}
      className="tw-block tw-min-h-7 tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-xs tw-text-iron-200 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300"
    >
      {hint ? label : text}
    </button>
  );
}

function LevelRuler({
  share,
  level,
  score,
  outlet,
  desktopLayout,
}: {
  readonly level: number;
  readonly score: number;
  readonly share: number | null;
  readonly outlet: Outlet | undefined;
  readonly desktopLayout: boolean;
}) {
  const locale = useBrowserLocale();
  const [selection, setSelection] = useState<Selection | null>(null);
  const id = useId();
  const sequence = useRef(0);
  const range = levelWindow(level, score);
  if (!range) {
    const debt = threshold(1)! - score;
    if (level !== 0 || score >= 0 || !Number.isSafeInteger(debt)) return null;
    return (
      <span className="tw-col-span-full tw-text-sm tw-text-iron-100">
        {t(locale, "identityPage.scale.gap", {
          count: formatInteger(locale, debt),
          level: formatInteger(locale, 1),
        })}
      </span>
    );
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
  // Some translations of the gap explicitly say "remaining". The percentage
  // is earned, so use the chart's directional pair outside English.
  const compactProgress =
    locale === "en-US" || locale === "en-GB"
      ? t(locale, "identityPage.scale.gap", {
          count: percent,
          level: nextLevel,
        }).replace(
          t(locale, "identityPage.ring.captionLevel", { level: nextLevel }),
          nextLevel
        )
      : t(locale, "identityPage.scale.pair", {
          start: percent,
          end: nextLevel,
        });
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
      insight={desktopLayout && <StepInsight level={level} />}
      onClose={close}
    />
  );
  const gap = t(locale, "identityPage.scale.gap", {
    count: fmt(range.needed),
    level: nextLevel,
  });
  return (
    <>
      <div
        className={
          desktopLayout
            ? "tw-contents lg:tw-col-span-full lg:tw-block lg:tw-min-w-0"
            : "tw-contents"
        }
      >
        <ProfileAscent
          desktopLayout={desktopLayout}
          level={level}
          score={score}
          gap={gap}
          share={share}
          expanded={selection !== null}
          panel={id}
          onOpen={open}
        />
      </div>
      <div
        className={`tw-mt-1 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-2 tw-text-xs ${desktopLayout ? "lg:tw-contents" : ""}`}
      >
        <span
          className={`tw-text-iron-200 ${desktopLayout ? "lg:tw-col-start-2 lg:tw-row-start-1" : ""}`}
        >
          {desktopLayout && (
            <ProfileLevelTooltip content={progress} place="bottom">
              {compactProgress}
            </ProfileLevelTooltip>
          )}
          <span className={desktopLayout ? "lg:tw-hidden" : ""}>
            {progress}
          </span>
        </span>
        <button
          className={`tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-font-medium tw-text-primary-300 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300 ${desktopLayout ? "lg:tw-col-start-3 lg:tw-row-start-4 lg:tw-mt-1 lg:tw-justify-self-end" : ""}`}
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
              ? "identityPage.scale.close"
              : "identityPage.scale.explore"
          )}
          <span aria-hidden="true">{selection ? " ↑" : " ↓"}</span>
        </button>
      </div>
      <div
        className={desktopLayout ? "tw-contents lg:tw-hidden" : "tw-contents"}
      >
        <StepInsight level={level} onOpen={open} />
      </div>
      {selection?.host ? createPortal(explorer, selection.host) : explorer}
    </>
  );
}

function includesScore(level: number, score: number) {
  if (level === 0) return score < threshold(1)!;
  if (level === 602) return score >= threshold(602)!;
  return levelWindow(level, score) !== null;
}

export default function ProfileLevelScale({
  profile,
  observed,
  outlet,
  desktopLayout = false,
}: {
  readonly desktopLayout?: boolean;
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
  const coherent = exact && includesScore(level, score);
  if (!Number.isSafeInteger(level) || level < 0) return null;
  return (
    <div
      className={`tw-mb-4 tw-w-full tw-min-w-0 tw-tabular-nums tw-text-iron-50 [overflow-wrap:anywhere] lg:tw-col-start-2 lg:tw-row-span-3 lg:tw-row-start-2 lg:tw-mb-0 lg:tw-self-start lg:tw-justify-self-end ${desktopLayout ? "lg:tw-grid lg:tw-grid-cols-[auto_minmax(0,1fr)_auto] lg:tw-items-baseline lg:tw-gap-x-3 lg:tw-pt-4" : "lg:tw-pt-2"}`}
      data-profile-level=""
    >
      <div
        className={`tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3 ${desktopLayout ? "lg:tw-contents" : ""}`}
      >
        <strong className="tw-text-xl">
          {t(locale, "identityPage.ring.captionLevel", {
            level: formatInteger(locale, level),
          })}
        </strong>
        {coherent && (
          <span
            className={`tw-text-xs ${desktopLayout ? "lg:tw-col-start-3 lg:tw-row-start-1 lg:tw-justify-self-end" : ""}`}
          >
            {t(locale, "identityPage.scale.score", {
              score: formatNumber(locale, score),
            })}
          </span>
        )}
      </div>
      {coherent && (
        <>
          <ProfileScoreSplit tdh={tdh} rep={rep} />
          <LevelRuler
            key={level}
            desktopLayout={desktopLayout}
            level={level}
            score={score}
            outlet={outlet}
            share={composition(tdh, rep)?.fraction ?? null}
          />
        </>
      )}
    </div>
  );
}
