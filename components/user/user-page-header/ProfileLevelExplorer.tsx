import { useState, type ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelCost, threshold } from "./profileLevelRange";

const link =
  "tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-font-medium tw-text-primary-300 hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-primary-300";
const move =
  "tw-size-9 tw-shrink-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-400 tw-bg-transparent tw-p-0 tw-text-lg tw-text-primary-300 hover:tw-bg-iron-900 focus-visible:tw-outline focus-visible:tw-outline-primary-300 disabled:tw-cursor-default disabled:tw-opacity-50";

function focusPicker(input: HTMLInputElement | null) {
  input?.focus();
}

function StepList({
  level,
  center,
  pick,
  onPick,
}: {
  readonly level: number;
  readonly center: number;
  readonly pick: number;
  readonly onPick: (n: number) => void;
}) {
  const locale = useBrowserLocale();
  const first = Math.max(1, Math.min(598, center - 2));
  const nearby = Array.from({ length: 5 }, (_, i) => first + i);
  const max = Math.max(...nearby.map(levelCost));
  // A full 15-digit step must remain legible, even on a small phone.
  const stack =
    formatNumber(locale, max, { signDisplay: "always" }).length > 10;
  const layout = stack
    ? "tw-grid-cols-[4.25rem_minmax(0,1fr)] sm:tw-grid-cols-[5rem_minmax(0,1fr)]"
    : "tw-grid-cols-[4.25rem_minmax(0,1fr)_5rem] sm:tw-grid-cols-[5rem_minmax(0,1fr)_6rem]";
  const fmt = (n: number) => formatInteger(locale, n);
  return (
    <>
      <div className="tw-flex tw-min-h-8 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-2">
        <strong>{t(locale, "identityPage.scale.steps")}</strong>
        <span className="tw-text-xs tw-text-iron-300">
          {t(locale, "identityPage.scale.units")}
        </span>
      </div>
      <div
        className="tw-mt-2 tw-grid tw-gap-1"
        aria-label={t(locale, "identityPage.scale.bars")}
        role="group"
      >
        {nearby.map((to) => {
          const count = levelCost(to);
          const current = to === level + 1;
          const color = to <= level ? "tw-bg-primary-300" : "tw-bg-iron-400";
          const label = t(locale, "identityPage.scale.step", {
            start: fmt(to - 1),
            end: fmt(to),
            count: fmt(count),
          });
          return (
            <button
              key={to}
              type="button"
              aria-label={label}
              aria-current={current ? "step" : undefined}
              aria-pressed={pick === to}
              onClick={() => onPick(to)}
              className={
                "tw-grid tw-min-h-9 tw-w-full tw-min-w-0 tw-items-center tw-gap-1 tw-rounded tw-border-0 tw-px-1 tw-py-1 tw-text-left tw-text-xs hover:tw-bg-iron-900 focus-visible:tw-z-10 focus-visible:tw-outline focus-visible:tw-outline-primary-300 sm:tw-gap-2 " +
                layout +
                " " +
                (pick === to
                  ? "tw-bg-iron-900 tw-ring-1 tw-ring-inset tw-ring-primary-300 "
                  : "tw-bg-transparent ") +
                (current
                  ? "tw-font-semibold tw-text-emerald-400"
                  : "tw-text-iron-100")
              }
            >
              <span
                className={
                  current ? "tw-underline tw-underline-offset-4" : undefined
                }
                dir="ltr"
              >
                {t(locale, "identityPage.scale.pair", {
                  start: fmt(to - 1),
                  end: fmt(to),
                })}
              </span>
              <span
                aria-hidden="true"
                style={{ width: (count * 100) / max + "%" }}
                className={
                  "tw-block tw-h-2.5 tw-rounded-sm " +
                  (current ? "tw-bg-emerald-400" : color)
                }
              />
              <span
                className={
                  "tw-min-w-0 tw-text-right [overflow-wrap:anywhere] " +
                  (stack ? "tw-col-span-2" : "")
                }
              >
                {formatNumber(locale, count, { signDisplay: "always" })}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

export default function ProfileLevelExplorer({
  id,
  level,
  score,
  initial,
  insight,
  onClose,
}: {
  readonly id: string;
  readonly level: number;
  readonly score: number;
  readonly initial: number;
  readonly insight?: ReactNode;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const [pick, setPick] = useState(initial);
  const [center, setCenter] = useState(initial);
  const [sliding, setSliding] = useState(false);
  const target = threshold(pick)!;
  const distance = score - target;
  const label = t(locale, "identityPage.scale.detail", {
    level: formatInteger(locale, pick),
    score: formatInteger(locale, target),
  });
  const distanceLabel =
    distance < 0 ? "identityPage.scale.below" : "identityPage.scale.above";
  function choose(n: number) {
    if (n < 1 || n > 602) return;
    setPick(n);
    setCenter(n);
  }
  return (
    <div
      role="group"
      aria-label={t(locale, "identityPage.scale.explore")}
      id={id}
      data-level-explorer=""
      className="tw-mt-4 tw-grid tw-min-w-0 tw-grid-cols-1 tw-gap-4 tw-border-x-0 tw-border-y tw-border-solid tw-border-iron-800 tw-py-4 tw-text-sm tw-tabular-nums tw-text-iron-50 [overflow-wrap:anywhere] lg:tw-grid-cols-2 lg:tw-gap-10"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="tw-min-w-0">
        <StepList level={level} center={center} pick={pick} onPick={setPick} />
        {insight}
      </div>
      <div className="tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-3 lg:tw-border-l lg:tw-border-t-0 lg:tw-pl-10 lg:tw-pt-0">
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-2">
          <strong>{t(locale, "identityPage.scale.thresholds")}</strong>
          <button
            className={link}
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
          <strong className="tw-block sm:tw-text-base">
            {t(locale, "identityPage.scale.threshold", {
              level: formatInteger(locale, pick),
              score: formatInteger(locale, target),
            })}
          </strong>
          <div className="tw-mt-1 tw-flex tw-flex-wrap tw-gap-x-3 tw-text-xs tw-leading-5 tw-text-iron-200">
            <span>
              {t(locale, "identityPage.scale.cost", {
                count: formatInteger(locale, levelCost(pick)),
                level: formatInteger(locale, pick - 1),
              })}
            </span>
            <span>
              {distance === 0
                ? t(locale, "identityPage.scale.matched")
                : t(locale, distanceLabel, {
                    count: formatNumber(locale, Math.abs(distance)),
                  })}
            </span>
          </div>
        </div>
        <div className="tw-my-3 tw-flex tw-items-center tw-gap-3">
          <button
            className={move}
            type="button"
            aria-label={t(locale, "identityPage.scale.previous")}
            disabled={pick === 1}
            onClick={() => choose(pick - 1)}
          >
            −
          </button>
          <input
            ref={focusPicker}
            type="range"
            aria-label={t(locale, "identityPage.scale.select")}
            aria-valuetext={label}
            onFocus={() => setSliding(true)}
            onBlur={() => setSliding(false)}
            min={1}
            max={602}
            value={pick}
            onChange={(event) => choose(event.currentTarget.valueAsNumber)}
            className="tw-m-0 tw-h-9 tw-w-full tw-min-w-0 tw-cursor-pointer tw-accent-primary-300 focus-visible:tw-outline focus-visible:tw-outline-primary-300"
          />
          <button
            className={move}
            type="button"
            aria-label={t(locale, "identityPage.scale.next")}
            disabled={pick === 602}
            onClick={() => choose(pick + 1)}
          >
            +
          </button>
        </div>
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-300">
          {t(locale, "identityPage.scale.rule")}
        </p>
        <button
          className={link + " tw-mt-2 lg:tw-hidden"}
          type="button"
          onClick={onClose}
        >
          {t(locale, "identityPage.scale.dismiss")}
        </button>
      </div>
    </div>
  );
}
