"use client";

import type { ChangeEventHandler, ReactNode, Ref } from "react";
import { useId, useState } from "react";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { CreateWaveStep } from "@/types/waves.types";
import type { ApiWaveType } from "@/generated/models/ApiWaveType";
import { getCreateWaveStepLabel } from "@/helpers/waves/waves.constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/wave-creation";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import { CREATE_WAVE_VALIDATION_ERROR } from "@/helpers/waves/create-wave.validation";

const MOBILE_TEXT_STYLES =
  "max-md:[&_:is(p,span).tw-font-normal.tw-text-iron-300]:tw-text-meta max-md:[&_:is(p,span).tw-font-normal.tw-text-iron-300]:tw-leading-[18px] max-md:[&_:is(p,span).tw-font-normal.tw-text-iron-300]:tw-text-iron-400 max-md:[&_:is(p,span,div,output).tw-text-iron-400]:tw-text-meta max-md:[&_:is(p,span,div,output).tw-text-iron-400]:tw-font-normal max-md:[&_:is(p,span,div,output).tw-text-iron-400]:tw-leading-[18px]";

const RULES_LOCKED_NOTE_ID = "competition-draft-rules-locked";

/** Reuse the existing validation message in the responsive editor layout. */
export function getDecisionValidationFeedback(
  locale: SupportedLocale,
  errors: readonly CREATE_WAVE_VALIDATION_ERROR[],
  invalid: boolean,
  feedbackId: string,
  isPhone: boolean
) {
  const feedback = errors.length > 0 && invalid && (
    <p id={feedbackId} role="alert" className="tw-m-0 tw-text-red">
      {t(locale, "competitions.required")}
    </p>
  );
  return {
    body: isPhone ? false : feedback,
    footer: isPhone ? feedback : false,
  } as const;
}

export function DecisionNameField({
  locale,
  inputClassName,
  errors,
  currentErrors,
  feedbackId,
  value,
  onChange,
}: {
  readonly locale: SupportedLocale;
  readonly inputClassName: string;
  readonly errors: readonly CREATE_WAVE_VALIDATION_ERROR[];
  readonly currentErrors: readonly CREATE_WAVE_VALIDATION_ERROR[];
  readonly feedbackId: string;
  readonly value: string;
  readonly onChange: ChangeEventHandler<HTMLInputElement>;
}) {
  const labelId = useId();
  const nameErrors = [
    CREATE_WAVE_VALIDATION_ERROR.NAME_REQUIRED,
    CREATE_WAVE_VALIDATION_ERROR.NAME_TOO_LONG,
  ];
  const isNameError =
    nameErrors.some((error) => errors.includes(error)) &&
    nameErrors.some((error) => currentErrors.includes(error));
  return (
    <label className="tw-block tw-min-w-0 tw-space-y-2 tw-text-sm tw-font-medium tw-text-iron-300">
      <span>
        <span id={labelId}>{t(locale, "competitions.titleLabel")}</span>
        <span aria-hidden="true" className="tw-ml-1 tw-text-error">
          *
        </span>
      </span>
      <input
        required
        maxLength={250}
        aria-labelledby={labelId}
        aria-invalid={isNameError}
        aria-describedby={isNameError ? feedbackId : undefined}
        className={`${inputClassName} aria-[invalid=true]:tw-border-error aria-[invalid=true]:hover:tw-border-error aria-[invalid=true]:focus:tw-border-error aria-[invalid=true]:focus:tw-outline-1 aria-[invalid=true]:focus:tw-outline-error`}
        value={value}
        onChange={onChange}
      />
    </label>
  );
}

/** Keep the disclosure open across responsive remounts and reset on step exit. */
export function useDisplaySettingsDisclosure(step: CreateWaveStep) {
  const [open, setOpen] = useState(false);
  if (step !== CreateWaveStep.OVERVIEW && open) {
    setOpen(false);
  }
  return [open, setOpen] as const;
}

export const rulesLockedNoteId = (lockedRules: boolean): string | undefined =>
  lockedRules ? RULES_LOCKED_NOTE_ID : undefined;

/** Explains why entries have fixed the decision's rules. */
export function RulesLockedNote({
  locale,
  show,
}: {
  readonly locale: SupportedLocale;
  readonly show: boolean;
}) {
  if (!show) return null;
  return (
    <p id={RULES_LOCKED_NOTE_ID} className="tw-m-0 tw-text-sm tw-text-iron-400">
      {t(locale, "competitions.rulesLockedAfterEntries")}
    </p>
  );
}

function StepProgress({
  steps,
  index,
}: {
  readonly steps: readonly CreateWaveStep[];
  readonly index: number;
}) {
  return (
    <div
      aria-hidden="true"
      data-testid="competition-step-progress"
      className="tw-mt-2 tw-flex tw-gap-1"
    >
      {steps.map((step, stepIndex) => (
        <span
          key={step}
          className={`tw-h-[3px] tw-flex-1 tw-rounded-full ${stepIndex <= index ? "tw-bg-iron-100" : "tw-bg-white/10"}`}
        />
      ))}
    </div>
  );
}

