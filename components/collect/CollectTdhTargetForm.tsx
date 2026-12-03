"use client";

import {
  collectDisclosureOpenClassName,
  CollectDisclosureSummary,
} from "./CollectReviewPrimitives";
import CommonInput from "@/components/utils/input/CommonInput";
import Button from "@/components/utils/button/Button";
import NativeSelect from "@/components/utils/select/NativeSelect";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useId, type ReactNode } from "react";
import { COLLECT_SELECT_METRICS } from "./CollectGoalForm";
import {
  TDH_TARGET_HORIZONS,
  type CollectTdhTargetDraft,
  type CollectTdhTargetField,
} from "./collect-tdh-target.types";

export default function CollectTdhTargetForm({
  draft,
  loading,
  connected,
  invalid,
  error,
  delivery,
  onChange,
  onSubmit,
  onConnect,
}: {
  readonly draft: CollectTdhTargetDraft;
  readonly loading: boolean;
  readonly connected: boolean;
  readonly invalid?: CollectTdhTargetField | undefined;
  readonly error?: string | undefined;
  readonly delivery: ReactNode;
  readonly onChange: (draft: CollectTdhTargetDraft) => void;
  readonly onSubmit: () => void;
  readonly onConnect: () => void;
}) {
  const id = useId();
  const locale = useBrowserLocale();
  const change = (patch: Partial<CollectTdhTargetDraft>) =>
    onChange({ ...draft, ...patch });
  return (
    <form
      aria-label={t(locale, "collect.tdhTarget.title")}
      onSubmit={(event) => {
        event.preventDefault();
        if (!loading && connected) onSubmit();
      }}
      className="tw-max-w-2xl tw-space-y-4"
    >
      <div className="tw-max-w-2xl">
        <h2 className="tw-m-0 tw-text-base tw-font-medium tw-tracking-tight tw-text-iron-100">
          {t(locale, "collect.tdhTarget.title")}
        </h2>
        <p className="tw-mb-0 tw-mt-1 tw-text-xs tw-leading-5 tw-text-iron-400">
          {t(locale, "collect.tdhTarget.description")}
        </p>
      </div>
      <div className="tw-grid tw-grid-cols-1 tw-items-end tw-gap-3 sm:tw-max-w-sm sm:tw-grid-cols-2">
        <div className="tw-min-w-0 tw-space-y-2">
          <label
            htmlFor={`${id}-target`}
            className="tw-block tw-text-xs tw-text-iron-300"
          >
            {t(locale, "collect.tdhTarget.target")}
          </label>
          <CommonInput
            id={`${id}-target`}
            inputType="text"
            theme="dark"
            size="md"
            inputMode="numeric"
            autoComplete="off"
            maxLength={16}
            value={draft.targetTdh}
            onChange={(value) => change({ targetTdh: value ?? "" })}
            aria-invalid={invalid === "target"}
            aria-describedby={invalid === "target" ? `${id}-error` : undefined}
            className="tw-tabular-nums"
          />
        </div>
        <label className="tw-block tw-min-w-0 tw-space-y-2 tw-text-xs tw-text-iron-300">
          <span>{t(locale, "collect.tdhTarget.timeframe")}</span>
          <NativeSelect
            value={draft.horizonDays}
            onChange={(event) => {
              const horizon = TDH_TARGET_HORIZONS.find(
                (value) => String(value) === event.target.value
              );
              if (horizon !== undefined) change({ horizonDays: horizon });
            }}
            variant="form"
            metrics={COLLECT_SELECT_METRICS}
          >
            {TDH_TARGET_HORIZONS.map((days) => (
              <option key={days} value={days}>
                {t(
                  locale,
                  days === 1
                    ? "collect.tdhTarget.oneDay"
                    : "collect.goal.horizonDays",
                  { days }
                )}
              </option>
            ))}
          </NativeSelect>
        </label>
      </div>
      <details className={`tw-max-w-xl ${collectDisclosureOpenClassName}`}>
        <CollectDisclosureSummary className="tw-cursor-pointer tw-rounded-lg tw-py-3 tw-text-xs tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
          {t(locale, "collect.tdhTarget.advanced")}
        </CollectDisclosureSummary>
        <div className="tw-space-y-4 tw-pb-2 tw-pt-1">
          <label className="tw-block tw-max-w-sm tw-space-y-2 tw-text-xs tw-text-iron-300">
            <span>{t(locale, "collect.tdhTarget.interpretation")}</span>
            <NativeSelect
              value={draft.mode}
              onChange={(event) =>
                change({
                  mode:
                    event.target.value === "additional"
                      ? "additional"
                      : "total",
                })
              }
              variant="form"
              metrics={COLLECT_SELECT_METRICS}
            >
              <option value="total">
                {t(locale, "collect.tdhTarget.total")}
              </option>
              <option value="additional">
                {t(locale, "collect.tdhTarget.additional")}
              </option>
            </NativeSelect>
          </label>
          <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
            {t(locale, "collect.tdhTarget.additionalHint")}
          </p>
          <div className="tw-min-w-0 tw-space-y-2 sm:tw-w-52">
            <label
              htmlFor={`${id}-budget`}
              className="tw-block tw-text-xs tw-text-iron-300"
            >
              {t(locale, "collect.tdhTarget.budget")}
            </label>
            <CommonInput
              id={`${id}-budget`}
              inputType="text"
              theme="dark"
              size="md"
              inputMode="decimal"
              autoComplete="off"
              value={draft.budgetEth}
              placeholder={t(locale, "collect.tdhTarget.optionalBudget")}
              onChange={(value) => change({ budgetEth: value ?? "" })}
              aria-invalid={invalid === "budget"}
              aria-describedby={
                invalid === "budget" ? `${id}-error` : `${id}-budget-hint`
              }
              className="tw-tabular-nums"
            />
          </div>
          <p
            id={`${id}-budget-hint`}
            className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400"
          >
            {t(locale, "collect.tdhTarget.budgetHint")}
          </p>
        </div>
      </details>
      {delivery}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300"
        >
          {error}
        </p>
      )}
      {connected ? (
        <Button
          variant="action"
          size="lg"
          type="submit"
          loading={loading}
          className="tw-w-full sm:tw-w-auto"
        >
          {t(locale, "collect.tdhTarget.find")}
        </Button>
      ) : (
        <Button variant="secondary" size="lg" onClick={onConnect}>
          {t(locale, "collect.connect")}
        </Button>
      )}
      {loading && (
        <p role="status" className="tw-m-0 tw-text-xs tw-text-iron-400">
          {t(locale, "collect.tdhTarget.checking")}
        </p>
      )}
    </form>
  );
}
