import { useRef, useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { levelCost, threshold } from "./profileLevelRange";
import { count, firstLevel, lastExactLevel } from "./profileChartModel";
import { ProfileLevelPlot } from "./ProfileLevelPlot";

const control =
  "tw-min-h-9 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-xs tw-font-semibold tw-text-iron-100 hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-primary-300 disabled:tw-opacity-50";

export default function ProfileAscent({
  level,
  score,
  share,
  gap,
  onOpen,
  expanded,
  panel,
}: {
  readonly level: number;
  readonly score: number;
  readonly share: number | null;
  readonly gap: string;
  readonly onOpen: (source: HTMLButtonElement, pick: number) => void;
  readonly expanded: boolean;
  readonly panel: string;
}) {
  const locale = useBrowserLocale();
  const initial = { first: firstLevel(level), pick: level + 1 };
  const [{ first, pick }, setTarget] = useState(initial);
  const resetFocus = useRef<HTMLButtonElement>(null);
  const [total, setTotal] = useState(false);
  function choose(next: number) {
    if (!Number.isInteger(next) || next < 1 || next > lastExactLevel) return;
    const inside = next >= first && next < first + count;
    setTarget({ pick: next, first: inside ? first : firstLevel(next) });
  }
  const fmt = (n: number) => formatInteger(locale, n);
  const amount = levelCost(pick);
  const target = fmt(threshold(pick)!);
  const step = t(locale, "identityPage.scale.step", {
    start: fmt(pick - 1),
    end: fmt(pick),
    count: fmt(amount),
  });
  const interval = t(locale, "identityPage.scale.interval", {
    cost: step,
    start: fmt(threshold(pick - 1)!),
    end: target,
  });
  const move = (forward: boolean) => (
    <button
      type="button"
      className={control + " tw-min-w-9 tw-shrink-0"}
      aria-label={t(
        locale,
        forward ? "identityPage.scale.forward" : "identityPage.scale.backward"
      )}
      disabled={forward ? pick === lastExactLevel : pick === 1}
      onClick={() => choose(pick + (forward ? 1 : -1))}
    >
      <span
        aria-hidden="true"
        className="tw-inline-block tw-text-lg rtl:tw-rotate-180"
      >
        {forward ? "›" : "‹"}
      </span>
    </button>
  );
  return (
    <>
      <div className="tw-mt-2 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-2 tw-text-sm tw-font-semibold">
        <span className="tw-text-[#72ecd2]">{gap}</span>
        <div
          role="group"
          aria-label={t(locale, "identityPage.scale.view")}
          className="tw-flex tw-rounded-lg tw-bg-iron-900 tw-p-0.5"
        >
          {[false, true].map((cumulative) => (
            <button
              key={String(cumulative)}
              ref={cumulative ? undefined : resetFocus}
              type="button"
              aria-pressed={cumulative === total}
              onClick={() => setTotal(cumulative)}
              className={
                control +
                " aria-pressed:tw-bg-iron-700 aria-pressed:tw-text-white"
              }
            >
              {t(
                locale,
                cumulative
                  ? "identityPage.scale.total"
                  : "identityPage.scale.per"
              )}
            </button>
          ))}
        </div>
      </div>
      <ProfileLevelPlot
        current={level}
        score={score}
        pick={pick}
        first={first}
        total={total}
        share={share}
        onPick={choose}
        valueText={interval}
      />
      <div className="tw-flex tw-items-center tw-gap-x-1 tw-border-x-0 tw-border-y tw-border-solid tw-border-iron-800 tw-py-1">
        {move(false)}
        <button
          type="button"
          className={control + " tw-min-w-0 tw-flex-1 tw-px-0"}
          aria-controls={expanded ? panel : undefined}
          aria-expanded={expanded}
          aria-describedby={`${panel}-interval`}
          onClick={(event) => onOpen(event.currentTarget, pick)}
        >
          <span className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-1">
            <bdi>
              {t(locale, "identityPage.scale.transition", {
                start: fmt(pick - 1),
                end: fmt(pick),
              })}
            </bdi>
            <span>
              {tRich(locale, "identityPage.scale.stepSummary", {
                cost: (
                  <bdi key="cost">
                    {formatNumber(locale, amount, { signDisplay: "always" })}
                  </bdi>
                ),
                threshold: <bdi key="threshold">{target}</bdi>,
              })}
            </span>
          </span>
        </button>
        <span hidden id={`${panel}-interval`}>
          {interval}
        </span>
        {move(true)}
      </div>
      {(total || pick !== level + 1 || first !== initial.first) && (
        <button
          type="button"
          className={control}
          onClick={() => {
            setTarget(initial);
            setTotal(false);
            resetFocus.current?.focus({ preventScroll: true });
          }}
        >
          {t(locale, "identityPage.scale.home", { level: fmt(level) })}
        </button>
      )}
    </>
  );
}
