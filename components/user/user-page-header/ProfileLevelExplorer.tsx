import { useState, type CSSProperties, type ReactNode } from "react";
import type { LevelChart } from "./ProfileLevelScale";
import {
  ArrowPathIcon,
  ChevronDownIcon,
  InformationCircleIcon,
} from "@heroicons/react/24/outline";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelCost, threshold } from "./profileLevelRange";
import { lastExactLevel } from "./profileChartModel";
import ProfileLevelSteps from "./ProfileLevelSteps";
import styles from "./ProfileLevelSteps.module.css";

const link =
  "tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-normal tw-text-iron-400 hover:tw-underline touch-only:tw-min-h-11 focus-visible:tw-outline focus-visible:tw-outline-primary-300";
const move =
  "tw-size-9 tw-shrink-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 touch-only:tw-size-11 tw-bg-transparent tw-p-0 tw-text-lg tw-text-iron-200 hover:tw-bg-iron-900 focus-visible:tw-outline focus-visible:tw-outline-primary-300 disabled:tw-cursor-default disabled:tw-opacity-50";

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
          className="tw-inline-block tw-max-w-full tw-text-sm tw-font-semibold tw-tracking-normal tw-text-iron-50"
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
    <details className="tw-group tw-min-w-0 tw-text-[13px] tw-leading-5 tw-text-iron-400">
      <summary className="tw-inline-flex tw-min-h-8 tw-cursor-pointer tw-list-none tw-items-center tw-gap-2 tw-font-normal tw-text-iron-400 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300 touch-only:tw-min-h-11 [&::-webkit-details-marker]:tw-hidden">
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

function LevelPicker({
  pick,
  onChange,
  onSliding,
  inSheet = false,
}: {
  readonly pick: number;
  readonly onChange: (level: number) => void;
  readonly onSliding: (sliding: boolean) => void;
  readonly inSheet?: boolean;
}) {
  const locale = useBrowserLocale();
  const label = t(locale, "identityPage.scale.detail", {
    level: formatInteger(locale, pick),
    score: formatInteger(locale, threshold(pick)),
  });
  function step(next: number, button: HTMLButtonElement) {
    if (!inSheet) button.focus({ preventScroll: true });
    onChange(next);
  }
  return (
    <div className="tw-mt-4 tw-flex tw-items-center tw-gap-3 sm:tw-gap-4">
      <button
        className={move}
        type="button"
        aria-label={t(locale, "identityPage.scale.previous")}
        disabled={pick === 1}
        onClick={(event) => step(pick - 1, event.currentTarget)}
      >
        −
      </button>
      <input
        ref={inSheet ? undefined : focusPicker}
        type="range"
        style={
          {
            "--progress": `${((pick - 1) / (lastExactLevel - 1)) * 100}%`,
          } as CSSProperties
        }
        aria-label={t(locale, "identityPage.scale.select")}
        aria-valuetext={label}
        onFocus={() => onSliding(true)}
        onBlur={() => onSliding(false)}
        min={1}
        max={lastExactLevel}
        value={pick}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        className={styles["slider"]}
      />
      <button
        className={move}
        type="button"
        aria-label={t(locale, "identityPage.scale.next")}
        disabled={pick === lastExactLevel}
        onClick={(event) => step(pick + 1, event.currentTarget)}
      >
        +
      </button>
    </div>
  );
}

function LevelRules({
  pick,
  children,
}: {
  readonly pick: number;
  readonly children?: ReactNode;
}) {
  const locale = useBrowserLocale();
  return (
    <>
      <p className="tw-mb-0 tw-mt-3 tw-text-pretty tw-text-[13px] tw-leading-5 tw-text-iron-400">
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
        {children}
      </div>
    </>
  );
}

