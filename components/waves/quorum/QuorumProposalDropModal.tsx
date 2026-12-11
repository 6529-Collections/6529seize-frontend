"use client";

import { getDropdownTriggerClasses } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { presentationCompetition } from "@/helpers/competition-presentation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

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
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { useDropSignature } from "@/hooks/drops/useDropSignature";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { chainEntryMaySign } from "@/components/waves/create-drop-content/chainEntryMaySign";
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
  readonly title: string;
  readonly description: string;
  readonly fields: readonly QuorumProposalField[];
}

type QuorumProposalField =
  | {
      readonly type: "textarea";
      readonly name: keyof Omit<QuorumProposalFormValues, "urgency">;
      readonly label: string;
      readonly placeholder: string;
      readonly rows?: number | undefined;
    }
  | {
      readonly type: "urgency";
      readonly name: "urgency";
      readonly label: string;
    };

const QUORUM_PROPOSAL_STEPS: readonly QuorumProposalStep[] = [
  {
    title: "Title & Summary",
    description: "Set the proposal name and the shortest useful explanation.",
    fields: [
      {
        type: "textarea",
        name: "title",
        label: "Title",
        placeholder: "QUORUM Proposal Template (Governance)",
        rows: 2,
      },
      {
        type: "textarea",
        name: "summary",
        label: "Summary",
        placeholder: "What is being proposed and why it matters.",
        rows: 4,
      },
    ],
  },
  {
    title: "Problem & Solution",
    description: "Make the need and the proposed change easy to compare.",
    fields: [
      {
        type: "textarea",
        name: "problemStatement",
        label: "Problem Statement",
        placeholder: "What problem are we solving?",
        rows: 5,
      },
      {
        type: "textarea",
        name: "proposedSolution",
        label: "Proposed Solution",
        placeholder: "What changes if this is implemented?",
        rows: 5,
      },
    ],
  },
  {
    title: "Working Spec",
    description: "Describe what needs to be built in practical terms.",
    fields: [
      {
        type: "textarea",
        name: "coreFeatures",
        label: "Core features",
        placeholder: "Feature 1, feature 2, feature 3...",
      },
      {
        type: "textarea",
        name: "userFlow",
        label: "User flow",
        placeholder: "Step-by-step user path.",
      },
      {
        type: "textarea",
        name: "edgeCases",
        label: "Edge cases",
        placeholder: "What if...",
      },
      {
        type: "textarea",
        name: "scopeBoundaries",
        label: "What is NOT included",
        placeholder: "Scope boundaries.",
      },
    ],
  },
  {
    title: "Path & Priority",
    description: "State the implementation path and priority signal.",
    fields: [
      {
        type: "textarea",
        name: "implementationPath",
        label: "Implementation Path",
        placeholder: "Step 1, step 2, step 3.",
      },
      {
        type: "textarea",
        name: "whoBenefits",
        label: "Who benefits",
        placeholder: "Primary beneficiaries.",
      },
      {
        type: "textarea",
        name: "whatImproves",
        label: "What improves",
        placeholder: "Outcome or operational improvement.",
      },
      {
        type: "urgency",
        name: "urgency",
        label: "Urgency level",
      },
    ],
  },
  {
    title: "Success & Risks",
    description: "Define what success looks like and what could go wrong.",
    fields: [
      {
        type: "textarea",
        name: "observableOutcome",
        label: "Observable outcome",
        placeholder: "What visible result confirms this worked?",
      },
      {
        type: "textarea",
        name: "measurableSignal",
        label: "Measurable signal",
        placeholder: "Metric or signal, if possible.",
      },
      {
        type: "textarea",
        name: "risksTradeoffs",
        label: "Risks & Trade-offs",
        placeholder: "Technical, UX, governance, or priority risks.",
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

  const getUpdatedDropRequest = useCallback(
    async (
      requestBody: ApiCreateDropRequest
    ): Promise<ApiCreateDropRequest | null> => {
      if (nativeCompetition || !wave.participation.signature_required) {
        return requestBody;
      }
      if (
        !(await chainEntryMaySign({ toChain: chainWaves, locale, setToast }))
      ) {
        return null;
      }

      if (!wave.participation.terms) {
        const { success, signature, signatureMessage } = await signDrop({
          drop: requestBody,
          termsOfService: null,
        });

        if (!success || !signature) {
          return null;
        }

        return {
          ...requestBody,
          signature,
          ...(signatureMessage ? { signature_message: signatureMessage } : {}),
        };
      }

      return new Promise<ApiCreateDropRequest | null>((resolve) => {
        const handleSigningComplete = (result: {
          success: boolean;
          signature?: string | undefined;
          signatureMessage?: string | undefined;
        }) => {
          if (!result.success || !result.signature) {
            resolve(null);
            return;
          }

          resolve({
            ...requestBody,
            signature: result.signature,
            ...(result.signatureMessage
              ? { signature_message: result.signatureMessage }
              : {}),
          });
        };

        const event = new CustomEvent("showTermsModal", {
          detail: {
            drop: requestBody,
            termsOfService: wave.participation.terms,
            onComplete: handleSigningComplete,
          },
        });
        document.dispatchEvent(event);
      });
    },
    [
      nativeCompetition,
      wave.participation.signature_required,
      wave.participation.terms,
      signDrop,
      chainWaves,
      locale,
      setToast,
    ]
  );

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
        title: "Couldn't submit this proposal.",
        description: "Please try again.",
        details: getToastErrorDetails(error),
      });
    } finally {
      if (!queuedForSubmit) {
        setSubmitting(false);
      }
    }
  }, [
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
            {field.label}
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
            <option value="">Select urgency</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
        </label>
      );
    }

    return (
      <label key={field.name} className="tw-block">
        <span className="tw-mb-2 tw-block tw-text-sm tw-font-semibold tw-text-iron-100">
          {field.label}
        </span>
        <textarea
          value={values[field.name]}
          onChange={(event) => updateField(field.name, event.target.value)}
          rows={field.rows ?? 4}
          placeholder={field.placeholder}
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
        title="Create Proposal"
        eyebrow="QUORUM"
        onClose={requestClose}
        onBeforeDragClose={canClose}
        busy={submitting}
        closeLabel="Close modal"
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
                Back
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
                <span>Submit Proposal</span>
              </Button>
            ) : (
              <Button
                onClick={() => changeStep(currentStepIndex + 1)}
                disabled={submitting}
                variant="primary"
                size="md"
                className="tw-ml-auto"
              >
                <span>Next</span>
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
              {currentStep.title}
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
            {currentStep.description}
          </p>
          <CreateDropReplyingWrapper
            activeDrop={activeDrop}
            submitting={submitting}
            onCancelReplyQuote={onCancelReplyQuote}
            dropId={dropId}
          />

          {currentStepIndex === 0 && (
            <p className="tw-mb-5 tw-mt-0 tw-rounded-xl tw-bg-white/[0.035] tw-px-3.5 tw-py-3 tw-text-[13px]/5 tw-text-iron-400">
              QUORUM validates proposals that are ready for implementation. Once
              a proposal reaches the required votes, it can move into production
              planning without a second vote.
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
              Add at least one proposal field before submitting.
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
