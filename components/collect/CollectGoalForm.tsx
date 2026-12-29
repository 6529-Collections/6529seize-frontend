"use client";

import CommonInput from "@/components/utils/input/CommonInput";
import { darkCheckboxClassName } from "@/components/utils/input/dark-input-styles";
import Button from "@/components/utils/button/Button";
import useKeyboardFocusScroll from "@/components/waves/create-wave/hooks/useKeyboardFocusScroll";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/collect";
import { t, type MessageKey } from "@/i18n/messages";
import { useId, useRef, useState } from "react";
import { validateCollectGoal } from "./collect-form.validation";
import CollectGoalDefinitionPicker from "./CollectGoalDefinitionPicker";
import CollectSelect from "./CollectSelect";
import CollectCompletionControls, {
  type CollectCompletionSelection,
} from "./CollectCompletionControls";
import type {
  CollectGoalDraft,
  CollectGoalOption,
  CollectIntent,
  CollectProfileView,
} from "./collect.types";

interface CollectGoalFormProps {
  readonly draft: CollectGoalDraft;
  readonly definitions: readonly CollectGoalOption[];
  readonly definitionsStatus?: "loading" | "error" | "ready";
  readonly onRetryDefinitions?: (() => void) | undefined;
  readonly profile: CollectProfileView | null;
  readonly loading: boolean;
  readonly error?: string | undefined;
  readonly onChange: (draft: CollectGoalDraft) => void;
  readonly onSubmit: (draft: CollectGoalDraft) => void;
  readonly onConnect: () => void;
  readonly showBudget?: boolean;
  readonly budgetOptional?: boolean;
  readonly completion?: CollectCompletionSelection;
}

