import { useId, type MouseEvent, type ReactNode } from "react";
import {
  ChevronDownIcon,
  InformationCircleIcon,
} from "@heroicons/react/24/outline";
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

export default function ProfileLevelSteps({
  inSheet = false,
  children,
  level,
  center,
  pick,
  onPick,
}: {
  readonly inSheet?: boolean;
  readonly children?: ReactNode;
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
  const showHeadingTip =
    tip !== null && (inSheet || !nearby.some(describesStep));
  const tipProps = {
    "aria-describedby": `${tipId}-description`,
    "data-tooltip-id": tipId,
    onClickCapture: (event: MouseEvent<HTMLButtonElement>) => {
      // WebKit needs focus to dismiss a sheet tooltip on the next tap.
      if (inSheet) event.currentTarget.focus({ preventScroll: true });
    },
  };
  const maxCost = Math.max(...nearby.map(levelCost));
  const signed = (amount: number) =>
    formatNumber(locale, amount, { signDisplay: "always" });
  const title = t(locale, "identityPage.scale.steps");
  const units = t(locale, "identityPage.scale.units");

  const info = showHeadingTip && (
    <button
      type="button"
      aria-label={tip.steps}
      {...tipProps}
      className="tw-inline-flex tw-size-6 tw-shrink-0 tw-cursor-help tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-primary-300 touch-only:tw-size-9"
    >
      <InformationCircleIcon className="tw-size-4" aria-hidden="true" />
    </button>
  );
  const rows = (
    <div
      className={styles["table"]}
      data-sheet={inSheet || undefined}
      data-long={signed(maxCost).length > 10 || undefined}
      role="group"
      aria-label={t(locale, "identityPage.scale.bars")}
    >
      {nearby.map((to) => {
        const cost = levelCost(to);
        const pair = { start: fmt(to - 1), end: fmt(to) };
        return (
          <button
            key={to}
            type="button"
            aria-label={t(locale, "identityPage.scale.step", {
              ...pair,
              count: fmt(cost),
            })}
            aria-current={to === level + 1 ? "step" : undefined}
            data-passed={to <= level || undefined}
            aria-pressed={pick === to}
            {...(describesStep(to) ? tipProps : {})}
            onClick={() => onPick(to)}
            className={styles["row"]}
          >
            <span className="tw-whitespace-nowrap" dir="ltr">
              {t(locale, "identityPage.scale.pair", pair)}
            </span>
            <span
              aria-hidden="true"
              style={{ width: (cost / maxCost) * 100 + "%" }}
              className={styles["bar"]}
            />
            <bdi className={styles["cost"]}>{signed(cost)}</bdi>
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="tw-relative tw-min-w-0 tw-@container">
      {inSheet ? (
        <>
          <details className={styles["disclosure"]}>
            <summary>
              <span className="tw-pe-10">{title}</span>
              <ChevronDownIcon
                aria-hidden="true"
                className={styles["chevron"]}
              />
            </summary>
            <div className="tw-ms-auto tw-w-fit tw-text-end">{units}</div>
            {rows}
            {children}
          </details>
          {showHeadingTip && <div className={styles["stepTip"]}>{info}</div>}
        </>
      ) : (
        <>
          <div className="tw-flex tw-min-h-6 tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3">
            <div className="tw-inline-flex tw-items-center tw-gap-1">
              <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50">
                {title}
              </h3>
              {info}
            </div>
            <span>{units}</span>
          </div>
          {rows}
        </>
      )}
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
