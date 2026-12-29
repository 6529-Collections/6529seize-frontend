"use client";

import {
  collectDisclosureOpenClassName,
  CollectDisclosureSummary,
} from "./CollectReviewPrimitives";
import Button from "@/components/utils/button/Button";
import { MOBILE_BOTTOM_NAV_DOCK_MEASUREMENT_WINDOW_MS } from "@/helpers/navigation.helpers";
import { useMeasuredMobileBottomNavDockBottom } from "@/hooks/useMeasuredMobileBottomNavDockBottom";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/collect";
import { t } from "@/i18n/messages";
import { formatNumber } from "@/i18n/format";
import { useLayoutEffect, useRef } from "react";
import type {
  CollectPlanScenario,
  CollectAcquisitionStrategy,
  CollectPlanView,
  CollectRequirementView,
} from "./collect.types";
import CollectStrategyPicker from "./CollectStrategyPicker";
import CollectPlanArtwork from "./CollectPlanArtwork";

function PlanAmount({
  compact,
  exact,
}: {
  readonly compact: string;
  readonly exact?: string | undefined;
}) {
  return (
    <span title={exact}>
      <span aria-hidden={Boolean(exact)}>{compact}</span>
      {exact && <span className="tw-sr-only">{exact}</span>}
    </span>
  );
}