/** The editor state stays in its parent while its presentation follows md. */
export default function CompetitionDraftEditorLayout({
  title,
  saveStatus,
  waveType,
  steps,
  index,
  busy,
  onClose,
  contentRef,
  describedBy,
  actions,
  children,
  footer,
}: {
  readonly title: string;
  readonly saveStatus: string;
  readonly waveType: ApiWaveType;
  readonly steps: readonly CreateWaveStep[];
  readonly index: number;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly contentRef: Ref<HTMLElement>;
  readonly describedBy: string | undefined;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly footer: ReactNode;
}) {
  const isPhone = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  const locale = useBrowserLocale();
  const labels = steps.map((step) =>
    getCreateWaveStepLabel({ step, waveType, locale })
  );
  const progress = (
    <div className="tw-w-full lg:@[44rem]/editor:tw-hidden">
      <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-2">
        <span className="tw-text-sm tw-font-medium tw-text-iron-50">
          {labels[index]}
        </span>
        <span className="tw-text-end tw-text-xs tw-tabular-nums tw-text-iron-400">
          {t(locale, "waves.create.progress.step", {
            current: index + 1,
            total: steps.length,
          })}
        </span>
      </div>
      <StepProgress steps={steps} index={index} />
    </div>
  );
  const status = (
    <output className="tw-text-xs tw-leading-[18px] tw-text-iron-400 empty:tw-hidden">
      {saveStatus}
    </output>
  );

  if (isPhone) {
    return (
      <MobileWrapperDialog
        isOpen
        className="[--mobile-wrapper-dialog-viewport-reserve:env(safe-area-inset-top,0px)]"
        title={title}
        onClose={onClose}
        busy={busy}
        noPadding
        tall
        fixedHeight
        scrollableContent={false}
        headerClassName="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/[0.06] tw-py-4"
        headerActions={
          <div className="tw-flex tw-w-full tw-flex-col tw-gap-2">
            {status}
            {progress}
          </div>
        }
      >
        <section
          ref={contentRef}
          data-decision-editor="true"
          aria-label={title}
          aria-describedby={describedBy}
          className={`tw-group/decision-editor tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-overflow-y-auto ${MOBILE_TEXT_STYLES}`}
        >
          <div className="tw-min-h-0 tw-flex-1 tw-scroll-py-3 tw-overflow-y-auto">
            <div className="tw-flex tw-flex-col tw-gap-6 tw-px-4 tw-pb-6 tw-pt-5 sm:tw-px-6">
              {actions}
              {children}
            </div>
          </div>
          {footer}
        </section>
      </MobileWrapperDialog>
    );
  }

  return (
    <>
      {actions}
      <section
        ref={contentRef}
        aria-labelledby="competition-draft-title"
        aria-describedby={describedBy}
        className="tw-m-auto tw-flex tw-max-h-[780px] tw-min-h-0 tw-w-full tw-max-w-4xl tw-flex-1 tw-overflow-y-auto tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-@container/editor"
      >
        <ol
          aria-label={t(locale, "waves.create.progress.label")}
          className="tw-m-0 tw-hidden tw-w-48 tw-shrink-0 tw-list-none tw-overflow-y-auto tw-border-y-0 tw-border-e tw-border-s-0 tw-border-solid tw-border-white/[0.06] tw-bg-black/30 tw-px-5 tw-py-6 lg:@[44rem]/editor:tw-block"
        >
          {steps.map((step, position) => (
            <li
              key={step}
              aria-current={position === index ? "step" : undefined}
              className="tw-relative tw-flex tw-items-baseline tw-gap-3 tw-pb-6 tw-text-sm tw-text-iron-500 after:tw-absolute after:tw-bottom-0 after:tw-start-[3px] after:tw-top-4 after:tw-w-px after:tw-bg-iron-800 after:tw-content-[''] last:tw-pb-0 last:after:tw-hidden aria-[current=step]:tw-font-medium aria-[current=step]:tw-text-iron-50"
            >
              <span className="tw-size-[7px] tw-shrink-0 tw-rounded-full tw-bg-current" />
              <span className="tw-min-w-0 tw-break-words">
                {labels[position]}
              </span>
            </li>
          ))}
        </ol>
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col">
          <div className="tw-flex tw-shrink-0 tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/[0.06] tw-px-6 tw-py-4">
            <h1
              id="competition-draft-title"
              className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50"
            >
              {title}
            </h1>
            {status}
            {progress}
          </div>
          <div className="tw-min-h-0 tw-flex-1 tw-scroll-py-3 tw-overflow-y-auto tw-scrollbar-thin tw-scrollbar-track-transparent tw-scrollbar-thumb-white/10">
            <div className="tw-flex tw-flex-col tw-gap-5 tw-p-6">
              {children}
            </div>
          </div>
          {footer}
        </div>
      </section>
    </>
  );
}
