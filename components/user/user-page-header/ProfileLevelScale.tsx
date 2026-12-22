import ProfileAscent from "./ProfileAscent";
import ProfileScoreSplit from "./ProfileScoreSplit";
import { composition } from "./profileChartModel";
import { useId, useState, useRef, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber, formatPercent } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelWindow, threshold } from "./profileLevelRange";
import ProfileLevelExplorer from "./ProfileLevelExplorer";
import ProfileLevelTooltip from "./ProfileLevelTooltip";
import { levelPoints } from "./user-page-header.messages";

type Outlet = RefObject<HTMLDivElement | null>;
type Selection = {
  readonly sequence: number;
  readonly pick: number;
  readonly source: HTMLButtonElement;
  readonly host: HTMLDivElement | null;
};

function LevelRuler({
  share,
  level,
  score,
  outlet,
}: {
  readonly level: number;
  readonly score: number;
  readonly share: number | null;
  readonly outlet: Outlet | undefined;
}) {
  const locale = useBrowserLocale();
  const [selection, setSelection] = useState<Selection | null>(null);
  const id = useId();
  const sequence = useRef(0);
  const range = levelWindow(level, score);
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
    return (
      <span className="tw-col-span-full tw-text-sm tw-text-iron-100">
        {gapToNext(debt)}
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
        level={level}
        score={score}
        gap={gapToNext(range.needed)}
        progress={
          <ProfileLevelTooltip content={progress} place="bottom">
            <span className="tw-font-medium tw-text-iron-400 tw-underline tw-decoration-iron-500 tw-decoration-dotted tw-underline-offset-4 hover:tw-text-iron-100">
              {t(locale, "identityPage.scale.progressPercent", { percent })}
            </span>
          </ProfileLevelTooltip>
        }
        share={share}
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

function includesScore(level: number, score: number) {
  if (level === 0) return score < threshold(1)!;
  if (level === 602) return score >= threshold(602)!;
  return levelWindow(level, score) !== null;
}

export default function ProfileLevelScale({
  profile,
  observed,
  outlet,
}: {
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
      className="tw-mb-4 tw-w-full tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-5 tw-tabular-nums tw-text-iron-50 tw-@container [overflow-wrap:anywhere] lg:tw-col-start-2 lg:tw-row-span-3 lg:tw-row-start-2 lg:tw-mb-0 lg:tw-self-start lg:tw-justify-self-end lg:tw-border-t-0 lg:tw-pt-4"
      data-profile-level=""
    >
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3">
        <strong className="tw-text-lg tw-tracking-tight sm:tw-text-xl lg:tw-text-2xl">
          {t(locale, "identityPage.ring.captionLevel", {
            level: formatInteger(locale, level),
          })}
        </strong>
        {coherent && (
          <span className="tw-ms-auto tw-text-[13px] tw-font-medium tw-text-iron-300">
            {tRich(locale, "identityPage.scale.desktopScore", {
              score: (
                <bdi
                  key="score"
                  className="tw-text-sm tw-font-semibold tw-text-iron-50"
                >
                  {formatNumber(locale, score)}
                </bdi>
              ),
            })}
          </span>
        )}
      </div>
      {coherent && (
        <>
          <ProfileScoreSplit tdh={tdh} rep={rep} />
          <LevelRuler
            key={level}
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
