"use client";

import "@/i18n/namespaces/wave-composition";
import { getDropdownTriggerClasses } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { presentationCompetition } from "@/helpers/competition-presentation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";

import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import Button from "@/components/utils/button/Button";
import CreateDropReplyingWrapper from "@/components/waves/CreateDropReplyingWrapper";
import type { DropMutationBody } from "@/components/waves/create-drop-content/drop-submission.types";
import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import { ProcessIncomingDropType } from "@/contexts/wave/hooks/useWaveRealtimeUpdater";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { useDropSignature } from "@/hooks/drops/useDropSignature";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { useEntryRequestSigner } from "@/components/waves/create-drop-content/signEntryRequest";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import { ActiveDropAction } from "@/types/dropInteractionTypes";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import dynamic from "next/dynamic";
import React, {
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { getOptimisticDrop } from "../utils/getOptimisticDrop";
import { withClientDropId } from "@/services/api/client-drop-ids";
import {
  buildQuorumProposalContent,
  buildQuorumProposalMarkdown,
  EMPTY_QUORUM_PROPOSAL_FORM_VALUES,
  hasQuorumProposalContent,
  type QuorumProposalFormValues,
  type QuorumProposalUrgency,
} from "./quorumProposalMarkdown";
import QuorumProposalCompactContent from "./QuorumProposalCompactContent";

const TermsSignatureFlow = dynamic(
  () => import("@/components/terms/TermsSignatureFlow"),
  { loading: () => null }
);

const PREVIEW_MARKDOWN_PROPS = {
  mentionedUsers: [],
  mentionedWaves: [],
  referencedNfts: [],
  onQuoteClick: () => undefined,
  hideLinkPreviews: true,
};

interface QuorumProposalDropModalProps {
  readonly isOpen: boolean;
  readonly activeDrop: ActiveDropState | null;
  readonly onCancelReplyQuote: () => void;
  readonly wave: ApiWave;
  readonly dropId: string | null;
  readonly submitDrop: (dropRequest: DropMutationBody) => void;
  readonly onClose: () => void;
  readonly termsSignatureFlowEnabled?: boolean | undefined;
}

interface QuorumProposalStep {
  readonly titleKey: MessageKey;
  readonly descriptionKey: MessageKey;
  readonly fields: readonly QuorumProposalField[];
}

type QuorumProposalField =
  | {
      readonly type: "textarea";
      readonly name: keyof Omit<QuorumProposalFormValues, "urgency">;
      readonly labelKey: MessageKey;
      readonly placeholderKey: MessageKey;
      readonly rows?: number | undefined;
    }
  | {
      readonly type: "urgency";
      readonly name: "urgency";
      readonly labelKey: MessageKey;
    };

const QUORUM_PROPOSAL_STEPS: readonly QuorumProposalStep[] = [
  {
    titleKey: "waves.composition.quorumProposal.step.summary.title",
    descriptionKey: "waves.composition.quorumProposal.step.summary.description",
    fields: [
      {
        type: "textarea",
        name: "title",
        labelKey: "waves.composition.quorumProposal.title.label",
        placeholderKey: "waves.composition.quorumProposal.title.placeholder",
        rows: 2,
      },
      {
        type: "textarea",
        name: "summary",
        labelKey: "waves.proposalCard.summaryLabel",
        placeholderKey: "waves.composition.quorumProposal.summary.placeholder",
        rows: 4,
      },
    ],
  },
  {
    titleKey: "waves.composition.quorumProposal.step.problem.title",
    descriptionKey: "waves.composition.quorumProposal.step.problem.description",
    fields: [
      {
        type: "textarea",
        name: "problemStatement",
        labelKey: "waves.composition.quorumProposal.problemStatement.label",
        placeholderKey:
          "waves.composition.quorumProposal.problemStatement.placeholder",
        rows: 5,
      },
      {
        type: "textarea",
        name: "proposedSolution",
        labelKey: "waves.composition.quorumProposal.proposedSolution.label",
        placeholderKey:
          "waves.composition.quorumProposal.proposedSolution.placeholder",
        rows: 5,
      },
    ],
  },
  {
    titleKey: "waves.composition.quorumProposal.step.spec.title",
    descriptionKey: "waves.composition.quorumProposal.step.spec.description",
    fields: [
      {
        type: "textarea",
        name: "coreFeatures",
        labelKey: "waves.composition.quorumProposal.coreFeatures.label",
        placeholderKey:
          "waves.composition.quorumProposal.coreFeatures.placeholder",
      },
      {
        type: "textarea",
        name: "userFlow",
        labelKey: "waves.composition.quorumProposal.userFlow.label",
        placeholderKey: "waves.composition.quorumProposal.userFlow.placeholder",
      },
      {
        type: "textarea",
        name: "edgeCases",
        labelKey: "waves.composition.quorumProposal.edgeCases.label",
        placeholderKey:
          "waves.composition.quorumProposal.edgeCases.placeholder",
      },
      {
        type: "textarea",
        name: "scopeBoundaries",
        labelKey: "waves.composition.quorumProposal.scopeBoundaries.label",
        placeholderKey:
          "waves.composition.quorumProposal.scopeBoundaries.placeholder",
      },
    ],
  },
  {
    titleKey: "waves.composition.quorumProposal.step.path.title",
    descriptionKey: "waves.composition.quorumProposal.step.path.description",
    fields: [
      {
        type: "textarea",
        name: "implementationPath",
        labelKey: "waves.composition.quorumProposal.implementationPath.label",
        placeholderKey:
          "waves.composition.quorumProposal.implementationPath.placeholder",
      },
      {
        type: "textarea",
        name: "whoBenefits",
        labelKey: "waves.composition.quorumProposal.whoBenefits.label",
        placeholderKey:
          "waves.composition.quorumProposal.whoBenefits.placeholder",
      },
      {
        type: "textarea",
        name: "whatImproves",
        labelKey: "waves.composition.quorumProposal.whatImproves.label",
        placeholderKey:
          "waves.composition.quorumProposal.whatImproves.placeholder",
      },
      {
        type: "urgency",
        name: "urgency",
        labelKey: "waves.composition.quorumProposal.urgency.label",
      },
    ],
  },
  {
    titleKey: "waves.composition.quorumProposal.step.success.title",
    descriptionKey: "waves.composition.quorumProposal.step.success.description",
    fields: [
      {
        type: "textarea",
        name: "observableOutcome",
        labelKey: "waves.composition.quorumProposal.observableOutcome.label",
        placeholderKey:
          "waves.composition.quorumProposal.observableOutcome.placeholder",
      },
      {
        type: "textarea",
        name: "measurableSignal",
        labelKey: "waves.composition.quorumProposal.measurableSignal.label",
        placeholderKey:
          "waves.composition.quorumProposal.measurableSignal.placeholder",
      },
      {
        type: "textarea",
        name: "risksTradeoffs",
        labelKey: "waves.composition.quorumProposal.risksTradeoffs.label",
        placeholderKey:
          "waves.composition.quorumProposal.risksTradeoffs.placeholder",
        rows: 5,
      },
    ],
  },
];

export default function QuorumProposalDropModal({
  isOpen,
  activeDrop,
  onCancelReplyQuote,
  wave,
  dropId,
  submitDrop,
  onClose,
  termsSignatureFlowEnabled = true,
}: QuorumProposalDropModalProps) {
  const isPhone = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  const contentRef = useRef<HTMLDivElement>(null);
  const stepTitleRef = useRef<HTMLHeadingElement>(null);
  const { isApp } = useDeviceInfo();
  const locale = useBrowserLocale();
  const nativeCompetition = presentationCompetition(wave);
  const [acceptedTermsVersion, setAcceptedTermsVersion] = useState<
    number | null
  >(null);
  const nativeTerms = nativeCompetition?.participation.terms ?? null;
  const termsAccepted =
    !nativeTerms || acceptedTermsVersion === nativeCompetition?.config_version;
  const { isSafeWallet, address } = useSeizeConnectContext();
  const { requestAuth, setToast, connectedProfile } = useContext(AuthContext);
  const { addOptimisticDrop } = useContext(ReactQueryWrapperContext);
  const { processIncomingDrop } = useMyStreamActions();
  const { signDrop } = useDropSignature();
  const chainWaves = useChainWavesActive();
  const [values, setValues] = useState<QuorumProposalFormValues>(
    EMPTY_QUORUM_PROPOSAL_FORM_VALUES
  );
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [showValidation, setShowValidation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showDiscardConfirmation, setShowDiscardConfirmation] = useState(false);
  const hasProposalContent = useMemo(
    () => hasQuorumProposalContent(values),
    [values]
  );
  const proposalMarkdown = useMemo(
    () => buildQuorumProposalMarkdown(values),
    [values]
  );
  const currentStep = QUORUM_PROPOSAL_STEPS[currentStepIndex];
  const isLastStep = currentStepIndex === QUORUM_PROPOSAL_STEPS.length - 1;
  const preview = useMemo(
    () => (isLastStep ? buildQuorumProposalContent(values) : null),
    [isLastStep, values]
  );

  const updateField = useCallback(
    <T extends keyof QuorumProposalFormValues>(
      field: T,
      value: QuorumProposalFormValues[T]
    ) => {
      setValues((current) => ({
        ...current,
        [field]: value,
      }));
    },
    []
  );

  const getUpdatedDropRequest = useEntryRequestSigner({
    participation: wave.participation,
    unsigned: nativeCompetition !== null,
    signDrop,
    toChain: chainWaves,
    locale,
    setToast,
  });

  const hideMobileKeyboard = useCallback(() => {
    if (!isApp) {
      return;
    }

    void (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (Capacitor.getPlatform() !== "android") {
          return;
        }
        const { Keyboard } = await import("@capacitor/keyboard");
        await Keyboard.hide();
      } catch {
        // Ignore keyboard cleanup failures.
      }
    })();
  }, [isApp]);

  const onSubmitSuccess = useCallback(() => {
    setValues(EMPTY_QUORUM_PROPOSAL_FORM_VALUES);
    setCurrentStepIndex(0);
    setShowValidation(false);
    setSubmitting(false);
    onClose();
  }, [onClose]);

  const submitQuorumProposalDrop = useCallback(async () => {
    if (submitting || !termsAccepted) {
      return;
    }

    if (!hasProposalContent) {
      setShowValidation(true);
      return;
    }

    setSubmitting(true);
    let queuedForSubmit = false;

    try {
      const { success } = await requestAuth();
      if (!success) {
        return;
      }

      const quotedDrop =
        activeDrop?.action === ActiveDropAction.QUOTE
          ? {
              drop_id: activeDrop.drop.id,
              drop_part_id: activeDrop.partId,
            }
          : null;
      const replyTo =
        activeDrop?.action === ActiveDropAction.REPLY
          ? {
              drop_id: activeDrop.drop.id,
              drop_part_id: activeDrop.partId,
            }
          : undefined;

      // The client_drop_id is part of the signed payload.
      const requestBody = withClientDropId({
        wave_id: wave.id,
        ...(replyTo ? { reply_to: replyTo } : {}),
        drop_type: ApiDropType.Participatory,
        title: null,
        parts: [
          {
            content: proposalMarkdown,
            quoted_drop: quotedDrop,
            media: [],
          },
        ],
        referenced_nfts: [],
        mentioned_users: [],
        mentioned_waves: [],
        metadata: [],
        signature: null,
        is_safe_signature: isSafeWallet,
        signer_address: address ?? "",
      });

      const updatedDropRequest = await getUpdatedDropRequest(requestBody);
      if (!updatedDropRequest) {
        return;
      }

      const optimisticDrop = getOptimisticDrop(
        updatedDropRequest,
        connectedProfile,
        wave,
        activeDrop,
        ApiDropType.Participatory
      );

      if (optimisticDrop) {
        void addOptimisticDrop({ drop: optimisticDrop });
        setTimeout(() => {
          void processIncomingDrop(
            optimisticDrop,
            ProcessIncomingDropType.DROP_INSERT
          );
        }, 0);
      }

      const active = document.activeElement;
      if (active instanceof HTMLElement) {
        active.blur();
      }
      hideMobileKeyboard();

      submitDrop({
        drop: updatedDropRequest,
        dropId: optimisticDrop?.id ?? null,
        onSuccess: onSubmitSuccess,
        onError: () => setSubmitting(false),
      });
      queuedForSubmit = true;
    } catch (error) {
      setToast({
        type: "error",
        title: t(locale, "waves.quorumProposal.submitFailedTitle"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    } finally {
      if (!queuedForSubmit) {
        setSubmitting(false);
      }
    }
  }, [
    locale,
    submitting,
    termsAccepted,
    hasProposalContent,
    requestAuth,
    activeDrop,
    wave,
    proposalMarkdown,
    isSafeWallet,
    address,
    getUpdatedDropRequest,
    connectedProfile,
    addOptimisticDrop,
    processIncomingDrop,
    hideMobileKeyboard,
    submitDrop,
    onSubmitSuccess,
    setToast,
  ]);

  const onSubmitClick = useCallback(() => {
    void submitQuorumProposalDrop();
  }, [submitQuorumProposalDrop]);

  const canClose = () => {
    if (submitting) return false;
    if (!Object.values(values).some(Boolean)) return true;
    setShowDiscardConfirmation(true);
    return false;
  };

  const requestClose = () => {
    if (canClose()) onClose();
  };

  const discardChanges = () => {
    if (submitting) return;
    setShowDiscardConfirmation(false);
    setValues(EMPTY_QUORUM_PROPOSAL_FORM_VALUES);
    setCurrentStepIndex(0);
    setShowValidation(false);
    setAcceptedTermsVersion(null);
    onClose();
  };

  const changeStep = (index: number) => {
    setCurrentStepIndex(index);
    if (contentRef.current) contentRef.current.scrollTop = 0;
    stepTitleRef.current?.focus({ preventScroll: true });
  };

  const renderField = (field: QuorumProposalField): React.ReactNode => {
    if (field.type === "urgency") {
      return (
        <label key={field.name} className="tw-block">
          <span className="tw-mb-2 tw-block tw-text-sm tw-font-semibold tw-text-iron-100">
            {t(locale, field.labelKey)}
          </span>
          <select
            value={values.urgency}
            onChange={(event) =>
              updateField(
                "urgency",
                event.target.value as QuorumProposalUrgency
              )
            }
            className={`${getDropdownTriggerClasses({ variant: "regular", metrics: { height: 44, x: 12, text: "sm" } })} tw-form-select tw-block tw-w-full`}
          >
            <option value="">
              {t(locale, "waves.composition.quorumProposal.urgency.select")}
            </option>
            <option value="Low">
              {t(locale, "waves.composition.quorumProposal.urgency.low")}
            </option>
            <option value="Medium">
              {t(locale, "waves.composition.quorumProposal.urgency.medium")}
            </option>
            <option value="High">
              {t(locale, "waves.composition.quorumProposal.urgency.high")}
            </option>
          </select>
        </label>
      );
    }

    return (
      <label key={field.name} className="tw-block">
        <span className="tw-mb-2 tw-block tw-text-sm tw-font-semibold tw-text-iron-100">
          {t(locale, field.labelKey)}
        </span>
        <textarea
          value={values[field.name]}
          onChange={(event) => updateField(field.name, event.target.value)}
          rows={field.rows ?? 4}
          placeholder={t(locale, field.placeholderKey)}
          className="tw-form-textarea tw-block tw-w-full tw-resize-y tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-px-3 tw-py-2.5 tw-text-sm tw-leading-6 tw-text-iron-50 tw-ring-1 tw-ring-inset tw-ring-iron-700 placeholder:tw-text-iron-500 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 touch-only:tw-resize-none max-md:tw-resize-none"
        />
      </label>
    );
  };

  if (!isOpen || !currentStep) return null;

  const stepCount = QUORUM_PROPOSAL_STEPS.length;
  const stepPositionText = t(locale, "waves.create.progress.step", {
    current: currentStepIndex + 1,
    total: stepCount,
  });

  return (
    <>
      <MobileWrapperDialog
        isOpen
        title={t(locale, "waves.submissionButtonLabel.defaultCreateProposal")}
        eyebrow="QUORUM"
        onClose={requestClose}
        onBeforeDragClose={canClose}
        busy={submitting}
        closeLabel={t(locale, "common.closeModal")}
        closeOnBackdropClick
        preserveFocusOnEscape
        tall
        fixedHeight={isPhone}
        tabletModal
        maxWidthClass="md:tw-max-w-2xl"
        noPadding
        scrollableContent={false}
        headerVariant="minimal"
        headerClassName="tw-pt-4"
        headerCloseButtonClassName="!tw-mr-0"
        titleClassName="!tw-text-base !tw-font-semibold !tw-tracking-normal"
        footer={
          <div className="tw-flex tw-shrink-0 tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/[0.08] tw-bg-iron-950 tw-px-4 tw-pb-[max(calc(env(safe-area-inset-bottom,0px)_-_0.5rem),0.5rem)] tw-pt-4 md:tw-px-6 md:tw-pb-4">
            {currentStepIndex > 0 && (
              <Button
                onClick={() => changeStep(currentStepIndex - 1)}
                disabled={submitting}
                variant="secondary"
                size="md"
              >
                <ArrowLeftIcon aria-hidden="true" className="tw-size-4" />
                {t(locale, "common.back")}
              </Button>
            )}
            {isLastStep ? (
              <Button
                onClick={onSubmitClick}
                loading={submitting}
                disabled={submitting || !hasProposalContent || !termsAccepted}
                variant="primary"
                size="md"
                className="tw-ml-auto"
              >
                <span>
                  {t(locale, "waves.composition.quorumProposal.submitProposal")}
                </span>
              </Button>
            ) : (
              <Button
                onClick={() => changeStep(currentStepIndex + 1)}
                disabled={submitting}
                variant="primary"
                size="md"
                className="tw-ml-auto"
              >
                <span>{t(locale, "common.nextStep")}</span>
              </Button>
            )}
          </div>
        }
      >
        <div className="tw-shrink-0 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/[0.06] tw-px-4 tw-py-3 md:tw-px-6">
          <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-3">
            <h3
              ref={stepTitleRef}
              tabIndex={-1}
              className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50"
            >
              {t(locale, currentStep.titleKey)}
            </h3>
            <span className="tw-shrink-0 tw-text-xs tw-font-medium tw-text-iron-400">
              {stepPositionText}
            </span>
          </div>
          <progress
            aria-label={t(locale, "waves.quorumProposal.progress")}
            aria-valuetext={stepPositionText}
            max={stepCount}
            value={currentStepIndex + 1}
            className="tw-mt-2 tw-block tw-h-1 tw-w-full tw-appearance-none tw-overflow-hidden tw-rounded-full tw-border-0 tw-bg-iron-800 [&::-moz-progress-bar]:tw-rounded-full [&::-moz-progress-bar]:tw-bg-primary-500 [&::-webkit-progress-bar]:tw-bg-iron-800 [&::-webkit-progress-value]:tw-rounded-full [&::-webkit-progress-value]:tw-bg-primary-500"
          />
        </div>

        <div
          ref={contentRef}
          className="tw-min-h-0 tw-flex-1 tw-scroll-py-4 tw-overflow-y-auto tw-overscroll-contain tw-px-4 tw-py-4 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 md:tw-px-6"
        >
          <p className="tw-mb-4 tw-mt-0 tw-text-sm tw-text-iron-400">
            {t(locale, currentStep.descriptionKey)}
          </p>
          <CreateDropReplyingWrapper
            activeDrop={activeDrop}
            submitting={submitting}
            onCancelReplyQuote={onCancelReplyQuote}
            dropId={dropId}
          />

          {currentStepIndex === 0 && (
            <p className="tw-mb-5 tw-mt-0 tw-rounded-xl tw-bg-white/[0.035] tw-px-3.5 tw-py-3 tw-text-[13px]/5 tw-text-iron-400">
              {t(
                locale,
                "waves.composition.quorumProposal.quorumValidationExplanation"
              )}
            </p>
          )}

          <div className="tw-grid tw-gap-5">
            {currentStep.fields.map(renderField)}
          </div>

          {preview && (
            <div className="tw-mt-5">
              <h3 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50">
                {t(locale, "waves.quorumProposal.preview")}
              </h3>
              <QuorumProposalCompactContent
                {...PREVIEW_MARKDOWN_PROPS}
                proposal={preview}
                allowEscapePropagation
              />
            </div>
          )}

          {nativeTerms && isLastStep && (
            <div className="tw-mt-4 tw-space-y-3 tw-text-sm tw-text-iron-300">
              <p className="tw-whitespace-pre-wrap">{nativeTerms}</p>
              <label className="tw-flex tw-items-start tw-gap-3">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  disabled={submitting}
                  onChange={(event) =>
                    setAcceptedTermsVersion(
                      event.target.checked
                        ? (nativeCompetition?.config_version ?? null)
                        : null
                    )
                  }
                />
                <span>{t(locale, "competitions.terms")}</span>
              </label>
            </div>
          )}
          {showValidation && !hasProposalContent && (
            <p className="tw-mb-0 tw-mt-4 tw-text-sm tw-font-medium tw-text-error">
              {t(locale, "waves.composition.quorumProposal.addProposalField")}
            </p>
          )}
        </div>

        {showDiscardConfirmation && (
          <MobileWrapperConfirmationDialog
            isOpen
            onClose={() => setShowDiscardConfirmation(false)}
            onConfirm={discardChanges}
            title={t(locale, "waves.create.dialog.discardTitle")}
            message={t(locale, "waves.quorumProposal.discardMessage")}
            cancelText={t(locale, "waves.create.dialog.keepEditing")}
            confirmText={t(locale, "waves.create.dialog.discardConfirm")}
            confirmVariant="destructive"
            zIndexClassName="tw-z-[1200]"
          />
        )}
      </MobileWrapperDialog>
      <TermsSignatureFlow enabled={termsSignatureFlowEnabled} />
    </>
  );
}
