import { useId } from "react";
import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { buildTooltipId } from "@/helpers/tooltip.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber, formatPercent } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { lastExactLevel } from "./profileChartModel";
import { levelCost } from "./profileLevelRange";
import ProfileHeaderTooltipContent from "./ProfileHeaderTooltipContent";
import styles from "./ProfileLevelSteps.module.css";

function stepInsight(locale: MessageLocale, level: number) {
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

  const middle = rose ? level - 1 : level;
  const steps = t(locale, "identityPage.scale.pair", {
    start: fmt(middle - 1),
    end: t(locale, "identityPage.scale.pair", {
      start: fmt(middle),
      end: fmt(middle + 1),
    }),
  });
  return { middle, steps, message: insight() };
}

function barColor(to: number, level: number, pick: number) {
  if (to === level + 1) return "tw-bg-emerald-400";
  if (to === pick) return "tw-bg-iron-200";
  return to <= level ? "tw-bg-primary-300" : "tw-bg-iron-400";
}

export default function ProfileLevelSteps({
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
  const tipId = buildTooltipId("profile-level-steps", useId());
  const tip = stepInsight(locale, level);
  const fmt = (n: number) => formatInteger(locale, n);
  const first = Math.max(1, Math.min(lastExactLevel - 4, center - 2));
  const nearby = Array.from({ length: 5 }, (_, i) => first + i);
  const describesStep = (to: number) =>
    tip !== null && (to === tip.middle || to === tip.middle + 1);
  const showHeadingTip = tip !== null && !nearby.some(describesStep);
  const tipProps = {
    "aria-describedby": `${tipId}-description`,
    "data-tooltip-id": tipId,
  };
  const max = Math.max(...nearby.map(levelCost));
  const longCost =
    formatNumber(locale, max, { signDisplay: "always" }).length > 10;

  return (
    <div className="tw-min-w-0 tw-@container">
      <div className="tw-flex tw-min-h-8 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3">
        <strong className="tw-inline-flex tw-items-center tw-gap-1 tw-text-[15px] tw-font-semibold lg:tw-text-sm lg:tw-leading-5">
          {t(locale, "identityPage.scale.steps")}
          {showHeadingTip && (
            <button
              type="button"
              aria-label={tip.steps}
              {...tipProps}
              className="tw-inline-flex tw-size-6 tw-shrink-0 tw-cursor-help tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-primary-300 touch-only:tw-size-9"
            >
              <InformationCircleIcon className="tw-size-4" aria-hidden="true" />
            </button>
          )}
        </strong>
        <span className="tw-text-xs tw-text-iron-400 lg:tw-text-sm">
          {t(locale, "identityPage.scale.units")}
        </span>
      </div>
      <div
        className={styles["table"]}
        data-long={longCost || undefined}
        role="group"
        aria-label={t(locale, "identityPage.scale.bars")}
      >
        {nearby.map((to) => {
          const count = levelCost(to);
          const current = to === level + 1;
          const pair = { start: fmt(to - 1), end: fmt(to) };
          const label = t(locale, "identityPage.scale.step", {
            ...pair,
            count: fmt(count),
          });
          return (
            <button
              key={to}
              type="button"
              aria-label={label}
              aria-current={current ? "step" : undefined}
              aria-pressed={pick === to}
              {...(describesStep(to) ? tipProps : {})}
              onClick={() => onPick(to)}
              className={styles["row"]}
            >
              <span className={styles["pair"]} dir="ltr">
                {t(locale, "identityPage.scale.pair", pair)}
                {current && (
                  <span className="tw-size-1.5 tw-shrink-0 tw-rounded-full tw-bg-emerald-400" />
                )}
              </span>
              <span
                aria-hidden="true"
                style={{ width: (count * 100) / max + "%" }}
                className={
                  "tw-block tw-h-[7px] tw-rounded-sm " +
                  barColor(to, level, pick)
                }
              />
              <span className={styles["cost"]}>
                <bdi>
                  {formatNumber(locale, count, { signDisplay: "always" })}
                </bdi>
              </span>
            </button>
          );
        })}
      </div>
      {tip && (
        <>
          <span id={`${tipId}-description`} hidden>
            {t(locale, "identityPage.scale.insight", {
              insight: tip.message,
              step: tip.steps,
            })}
          </span>
          <ProfileHeaderTooltipContent
            key={showHeadingTip ? "heading" : "rows"}
            id={tipId}
          >
            <bdi dir="ltr" className="tw-block tw-font-semibold">
              {tip.steps}
            </bdi>
            <span>{tip.message}</span>
          </ProfileHeaderTooltipContent>
        </>
      )}
    </div>
  );
}