export default function CollectGoalForm(props: CollectGoalFormProps) {
  const locale = useBrowserLocale();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  useKeyboardFocusScroll(formRef);
  const [invalidField, setInvalidField] =
    useState<ReturnType<typeof validateCollectGoal>>(null);
  const uniqueGoal =
    props.completion?.collection === "gradients" ||
    props.completion?.collection === "pebbles" ||
    (props.draft.intent === "full_set" &&
      props.draft.definitionId === "gradients");
  const draft = uniqueGoal ? { ...props.draft, targetCount: "1" } : props.draft;
  const title = t(
    locale,
    draft.intent === "tdh"
      ? "collect.tdh.projectionTitle"
      : `collect.intent.${draft.intent}`
  );
  const showQuantity =
    !uniqueGoal && ["season", "full_set", "artist"].includes(draft.intent);
  const needsDefinition = draft.intent !== "tdh";
  const definitionsStatus = props.definitionsStatus ?? "ready";
  const definitionsUnavailable =
    needsDefinition &&
    (definitionsStatus !== "ready" || props.definitions.length === 0);
  const showDefinition =
    needsDefinition && !(props.completion && draft.intent === "full_set");
  const definitionLabels: Partial<Record<CollectIntent, MessageKey>> = {
    season: "collect.goal.season",
    artist: "collect.goal.artist",
    pebbles_set: "collect.goal.set",
  };
  const definitionPlaceholders: Partial<Record<CollectIntent, MessageKey>> = {
    season: "collect.goal.selectSeason",
    artist: "collect.goal.selectArtist",
    pebbles_set: "collect.goal.selectSet",
  };
  const definitionSearchLabels: Partial<Record<CollectIntent, MessageKey>> = {
    artist: "collect.goal.searchArtist",
    pebbles_set: "collect.searchSubmit",
  };
  const definitionSearchLabel = definitionSearchLabels[draft.intent];
  const gridClass =
    showQuantity && !showDefinition
      ? "sm:tw-grid-cols-[repeat(2,minmax(0,20rem))]"
      : "sm:tw-grid-cols-2 lg:tw-grid-cols-3";
  const errors = {
    definition: "collect.goal.requiredDefinition",
    quantity: "collect.goal.invalidCount",
    budget: "collect.goal.invalidBudget",
  } as const;
  const validationMessage = invalidField
    ? t(locale, errors[invalidField])
    : null;
  const change = (patch: Partial<CollectGoalDraft>) => {
    setInvalidField(null);
    props.onChange({ ...draft, ...patch });
  };
  return (
    <form
      ref={formRef}
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        if (props.loading || definitionsUnavailable) return;
        const invalid = validateCollectGoal(
          draft,
          props.showBudget !== false && !props.budgetOptional
        );
        setInvalidField(invalid);
        if (!invalid && props.profile && !props.loading) props.onSubmit(draft);
      }}
      className="tw-space-y-4 sm:tw-rounded-xl sm:tw-border sm:tw-border-solid sm:tw-border-white/10 sm:tw-bg-white/[0.02] sm:tw-p-5"
    >
      {props.completion ? (
        <CollectCompletionControls
          {...props.completion}
          intent={draft.intent}
          locale={locale}
          disabled={props.loading}
        />
      ) : (
        <h2 className="tw-mb-4 tw-mt-0 tw-text-lg tw-font-semibold tw-text-iron-100">
          {title}
        </h2>
      )}
      <div
        className={`tw-grid tw-grid-cols-1 tw-items-start tw-gap-4 ${gridClass}`}
      >
        {showDefinition && (
          <div
            className={
              showQuantity
                ? "tw-min-w-0 sm:tw-col-span-2 lg:tw-col-span-1"
                : "tw-min-w-0"
            }
          >
            <CollectGoalDefinitionPicker
              key={draft.intent}
              label={t(
                locale,
                definitionLabels[draft.intent] ?? "collect.goal.definition"
              )}
              placeholder={t(
                locale,
                definitionPlaceholders[draft.intent] ??
                  "collect.goal.selectDefinition"
              )}
              locale={locale}
              value={draft.definitionId}
              definitions={props.definitions}
              mobileSheet={
                draft.intent === "season" ||
                draft.intent === "artist" ||
                draft.intent === "pebbles_set"
              }
              mobileSearchLabel={
                definitionSearchLabel
                  ? t(locale, definitionSearchLabel)
                  : undefined
              }
              disabled={props.loading || definitionsStatus !== "ready"}
              invalid={invalidField === "definition"}
              {...(invalidField === "definition"
                ? { errorId: `${id}-error` }
                : {})}
              onChange={(definitionId) => change({ definitionId })}
            />
          </div>
        )}
        {showQuantity && (
          <div className="tw-min-w-0 tw-space-y-2">
            <label
              htmlFor={`${id}-copies`}
              className="tw-block tw-text-xs tw-font-semibold tw-text-iron-300"
            >
              {t(locale, "collect.goal.targetCount")}
            </label>
            <CommonInput
              id={`${id}-copies`}
              inputType="text"
              theme="dark"
              size="md"
              disabled={props.loading}
              inputMode="numeric"
              autoComplete="off"
              value={draft.targetCount}
              maxLength={3}
              className="sm:tw-max-w-28"
              onChange={(value) => change({ targetCount: value ?? "" })}
              aria-invalid={invalidField === "quantity"}
              aria-describedby={
                invalidField === "quantity"
                  ? `${id}-copies-hint ${id}-error`
                  : `${id}-copies-hint`
              }
            />
            <p
              id={`${id}-copies-hint`}
              className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400"
            >
              {t(locale, "collect.goal.targetCountHint")}
            </p>
          </div>
        )}
        {props.showBudget !== false && (
          <div className="tw-min-w-0 tw-space-y-2">
            <label
              htmlFor={`${id}-budget`}
              className="tw-block tw-text-xs tw-font-semibold tw-text-iron-300"
            >
              {t(
                locale,
                props.budgetOptional
                  ? "collect.goal.optionalBudget"
                  : "collect.goal.budget"
              )}
            </label>
            <CommonInput
              id={`${id}-budget`}
              inputType="text"
              theme="dark"
              size="md"
              disabled={props.loading}
              inputMode="decimal"
              autoComplete="off"
              maxLength={40}
              value={draft.budgetEth}
              onChange={(value) => change({ budgetEth: value ?? "" })}
              aria-invalid={invalidField === "budget"}
              aria-describedby={
                invalidField === "budget" ? `${id}-error` : `${id}-budget-hint`
              }
            />
            <p
              id={`${id}-budget-hint`}
              className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400"
            >
              {t(
                locale,
                props.budgetOptional
                  ? "collect.goal.optionalBudgetHint"
                  : "collect.goal.budgetHint"
              )}
            </p>
          </div>
        )}
        {draft.intent === "tdh" && (
          <CollectSelect
            label={t(locale, "collect.goal.horizon")}
            value={draft.horizonDays}
            options={[1, 30, 90, 365].map((days) => ({
              id: String(days),
              label: t(locale, "collect.goal.horizonDays", { days }),
            }))}
            locale={locale}
            disabled={props.loading}
            onChange={(horizonDays) => change({ horizonDays })}
            desktopLabelClassName="tw-space-y-2 tw-text-xs tw-font-semibold tw-text-iron-300"
          />
        )}
      </div>
      {draft.intent === "artist" && (
        <label className="tw-mt-4 tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-gap-3 tw-text-sm tw-text-iron-200">
          <input
            type="checkbox"
            disabled={props.loading}
            checked={draft.includeCollaborations}
            onChange={(event) =>
              change({ includeCollaborations: event.target.checked })
            }
            className={darkCheckboxClassName}
          />
          {t(locale, "collect.goal.collaborations")}
        </label>
      )}
      {draft.intent === "tdh" && (
        <p className="tw-mb-0 tw-mt-3 tw-text-xs tw-leading-5 tw-text-iron-400">
          {t(locale, "collect.goal.tdhNote")}
        </p>
      )}
      {draft.intent === "pebbles_set" && (
        <p className="tw-mb-0 tw-mt-3 tw-text-xs tw-leading-5 tw-text-iron-400">
          {t(locale, "collect.goal.pebblesNote")}
        </p>
      )}
      {needsDefinition && definitionsStatus === "loading" && (
        <p
          role="status"
          className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300"
        >
          {t(locale, "collect.goal.loadingDefinitions")}
        </p>
      )}
      {needsDefinition && definitionsStatus === "error" && (
        <div
          role="alert"
          className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-3"
        >
          <p className="tw-m-0 tw-text-sm tw-text-iron-300">
            {t(locale, "collect.error.catalog")}
          </p>
          {props.onRetryDefinitions && (
            <Button
              variant="secondary"
              className="tw-min-h-11"
              onClick={props.onRetryDefinitions}
            >
              {t(locale, "collect.retry")}
            </Button>
          )}
        </div>
      )}
      {needsDefinition &&
        definitionsStatus === "ready" &&
        props.definitions.length === 0 && (
          <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300">
            {t(locale, "collect.goal.noDefinitions")}
          </p>
        )}
      {(validationMessage ?? props.error) && (
        <p
          id={`${id}-error`}
          role="alert"
          className="tw-mb-0 tw-mt-4 tw-text-sm tw-leading-5 tw-text-red"
        >
          {validationMessage ?? props.error}
        </p>
      )}
      <div className="tw-mt-4 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
        {(!props.profile || !props.completion) && (
          <p className="tw-m-0 tw-text-xs tw-text-iron-400">
            {props.profile
              ? t(locale, "collect.profileScope", {
                  profile: props.profile.displayName,
                })
              : t(locale, "collect.goal.connect")}
          </p>
        )}
        {props.profile ? (
          <Button
            type="submit"
            className="tw-w-full sm:tw-w-auto"
            variant="action"
            size="lg"
            loading={props.loading}
            disabled={definitionsUnavailable}
          >
            {t(locale, "collect.goal.preview")}
          </Button>
        ) : (
          <Button variant="secondary" size="lg" onClick={props.onConnect}>
            {t(locale, "collect.connect")}
          </Button>
        )}
      </div>
    </form>
  );
}
