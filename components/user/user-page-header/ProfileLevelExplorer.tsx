import { useState, type CSSProperties } from "react";
import clsx from "clsx";
import {
  ChevronDownIcon,
  InformationCircleIcon,
} from "@heroicons/react/24/outline";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelCost, threshold } from "./profileLevelRange";
import { lastExactLevel } from "./profileChartModel";
import ProfileLevelSteps from "./ProfileLevelSteps";
import styles from "./ProfileLevelSteps.module.css";

const link =
  "tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-[13px] touch-only:tw-min-h-11 tw-font-medium tw-text-primary-300 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300";
const move =
  "tw-size-9 tw-shrink-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 touch-only:tw-size-11 tw-bg-transparent tw-p-0 tw-text-lg hover:tw-bg-iron-900 focus-visible:tw-outline focus-visible:tw-outline-primary-300 disabled:tw-cursor-default disabled:tw-opacity-50";

function focusPicker(input: HTMLInputElement | null) {
  if (!input) return;
  input.focus({ preventScroll: true });
  input
    .closest("[data-level-explorer]")
    ?.scrollIntoView({ block: "nearest", behavior: "instant" });
  input.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function LevelDistance({ distance }: { readonly distance: number }) {
  const locale = useBrowserLocale();
  if (distance === 0) return t(locale, "identityPage.scale.matched");
  return tRich(
    locale,
    distance < 0 ? "identityPage.scale.below" : "identityPage.scale.above",
    {
      count: (
        <strong
          key="count"
          className="tw-inline-block tw-max-w-full tw-text-[clamp(0.8125rem,7cqw,1rem)] tw-font-semibold tw-leading-none tw-tracking-tight"
        >
          {formatNumber(locale, Math.abs(distance))}
        </strong>
      ),
    }
  );
}

function LevelHelp() {
  const locale = useBrowserLocale();
  return (
    <details className="tw-group tw-min-w-0 tw-text-xs tw-leading-5 tw-text-iron-300">
      <summary className="tw-inline-flex tw-min-h-8 tw-cursor-pointer tw-list-none tw-items-center tw-gap-2 tw-font-medium tw-text-iron-400 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300 touch-only:tw-min-h-11 [&::-webkit-details-marker]:tw-hidden">
        <InformationCircleIcon aria-hidden="true" className="tw-size-4" />
        {t(locale, "identityPage.scale.comparisonHelp")}
        <ChevronDownIcon
          aria-hidden="true"
          className="tw-size-3.5 tw-stroke-2 group-open:tw-rotate-180"
        />
      </summary>
      <p className="tw-m-0 tw-max-w-prose tw-py-1.5">
        {tRich(locale, "identityPage.scale.comparisonMeasures", {
          per: (
            <strong key="per" className="tw-font-semibold tw-text-iron-50">
              {t(locale, "identityPage.scale.per")}
            </strong>
          ),
          total: (
            <strong key="total" className="tw-font-semibold tw-text-iron-50">
              {t(locale, "identityPage.scale.total")}
            </strong>
          ),
        })}
      </p>
      <p className="tw-m-0 tw-max-w-prose tw-py-1.5">
        {t(locale, "identityPage.scale.unlimited")}
      </p>
    </details>
  );
}

export default function ProfileLevelExplorer({
  id,
  level,
  score,
  initial,
  onClose,
  inSheet = false,
}: {
  readonly inSheet?: boolean;
  readonly id: string;
  readonly level: number;
  readonly score: number;
  readonly initial: number;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const [{ pick, center }, setSelection] = useState({
    pick: initial,
    center: initial,
  });
  const [sliding, setSliding] = useState(false);
  const moveClass = `${move} ${inSheet ? "tw-text-primary-300" : "tw-text-iron-200"}`;
  const target = threshold(pick)!;
  const title = t(locale, "identityPage.scale.explore");
  const label = t(locale, "identityPage.scale.detail", {
    level: formatInteger(locale, pick),
    score: formatInteger(locale, target),
  });
  function choose(n: number) {
    if (n < 1 || n > lastExactLevel) return;
    setSelection({ pick: n, center: n });
  }
  return (
    <div
      role="group"
      aria-label={title}
      id={id}
      data-level-explorer=""
      className={clsx(
        "tw-min-w-0 tw-bg-iron-950 tw-text-sm tw-tabular-nums tw-text-iron-50 tw-@container [overflow-wrap:anywhere]",
        inSheet
          ? "tw-p-4 sm:tw-p-5 lg:tw-p-6"
          : [
              styles["desktop"],
              "tw-mb-4 tw-mt-[21px] tw-scroll-mb-28 tw-scroll-mt-4 tw-rounded-xl tw-px-6 tw-pb-4 tw-pt-[21px] min-[1100px]:tw-mt-[34px]",
            ]
      )}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        className={`tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-5 @[48rem]:tw-grid-cols-2 @[48rem]:tw-gap-12 ${inSheet ? "" : "@[56rem]:tw-grid-cols-[minmax(0,1fr)_476px] @[56rem]:tw-gap-x-[89px]"}`}
      >
        <ProfileLevelSteps
          level={level}
          center={center}
          pick={pick}
          onPick={(to) => setSelection({ pick: to, center })}
        />
        <div className="tw-min-w-0">
          <div className="tw-flex tw-min-h-8 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3">
            <strong
              className={
                inSheet
                  ? "tw-text-[15px] tw-font-semibold"
                  : "tw-text-sm tw-font-semibold tw-leading-5"
              }
            >
              {t(locale, "identityPage.scale.thresholds")}
            </strong>
            <button
              className={
                inSheet
                  ? link
                  : "tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-normal tw-text-iron-400 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300"
              }
              type="button"
              onClick={() => choose(Math.max(1, level))}
            >
              {t(locale, "identityPage.scale.reset", {
                level: formatInteger(locale, Math.max(1, level)),
              })}
            </button>
          </div>
          <div
            aria-live={sliding ? "off" : "polite"}
            aria-atomic="true"
            className="tw-mt-3"
          >
            <strong
              className={`tw-block tw-text-balance tw-font-semibold ${inSheet ? "tw-text-lg tw-tracking-tight" : "tw-text-base tw-leading-6 tw-tracking-normal"}`}
            >
              {tRich(locale, "identityPage.scale.threshold", {
                level: formatInteger(locale, pick),
                score: (
                  <bdi
                    key="score"
                    dir="ltr"
                    className="tw-inline-block tw-max-w-full tw-leading-tight"
                  >
                    {formatInteger(locale, target)}
                  </bdi>
                ),
              })}
            </strong>
            <div
              className={`tw-mt-2 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-4 tw-gap-y-1 tw-leading-6 ${inSheet ? "tw-text-[13px] tw-text-iron-300" : "tw-text-sm tw-text-iron-400"}`}
            >
              <span>
                {t(locale, "identityPage.scale.cost", {
                  count: formatInteger(locale, levelCost(pick)),
                  level: formatInteger(locale, pick - 1),
                })}
              </span>
              <span
                className={
                  inSheet
                    ? "tw-font-medium tw-text-emerald-400"
                    : "tw-font-normal [&>strong]:tw-text-sm [&>strong]:tw-tracking-normal [&>strong]:tw-text-iron-50"
                }
              >
                <LevelDistance distance={score - target} />
              </span>
            </div>
          </div>
          <div className="tw-mt-4 tw-flex tw-items-center tw-gap-3 sm:tw-gap-4">
            <button
              className={moveClass}
              type="button"
              aria-label={t(locale, "identityPage.scale.previous")}
              disabled={pick === 1}
              onClick={() => choose(pick - 1)}
            >
              −
            </button>
            <input
              ref={inSheet ? undefined : focusPicker}
              type="range"
              style={
                inSheet
                  ? undefined
                  : ({
                      "--progress": `${((pick - 1) / (lastExactLevel - 1)) * 100}%`,
                    } as CSSProperties)
              }
              aria-label={t(locale, "identityPage.scale.select")}
              aria-valuetext={label}
              onFocus={() => setSliding(true)}
              onBlur={() => setSliding(false)}
              min={1}
              max={lastExactLevel}
              value={pick}
              onChange={(event) => choose(event.currentTarget.valueAsNumber)}
              className="tw-m-0 tw-h-9 tw-w-full tw-min-w-0 tw-cursor-pointer tw-scroll-my-4 tw-accent-primary-300 focus-visible:tw-outline focus-visible:tw-outline-primary-300 touch-only:tw-h-11"
            />
            <button
              className={moveClass}
              type="button"
              aria-label={t(locale, "identityPage.scale.next")}
              disabled={pick === lastExactLevel}
              onClick={() => choose(pick + 1)}
            >
              +
            </button>
          </div>

          <p
            className={`tw-mb-0 tw-mt-3 tw-leading-5 ${inSheet ? "tw-text-xs tw-text-iron-300" : "tw-text-[13px] tw-text-iron-400"}`}
          >
            {t(locale, "identityPage.scale.rule")}
            {pick === lastExactLevel && (
              <>
                {" "}
                {t(locale, "identityPage.scale.precisionLimit", {
                  level: formatInteger(locale, lastExactLevel),
                })}
              </>
            )}
          </p>
          <div className="tw-mt-1 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-4">
            <LevelHelp />
            <button
              className={link + " lg:tw-hidden"}
              type="button"
              onClick={onClose}
            >
              {t(locale, "identityPage.scale.dismiss")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