function RequirementRows({
  requirements,
  locale,
}: {
  readonly requirements: readonly CollectRequirementView[];
  readonly locale: SupportedLocale;
}) {
  return (
    <ul className="tw-m-0 tw-list-none tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/5 tw-p-0">
      {requirements.map((requirement) => (
        <li
          key={requirement.id}
          className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-6 tw-gap-y-2 tw-py-4"
        >
          <div className="tw-min-w-0 tw-flex-1 tw-basis-48">
            {requirement.assetKey ? (
              <CollectPlanArtwork
                assetKey={requirement.assetKey}
                fallback={requirement.label}
                locale={locale}
              />
            ) : (
              <>
                <p className="tw-m-0 tw-break-words tw-text-sm tw-font-medium tw-text-iron-100">
                  {requirement.label}
                </p>
                <div className="tw-mt-2 tw-space-y-3">
                  {requirement.artworkKeys?.map((key) => (
                    <CollectPlanArtwork
                      key={key}
                      assetKey={key}
                      fallback={t(locale, "collect.offerPlan.tokenFallback", {
                        token: key.split(":")[2] ?? "—",
                      })}
                      locale={locale}
                    />
                  ))}
                </div>
              </>
            )}
            <p className="tw-mb-0 tw-mt-1 tw-text-xs tw-leading-5 tw-text-iron-400">
              {requirement.detail}
            </p>
          </div>
          {requirement.status !== "owned" && (
            <div className="tw-flex tw-flex-wrap tw-items-start tw-gap-x-8 tw-gap-y-2">
              <div className="tw-min-w-32 tw-text-xs tw-leading-5 tw-text-iron-300">
                <p className="tw-m-0">
                  {requirement.availabilityLabel ??
                    t(locale, "collect.plan.notPriced")}
                </p>
                {requirement.purchaseLabel && (
                  <p className="tw-mb-0 tw-mt-1 tw-text-iron-400">
                    {requirement.purchaseLabel}
                  </p>
                )}
              </div>
              <p className="tw-m-0 tw-min-w-28 tw-text-right tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100">
                <PlanAmount
                  compact={requirement.priceLabel ?? "—"}
                  exact={requirement.priceExactLabel}
                />
              </p>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function CollectPlanPanel({
  plan,
  locale,
  onReview,
  onPlanOffers,
  onScenarioChange,
  onStrategyChange,
}: {
  readonly plan: CollectPlanView;
  readonly locale: SupportedLocale;
  readonly onReview: (planId: string, revision: string) => void;
  readonly onPlanOffers?: (() => void) | undefined;
  readonly onScenarioChange?:
    | ((scenario: CollectPlanScenario) => void)
    | undefined;
  readonly onStrategyChange?:
    | ((strategy: CollectAcquisitionStrategy) => void)
    | undefined;
}) {
  const actionDock = useMeasuredMobileBottomNavDockBottom({
    enabled: true,
    fallbackBottom:
      "calc(max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px)) + 1rem)",
    targetProperty: "--collect-plan-dock-bottom",
    measurementWindowMs: MOBILE_BOTTOM_NAV_DOCK_MEASUREMENT_WINDOW_MS,
    dockGapPx: 12,
    watchForDockRoot: true,
  });
  const actionBarRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const container = actionDock.current;
    const actionBar = actionBarRef.current;
    if (!container || !actionBar || typeof ResizeObserver === "undefined")
      return;
    const measure = () => {
      container.style.setProperty(
        "--collect-plan-actions-height",
        `${actionBar.offsetHeight}px`
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(actionBar, { box: "border-box" });
    return () => observer.disconnect();
  }, [actionDock]);
  const disabled =
    Boolean(plan.reviewDisabledReason) ||
    plan.blockers.length > 0 ||
    plan.totalLabel === null;
  const availabilityRank = (requirement: CollectRequirementView) => {
    if (requirement.availabilityRank !== undefined)
      return requirement.availabilityRank;
    if (requirement.status === "selected") return 0;
    return requirement.priceLabel ? 1 : 2;
  };
  const missing = plan.requirements
    .filter((requirement) => requirement.status !== "owned")
    .sort((left, right) => availabilityRank(left) - availabilityRank(right));
  const owned = plan.requirements.filter(
    (requirement) => requirement.status === "owned"
  );
  return (
    <section
      ref={actionDock}
      aria-label={t(locale, "collect.plan.title")}
      className="tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-6 [--collect-plan-actions-bottom:calc(var(--collect-plan-dock-bottom,1rem)+var(--collect-selection-bar-clearance,0px))] max-sm:tw-pb-[max(0px,calc(var(--collect-plan-actions-bottom)+var(--collect-plan-actions-height,4rem)+1rem_-_var(--collect-page-bottom-padding,0px)))]"
    >
      <div className="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-4">
        <div>
          <h2 className="tw-m-0 tw-text-xl tw-font-semibold tw-text-iron-100">
            {t(locale, "collect.plan.results")}
          </h2>
          <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-300">
            {plan.coverageLabel}
          </p>
        </div>
        <div className="tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-3 sm:tw-block sm:tw-w-auto sm:tw-text-right">
          <p className="tw-m-0 tw-text-xs tw-text-iron-400">
            {t(locale, "collect.plan.estimate")}
          </p>
          <p className="tw-m-0 tw-text-right tw-text-2xl tw-font-semibold tw-tabular-nums tw-text-iron-100 sm:tw-mt-1">
            <PlanAmount
              compact={
                plan.totalLabel ?? t(locale, "collect.plan.priceUnavailable")
              }
              exact={plan.totalExactLabel}
            />
          </p>
        </div>
      </div>
      {onStrategyChange && (
        <CollectStrategyPicker
          value="buy"
          locale={locale}
          onChange={onStrategyChange}
        />
      )}
      {plan.scenarios && onScenarioChange && (
        <div
          role="group"
          aria-label={t(locale, "collect.plan.scenarios")}
          className="tw-mt-5 tw-grid tw-gap-3 sm:tw-grid-cols-2"
        >
          {plan.scenarios.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              aria-pressed={scenario.id === plan.scenario}
              onClick={() => onScenarioChange(scenario.id)}
              className={`tw-rounded-lg tw-border tw-border-solid tw-p-4 tw-text-left focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 ${scenario.id === plan.scenario ? "tw-border-iron-500 tw-bg-iron-900" : "tw-border-white/10 tw-bg-transparent hover:tw-bg-iron-950"}`}
            >
              <span className="tw-flex tw-flex-wrap tw-justify-between tw-gap-2 tw-text-sm tw-font-semibold tw-text-iron-100">
                <span>{scenario.label}</span>
                <span className="tw-tabular-nums">
                  <PlanAmount
                    compact={scenario.priceLabel}
                    exact={scenario.priceExactLabel}
                  />
                </span>
              </span>
              <span className="tw-mt-2 tw-block tw-text-xs tw-leading-5 tw-text-iron-400">
                {scenario.detail}
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="tw-my-5 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-4">
        <div className="tw-space-y-1 tw-text-xs tw-leading-5 tw-text-iron-400">
          {plan.outcomeLabel && (
            <p className="tw-m-0 tw-text-sm tw-text-iron-200">
              {plan.outcomeLabel}
            </p>
          )}
          {plan.purchaseTotalLabel && (
            <p className="tw-m-0">
              {t(locale, "collect.plan.costBreakdown", {
                purchases: plan.purchaseTotalLabel,
                gas: plan.gasReserveLabel ?? "—",
              })}
            </p>
          )}
        </div>
        <div
          ref={actionBarRef}
          className="tw-gap-2 max-sm:tw-fixed max-sm:tw-inset-x-4 max-sm:tw-bottom-[var(--collect-plan-actions-bottom)] max-sm:tw-z-20 max-sm:tw-grid max-sm:tw-auto-cols-fr max-sm:tw-grid-flow-col max-sm:tw-rounded-xl max-sm:tw-border max-sm:tw-border-solid max-sm:tw-border-white/15 max-sm:tw-bg-iron-950 max-sm:tw-p-2 max-sm:tw-shadow-xl sm:tw-flex sm:tw-flex-wrap"
        >
          <Button
            variant="action"
            className="max-sm:tw-min-h-11 max-sm:tw-min-w-0 max-sm:tw-whitespace-normal max-sm:tw-px-2"
            disabled={disabled}
            onClick={() => onReview(plan.id, plan.revision)}
          >
            {t(locale, "collect.plan.review")}
          </Button>
          {onPlanOffers && (
            <Button
              variant="secondary"
              className="max-sm:tw-min-h-11 max-sm:tw-min-w-0 max-sm:tw-whitespace-normal max-sm:tw-px-2"
              onClick={onPlanOffers}
            >
              {t(locale, "collect.plan.makeOffers")}
            </Button>
          )}
        </div>
      </div>
      {plan.reviewDisabledReason && (
        <p className="tw-text-xs tw-leading-5 tw-text-iron-400">
          {plan.reviewDisabledReason}
        </p>
      )}
      {plan.blockers.map((blocker) => (
        <p key={blocker} className="tw-text-sm tw-text-iron-300">
          {blocker}
        </p>
      ))}
      {plan.totalExactLabel && (
        <details
          className={`tw-mb-5 tw-text-xs tw-leading-5 tw-text-iron-400 ${collectDisclosureOpenClassName}`}
        >
          <CollectDisclosureSummary className="tw-cursor-pointer tw-rounded-md focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
            {t(locale, "collect.plan.exactAmounts")}
          </CollectDisclosureSummary>
          <dl className="tw-m-0 tw-space-y-2 tw-break-words tw-tabular-nums">
            {[
              [t(locale, "collect.plan.estimate"), plan.totalExactLabel],
              [
                t(locale, "collect.plan.exactPurchases"),
                plan.purchaseTotalExactLabel,
              ],
              [t(locale, "collect.plan.exactGas"), plan.gasReserveExactLabel],
            ].map(
              ([label, value]) =>
                value && (
                  <div
                    key={label}
                    className="tw-flex tw-flex-wrap tw-justify-between tw-gap-x-4"
                  >
                    <dt>{label}</dt>
                    <dd className="tw-m-0">{value}</dd>
                  </div>
                )
            )}
          </dl>
        </details>
      )}
      {missing.length > 0 && (
        <div role="group" aria-label={t(locale, "collect.plan.requirements")}>
          <div className="tw-flex tw-flex-wrap tw-justify-between tw-gap-2 tw-border-0 tw-border-b tw-border-solid tw-border-white/10 tw-pb-3 tw-text-xs tw-text-iron-400">
            <span>
              {t(locale, "collect.plan.missingNfts", {
                count: formatNumber(locale, missing.length),
              })}
            </span>
            <span>{t(locale, "collect.plan.quantityPrice")}</span>
          </div>
          <RequirementRows requirements={missing} locale={locale} />
        </div>
      )}
      {owned.length > 0 && (
        <details
          className={`tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-py-3 ${collectDisclosureOpenClassName}`}
        >
          <CollectDisclosureSummary className="tw-cursor-pointer tw-rounded-lg tw-py-2 tw-text-sm tw-text-iron-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
            {t(locale, "collect.plan.ownedNfts", {
              count: formatNumber(locale, owned.length),
            })}
          </CollectDisclosureSummary>
          <RequirementRows requirements={owned} locale={locale} />
        </details>
      )}
      <details
        className={`tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-py-3 tw-text-xs tw-leading-5 tw-text-iron-400 ${collectDisclosureOpenClassName}`}
      >
        <CollectDisclosureSummary className="tw-cursor-pointer tw-rounded-lg tw-py-2 tw-text-iron-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
          {t(locale, "collect.plan.assumptions")}
        </CollectDisclosureSummary>
        <p>{plan.snapshotLabel}</p>
        <p>{t(locale, "collect.plan.availabilityScope")}</p>
        <ul className="tw-mb-0 tw-mt-2 tw-space-y-1 tw-pl-4">
          {plan.assumptions.map((assumption) => (
            <li key={assumption}>{assumption}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