export function ProfileLevelComparison({
  level,
  score,
  pick,
  center,
  gap,
  onChoose,
  onReset,
  onPickRow,
}: Pick<LevelChart, "level" | "score" | "gap"> & {
  readonly pick: number;
  readonly center: number;
  readonly onChoose: (value: number) => void;
  readonly onReset: (() => void) | undefined;
  readonly onPickRow: (value: number) => void;
}) {
  const locale = useBrowserLocale();
  const [sliding, setSliding] = useState(false);
  const target = threshold(pick)!;
  const fmt = (n: number) => formatInteger(locale, n);
  return (
    <div
      role="group"
      aria-label={t(locale, "identityPage.scale.explore")}
      data-level-explorer=""
      className="tw-mt-3 tw-min-w-0 tw-bg-iron-950 tw-text-sm tw-tabular-nums tw-text-iron-50 [overflow-wrap:anywhere]"
    >
      <div className="tw-flex tw-min-h-9 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-1 touch-only:tw-min-h-11">
        <strong className="tw-text-base tw-font-semibold tw-tracking-tight @[20rem]:tw-text-lg">
          <bdi>
            {t(locale, "identityPage.scale.transition", {
              start: fmt(pick - 1),
              end: fmt(pick),
            })}
          </bdi>
        </strong>
        {onReset && (
          <Button variant="secondary" size="xs" onClick={onReset}>
            <ArrowPathIcon className="tw-size-3.5" aria-hidden="true" />
            {t(locale, "identityPage.scale.reset", { level: fmt(level) })}
          </Button>
        )}
      </div>
      <div
        aria-live={sliding ? "off" : "polite"}
        aria-atomic="true"
        className="tw-text-iron-400"
      >
        <div className="tw-flex tw-min-h-9 tw-items-center">
          <div className={styles["distance"]}>
            {pick === level + 1 ? (
              gap
            ) : (
              <LevelDistance distance={score - target} />
            )}
          </div>
        </div>
        <dl className="tw-m-0">
          <div className="tw-flex tw-min-h-9 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3">
            <dt className="tw-font-normal">
              {t(locale, "identityPage.scale.steps")}
            </dt>
            <dd className="tw-m-0 tw-ms-auto tw-font-semibold tw-text-iron-50">
              <bdi>
                {formatNumber(locale, levelCost(pick), {
                  signDisplay: "always",
                })}
              </bdi>
            </dd>
          </div>
          <div className="tw-flex tw-min-h-9 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3">
            <dt className="tw-font-normal">
              {t(locale, "identityPage.scale.total")}{" "}
              {t(locale, "identityPage.scale.units")}
            </dt>
            <dd className="tw-m-0 tw-ms-auto tw-font-semibold tw-text-iron-50">
              <bdi>{fmt(target)}</bdi>
            </dd>
          </div>
        </dl>
      </div>
      <LevelPicker
        pick={pick}
        onChange={onChoose}
        onSliding={setSliding}
        inSheet
      />
      <div className="tw-mt-5">
        <ProfileLevelSteps
          inSheet
          level={level}
          center={center}
          pick={pick}
          onPick={onPickRow}
        />
      </div>
      <LevelRules pick={pick} />
    </div>
  );
}

export default function ProfileLevelExplorer({
  id,
  level,
  score,
  initial,
  onClose,
}: {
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
  const target = threshold(pick)!;
  const title = t(locale, "identityPage.scale.explore");
  function choose(n: number, button?: HTMLButtonElement) {
    if (n < 1 || n > lastExactLevel) return;
    // A WebKit click can leave focus outside the panel, bypassing Escape.
    button?.focus({ preventScroll: true });
    setSelection({ pick: n, center: n });
  }
  return (
    <div
      role="group"
      aria-label={title}
      id={id}
      data-level-explorer=""
      className="tw-mb-4 tw-mt-[21px] tw-min-w-0 tw-scroll-mb-28 tw-scroll-mt-4 tw-rounded-xl tw-bg-iron-950 tw-px-6 tw-pb-4 tw-pt-[21px] tw-text-sm tw-tabular-nums tw-text-iron-50 tw-@container [overflow-wrap:anywhere] min-[1100px]:tw-mt-[34px]"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-3 @[48rem]:tw-grid-cols-2 @[48rem]:tw-gap-12 @[56rem]:tw-grid-cols-[minmax(0,1fr)_476px] @[56rem]:tw-gap-x-[89px]">
        <ProfileLevelSteps
          level={level}
          center={center}
          pick={pick}
          onPick={(to) => setSelection({ pick: to, center })}
        />
        <div className="tw-min-w-0">
          <div className="tw-flex tw-min-h-8 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3">
            <strong className="tw-text-sm tw-font-semibold tw-leading-5">
              {t(locale, "identityPage.scale.thresholds")}
            </strong>
            <button
              className={link + " touch-only:-tw-my-1.5"}
              type="button"
              onClick={(event) =>
                choose(Math.max(1, level), event.currentTarget)
              }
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
            <strong className="tw-block tw-text-balance tw-text-base tw-font-semibold tw-leading-6 tw-tracking-normal">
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
            <div className="tw-mt-2 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-4 tw-gap-y-1 tw-text-sm tw-leading-6 tw-text-iron-400">
              <span>
                {t(locale, "identityPage.scale.cost", {
                  count: formatInteger(locale, levelCost(pick)),
                  level: formatInteger(locale, pick - 1),
                })}
              </span>
              <span className="tw-font-normal">
                <LevelDistance distance={score - target} />
              </span>
            </div>
          </div>
          <LevelPicker pick={pick} onChange={choose} onSliding={setSliding} />
          <LevelRules pick={pick}>
            <button
              className={link + " lg:tw-hidden"}
              type="button"
              onClick={onClose}
            >
              {t(locale, "identityPage.scale.dismiss")}
            </button>
          </LevelRules>
        </div>
      </div>
    </div>
  );
}
