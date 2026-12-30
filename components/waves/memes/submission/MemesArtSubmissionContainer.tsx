"use client";

import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import useKeyboardFocusScroll from "@/components/waves/create-wave/hooks/useKeyboardFocusScroll";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/memes-submission";
import { t } from "@/i18n/messages";
import { getAuthStateFingerprint } from "@/services/auth/auth-token-fingerprint";
import { getAuthJwt, getWalletAddress } from "@/services/auth/auth.utils";
import { ChainEntryEditOpenedOn } from "@/components/chain-waves/ChainEntryEditOpenedOn";
import {
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FC,
  type ReactNode,
  type Ref,
} from "react";
import { MemesArtSubmissionShell } from "./MemesArtSubmissionShell";
import { MemesArtSubmissionStepContent } from "./MemesArtSubmissionStepContent";
import { ResubmitAcknowledgement } from "./ResubmitAcknowledgement";
import {
  ResubmitDeleteConfirmation,
  type ResubmitOriginalAction,
} from "./ResubmitDeleteConfirmation";
import MemesSubmissionDocumentation, {
  type MemesSubmissionDocumentationHandle,
} from "./MemesSubmissionDocumentation";
import { SubmissionStep } from "./types/Steps";
import { useArtworkSubmissionForm } from "./hooks/useArtworkSubmissionForm";
import type { RestoredArtworkDraft } from "./hooks/artworkSubmissionDraft";
import {
  useMemesSubmissionDraft,
  type MemesSubmissionDraftScope,
} from "./hooks/useMemesSubmissionDraft";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import { applyMainStagePreviewDefaults } from "./utils/mainStageTraits";
import { presentationCompetition } from "@/helpers/competition-presentation.helpers";
import {
  isChainSubmittedArtwork,
  useArtworkSubmissionMutation,
  type SubmittedArtwork,
} from "./hooks/useArtworkSubmissionMutation";
import { useMemesSubmissionIdentity } from "./hooks/useMemesSubmissionIdentity";
import { useResubmissionDelete } from "./hooks/useResubmissionDelete";
import type { SubmissionPhase } from "./ui/SubmissionProgress";
import { buildPreviewDrop } from "./utils/buildPreviewDrop";
import { buildMemesSubmissionDraftFromDrop } from "./utils/submissionDraft";
import { createProposalCardThumbnail } from "@/lib/proposal-card/thumbnail";
import type { CompetitionEntryEditTarget as EditTarget } from "@/hooks/competitions/useCompetitionEntrySubmit";
import {
  EntryEditFormFrame,
  EntryEditLiveStatus,
} from "./edit/EntryEditFormFrame";
import {
  getEntryEditOutcome,
  getSubmissionFormCopy,
} from "./edit/entryEditPresentation";
import { getSubmissionMode, isMissingEditTarget } from "./edit/entryEditWindow";
import { useEntryEditSave } from "./edit/useEntryEditSave";
import {
  useEditableSubmissionIdentity,
  useEntryEditMinutesLeft,
} from "./edit/useEntryEditWindow";

export interface MemesArtSubmissionHandle {
  readonly requestClose: () => void;
}

interface MemesArtSubmissionContainerProps {
  readonly ref?: Ref<MemesArtSubmissionHandle> | undefined;
  readonly draftScope?: MemesSubmissionDraftScope | undefined;
  readonly restoredDraft?: RestoredArtworkDraft | undefined;
  readonly onClose: () => void;
  readonly wave: ApiWave;
  readonly sourceDrop?: ExtendedDrop | undefined;
  readonly onSourceDropDeleted?: (() => void) | undefined;
  /** Edit the entry of `sourceDrop` in place instead of resubmitting it. */
  readonly editing?: boolean | undefined;
}

/**
 * MemesArtSubmissionContainer - Main container component for the artwork submission flow
 *
 * This component has been simplified by:
 * 1. Moving form state management to a custom hook with reducer pattern
 * 2. Extracting the modal layout to a separate component
 * 3. Using an enum with a component map for cleaner step routing
 * 4. Using direct component composition instead of component injection
 * 5. Using a separate mutation hook for API submission
 * 6. Using a dedicated progress component for visual feedback
 */
/**
 * What the resubmission screen says while the new version on the 6529
 * Network isn't final: refused in a final block, in a block, or in none.
 */
const resubmissionHoldAction = (
  inBlock: boolean,
  failed: boolean
): ResubmitOriginalAction => {
  if (failed) {
    return "failed";
  }
  return inBlock ? "in_block" : "pending";
};

const MemesArtSubmissionContainer: FC<MemesArtSubmissionContainerProps> = ({
  ref,
  draftScope,
  restoredDraft,
  onClose,
  wave,
  sourceDrop,
  onSourceDropDeleted,
  editing = false,
}) => {
  const keyboardFocusContainerRef = useRef<HTMLDivElement>(null);
  useKeyboardFocusScroll(keyboardFocusContainerRef);
  useLayoutEffect(() => {
    // The completed draft read replaces the loading shell's focused close button.
    if (draftScope && document.activeElement === document.body) {
      keyboardFocusContainerRef.current
        ?.querySelector<HTMLElement>("[data-autofocus]")
        ?.focus({ preventScroll: true });
    }
  }, [draftScope]);

  const initialDraft = useMemo(
    () =>
      sourceDrop ? buildMemesSubmissionDraftFromDrop(sourceDrop) : undefined,
    [sourceDrop]
  );
  const { isEdit, isResubmission, editDeadline } = getSubmissionMode(
    sourceDrop,
    editing
  );
  // The panel of a moved wave's entry opens its edit with the version it was
  // filled from: that edit goes to the 6529 Network and pays a fee.
  const editOnNetwork = useContext(ChainEntryEditOpenedOn) !== null;
  const [hasAcknowledgedResubmission, setHasAcknowledgedResubmission] =
    useState(!isResubmission);

  // Use the form hook to manage all state. An edit keeps the terms accepted
  // when submitting, so it opens on the artwork; a new entry starts on terms.
  const agreement = { waveId: wave.id, terms: wave.participation.terms };
  const form = useArtworkSubmissionForm(
    agreement,
    initialDraft,
    restoredDraft,
    isEdit ? agreement : undefined
  );
  const { handleBackToArtwork, setAdditionalMedia } = form;
  const { connectedProfile, activeProfileProxy, setToast } = useAuth();
  const { isSafeWallet } = useSeizeConnectContext();
  const editMinutesLeft = useEntryEditMinutesLeft(editDeadline);
  const identity = useEditableSubmissionIdentity(
    useMemesSubmissionIdentity(wave, { editing: isEdit }),
    isEdit && editMinutesLeft === 0
  );
  const locale = useBrowserLocale();
  // The entry an edit replaces, set right before the submit it belongs to.
  const editTargetRef = useRef<EditTarget | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isPreparingPreview, setIsPreparingPreview] = useState(false);
  const previewThumbnailUrl = useRef<string | null>(null);
  const previewGeneration = useRef(0);
  useEffect(
    () => () => {
      previewGeneration.current += 1;
      if (previewThumbnailUrl.current)
        URL.revokeObjectURL(previewThumbnailUrl.current);
    },
    [wave.id, wave.participation.terms]
  );
  const [previewDrop, setPreviewDrop] = useState<ExtendedDrop | null>(null);
  const documentationRef = useRef<MemesSubmissionDocumentationHandle>(null);
  const documentationWallet = (
    getWalletAddress() ?? identity.address
  )?.toLowerCase();
  const documentationActor = `${connectedProfile?.id ?? "signed-out"}:${activeProfileProxy?.id ?? "direct"}:${documentationWallet ?? "no-wallet"}`;
  const [documentationStartedBy, setDocumentationStartedBy] = useState<
    string | null
  >(null);
  const hasDocumentation = documentationStartedBy === documentationActor;
  // Use the mutation hook for submission
  const {
    submitArtwork,
    uploadProgress,
    submissionPhase,
    submissionError,
    submissionErrorCode,
    signingOutcome,
    isSubmitting,
  } = useArtworkSubmissionMutation(presentationCompetition(wave));
  const handleDraftRemovalFailure = useCallback(() => {
    setToast({
      type: "error",
      message: t(locale, "memes.submission.draft.removeFailed"),
    });
  }, [locale, setToast]);
  const { clearDraft, storageFailed } = useMemesSubmissionDraft(
    draftScope,
    form.draft,
    restoredDraft,
    submissionPhase === "success",
    handleDraftRemovalFailure
  );
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const lastFocusedInForm = useRef<HTMLElement | null>(null);
  const keepEditing = () => {
    setConfirmDiscard(false);
    const target = lastFocusedInForm.current;
    globalThis.requestAnimationFrame(() => {
      const focusTarget = target?.isConnected
        ? target
        : keyboardFocusContainerRef.current?.querySelector<HTMLElement>(
            "[data-autofocus]"
          );
      focusTarget?.focus({ preventScroll: true });
    });
  };
  const preparingClose = useRef(false);
  const closeSubmission = useCallback(() => {
    clearDraft();
    onClose();
  }, [clearDraft, onClose]);
  const prepareClose = useCallback(() => {
    if (preparingClose.current) return;
    const preparation = documentationRef.current?.prepareClose();
    if (!preparation) {
      closeSubmission();
      return;
    }
    preparingClose.current = true;
    void preparation.then((saved) => {
      preparingClose.current = false;
      if (saved) closeSubmission();
    });
  }, [closeSubmission]);
  const requestClose = useCallback(() => {
    if (preparingClose.current) return;
    if (draftScope && form.draft && submissionPhase !== "success") {
      setConfirmDiscard(true);
      return;
    }
    prepareClose();
  }, [draftScope, form.draft, prepareClose, submissionPhase]);
  useImperativeHandle(ref, () => ({ requestClose }), [requestClose]);

  const {
    replacementDrop,
    replacementPending,
    replacementInBlock,
    replacementFailed,
    withdrawsOriginal,
    isDeletingOriginal,
    deleteOriginalError,
    handleResubmissionSuccess,
    handleDeleteOriginalClick,
    handleKeepBoth,
  } = useResubmissionDelete({
    sourceDrop: isResubmission ? sourceDrop : undefined,
    onClose: requestClose,
    onSourceDropDeleted,
  });

  // Auto-close on successful submission after a short delay
  useEffect(() => {
    if (isResubmission || hasDocumentation) return;
    if (submissionPhase !== "success") return;
    const timer = setTimeout(() => {
      closeSubmission();
    }, 1200); // Brief delay to show success state

    return () => clearTimeout(timer);
  }, [isResubmission, hasDocumentation, submissionPhase, closeSubmission]);

  const resetPreviewState = useCallback(() => {
    previewGeneration.current += 1;
    if (previewThumbnailUrl.current) {
      URL.revokeObjectURL(previewThumbnailUrl.current);
      previewThumbnailUrl.current = null;
    }
    setIsPreparingPreview(false);
    setIsPreviewMode(false);
    setPreviewDrop(null);
  }, []);

  const handleContinueFromTerms = useCallback(() => {
    resetPreviewState();
    form.handleContinueFromTerms();
  }, [form, resetPreviewState]);

  const handleArtworkCommentaryMediaChange = useCallback(
    (media: string[]) => {
      setAdditionalMedia({ artwork_commentary_media: media });
    },
    [setAdditionalMedia]
  );

  const handlePreviewImageChange = useCallback(
    (url: string) => {
      setAdditionalMedia({ preview_image: url });
    },
    [setAdditionalMedia]
  );

  const handlePromoVideoChange = useCallback(
    (url: string) => {
      setAdditionalMedia({ promo_video: url });
    },
    [setAdditionalMedia]
  );

  // Phase change handler
  const handlePhaseChange = useCallback((phase: SubmissionPhase) => {
    // Any additional phase-specific handling can be done here
    console.warn(`Submission phase changed to: ${phase}`);
  }, []);

  const handleOpenPreview = useCallback(async () => {
    const generation = ++previewGeneration.current;
    const { imageUrl, traits, operationalData, isAdditionalActionPromised } =
      form.getSubmissionData();
    const media = form.getMediaSelection();

    setIsPreparingPreview(true);
    try {
      let previewMedia = media;
      if (form.proposalFrame) {
        const mimeType =
          media.selectedFile?.type ??
          media.existingMedia?.mimeType ??
          media.externalMimeType;
        const source =
          operationalData.additional_media.preview_image ||
          (mimeType.startsWith("image/") ? imageUrl : "");
        if (!source)
          throw new Error(t(locale, "memes.proposalFrame.missingPreview"));
        const thumbnail = await createProposalCardThumbnail(
          source,
          form.proposalFrame
        );
        if (generation !== previewGeneration.current) return;
        if (previewThumbnailUrl.current)
          URL.revokeObjectURL(previewThumbnailUrl.current);
        const url = URL.createObjectURL(thumbnail);
        previewThumbnailUrl.current = url;
        previewMedia = {
          ...media,
          mediaSource: "upload",
          selectedFile: null,
          existingMedia: { url, mimeType: "image/png" },
        };
      }
      setPreviewDrop(
        buildPreviewDrop({
          wave,
          traits: applyMainStagePreviewDefaults(
            traits,
            presentationCompetition(wave)?.main_stage_trait_rules
          ),
          operationalData,
          isAdditionalActionPromised,
          mediaSelection: previewMedia,
          uploadArtworkUrl: imageUrl,
          connectedProfile,
        })
      );
      setIsPreviewMode(true);
    } catch (error) {
      if (generation !== previewGeneration.current) return;
      setToast({
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : t(locale, "memes.proposalFrame.previewError"),
      });
    } finally {
      if (generation === previewGeneration.current)
        setIsPreparingPreview(false);
    }
  }, [connectedProfile, form, wave, setToast, locale]);

  const handleBackToEdit = useCallback(() => {
    resetPreviewState();
  }, [resetPreviewState]);

  const handleBackFromAdditionalInfo = useCallback(() => {
    resetPreviewState();
    handleBackToArtwork();
  }, [handleBackToArtwork, resetPreviewState]);

  const handleResubmissionSubmitted = useCallback(
    async (drop: SubmittedArtwork) => {
      await handleResubmissionSuccess(drop);
      resetPreviewState();
    },
    [handleResubmissionSuccess, resetPreviewState]
  );

  // Handle final submission
  const handleSubmit = useCallback(async () => {
    // Read before any await: submitEdit clears it once this call settles.
    const editTarget = editTargetRef.current ?? undefined;
    // An edit without its entry must never fall through to a new entry.
    if (isMissingEditTarget(isEdit, editTarget)) return null;
    const signerAddress = identity.address;
    const authWalletAddress = getWalletAddress();
    if (
      !identity.canSubmit ||
      !signerAddress ||
      authWalletAddress?.toLowerCase() !== signerAddress.toLowerCase()
    ) {
      setToast({
        message: t(locale, "memes.submission.identity.changedBeforeSubmit"),
        type: "error",
      });
      return null;
    }
    const expectedAuthStateFingerprint = getAuthStateFingerprint({
      walletAddress: authWalletAddress,
      jwt: getAuthJwt(),
    });

    // Get submission data including all traits
    const {
      traits,
      operationalData,
      isAdditionalActionPromised,
      acceptedAgreement,
      collaborators,
      proposalFrame,
    } = form.getSubmissionData();
    if (
      acceptedAgreement?.waveId !== wave.id ||
      acceptedAgreement.terms !== wave.participation.terms
    ) {
      resetPreviewState();
      setToast({
        message: t(locale, "memes.submission.agreement.reviewRequired"),
        type: "error",
      });
      return null;
    }
    const media = form.getMediaSelection();
    const onSubmitted = async (drop: SubmittedArtwork | null) => {
      if (drop) clearDraft();
      if (
        drop &&
        // 6529.io links documentation to a drop it holds: its source-links
        // route looks the drop up by id and refuses one it doesn't have. An
        // entry on the 6529 Network has no 6529.io drop until 6529.io's
        // index lists it, so there is nothing to link it to yet.
        !isChainSubmittedArtwork(drop) &&
        getAuthStateFingerprint({
          walletAddress: getWalletAddress(),
          jwt: getAuthJwt(),
        }) === expectedAuthStateFingerprint
      ) {
        documentationRef.current?.onDropSubmitted(drop.id);
      }
      if (drop && isChainSubmittedArtwork(drop) && hasDocumentation) {
        // Longer than an info toast's 3 seconds: it says where the notes are.
        setToast({
          message: t(locale, "memes.submission.documentation.notLinked"),
          type: "info",
          autoClose: 10_000,
        });
      }
      if (drop && isResubmission) {
        await handleResubmissionSubmitted(drop);
      }

      return drop;
    };

    if (media.mediaSource === "upload") {
      if (!media.selectedFile && !media.existingMedia) {
        return null;
      }

      const result = await submitArtwork(
        {
          ...(media.selectedFile ? { imageFile: media.selectedFile } : {}),
          proposalFrame,
          collaborators,
          ...(media.existingMedia
            ? { existingMedia: media.existingMedia }
            : {}),
          traits,
          operationalData,
          isAdditionalActionPromised,
          waveId: acceptedAgreement.waveId,
          waveName: wave.name,
          termsOfService: acceptedAgreement.terms,
          editTarget,
        },
        signerAddress,
        isSafeWallet,
        {
          onPhaseChange: handlePhaseChange,
          expectedAuthStateFingerprint,
          identityChangedMessage: t(
            locale,
            "memes.submission.identity.changedBeforeSubmit"
          ),
        }
      );
      return onSubmitted(result);
    }

    if (!media.isExternalValid) {
      return null;
    }

    const result = await submitArtwork(
      {
        externalMedia: {
          url: media.externalUrl,
          mimeType: media.externalMimeType,
        },
        proposalFrame,
        collaborators,
        traits,
        operationalData,
        isAdditionalActionPromised,
        waveId: acceptedAgreement.waveId,
        waveName: wave.name,
        termsOfService: acceptedAgreement.terms,
        editTarget,
      },
      signerAddress,
      isSafeWallet,
      {
        onPhaseChange: handlePhaseChange,
        expectedAuthStateFingerprint,
        identityChangedMessage: t(
          locale,
          "memes.submission.identity.changedBeforeSubmit"
        ),
      }
    );
    return onSubmitted(result);
  }, [
    clearDraft,
    form,
    handlePhaseChange,
    handleResubmissionSubmitted,
    hasDocumentation,
    isEdit,
    isResubmission,
    identity.address,
    identity.canSubmit,
    isSafeWallet,
    locale,
    resetPreviewState,
    setToast,
    submitArtwork,
    wave.id,
    wave.name,
    wave.participation.terms,
  ]);

  const entryEdit = useEntryEditSave({
    sourceDrop,
    waveId: wave.id,
    editTargetRef,
    submit: handleSubmit,
  });
  const saveEdit = entryEdit.save;
  const handleSubmitClick = useCallback(() => {
    if (isEdit) saveEdit().catch(() => undefined);
    else handleSubmit().catch(() => undefined);
  }, [handleSubmit, isEdit, saveEdit]);

  const handleAcceptResubmissionAcknowledgement = useCallback(() => {
    setHasAcknowledgedResubmission(true);
  }, []);

  const editOutcome = getEntryEditOutcome({
    isEdit,
    minutesLeft: editMinutesLeft,
    isChecking: entryEdit.isChecking,
    checkError: entryEdit.error,
    checkClosedReason: entryEdit.closedReason,
    submissionPhase,
    submissionError,
    submissionErrorCode,
  });
  const formIdentity = useEditableSubmissionIdentity(
    identity,
    editOutcome.closed
  );
  const copy = getSubmissionFormCopy({
    locale,
    isEdit,
    isResubmission,
    minutesLeft: editOutcome.minutesLeft,
    succeeded: submissionPhase === "success",
    isCheckingEdit: entryEdit.isChecking,
    closed: editOutcome.closed,
    onNetwork: editOnNetwork,
  });
  const shellDescription =
    isResubmission && hasAcknowledgedResubmission && !replacementDrop
      ? t(locale, "memes.submission.shell.resubmissionDescription")
      : copy.editDescription;

  let submissionContent: ReactNode;

  if (isResubmission && !hasAcknowledgedResubmission) {
    submissionContent = (
      <ResubmitAcknowledgement
        onAccept={handleAcceptResubmissionAcknowledgement}
        onCancel={requestClose}
      />
    );
  } else if (sourceDrop && replacementDrop) {
    let originalAction: ResubmitOriginalAction = "delete";
    if (replacementPending) {
      originalAction = resubmissionHoldAction(
        replacementInBlock,
        replacementFailed
      );
    } else if (withdrawsOriginal) {
      originalAction = "withdraw";
    }
    submissionContent = (
      <ResubmitDeleteConfirmation
        originalDrop={sourceDrop}
        replacementDrop={replacementDrop}
        action={originalAction}
        isDeleting={isDeletingOriginal}
        error={deleteOriginalError}
        onDeleteOriginal={handleDeleteOriginalClick}
        onKeepBoth={handleKeepBoth}
      />
    );
  } else {
    submissionContent = (
      <MemesArtSubmissionStepContent
        restoreUploads={Boolean(draftScope)}
        form={form}
        wave={wave}
        isPreviewMode={isPreviewMode}
        previewDrop={previewDrop}
        isSubmitting={
          isSubmitting || isPreparingPreview || entryEdit.isChecking
        }
        submissionPhase={submissionPhase}
        uploadProgress={uploadProgress}
        submissionError={submissionError}
        // An edit says how its signature ended in its own form message.
        signingOutcome={isEdit ? null : signingOutcome}
        submitLabel={copy.submitLabel}
        editing={isEdit}
        editCopy={copy.editCopy}
        identity={formIdentity}
        onClose={requestClose}
        onContinueFromTerms={handleContinueFromTerms}
        onBackToEdit={handleBackToEdit}
        onBackFromAdditionalInfo={handleBackFromAdditionalInfo}
        onOpenPreview={handleOpenPreview}
        onSubmitClick={handleSubmitClick}
        onArtworkCommentaryMediaChange={handleArtworkCommentaryMediaChange}
        onPreviewImageChange={handlePreviewImageChange}
        onPromoVideoChange={handlePromoVideoChange}
      />
    );
  }
  submissionContent = (
    <EntryEditFormFrame
      active={isEdit}
      confirmation={entryEdit.confirmation}
      error={editOutcome.error}
      notice={editOutcome.notice}
      onNetwork={editOnNetwork}
      onConfirm={entryEdit.confirm}
      onCancel={entryEdit.cancel}
    >
      {submissionContent}
    </EntryEditFormFrame>
  );

  return (
    <div
      ref={keyboardFocusContainerRef}
      className="tw-h-full tw-min-h-0"
      onFocusCapture={({ target, currentTarget }) => {
        if (target instanceof HTMLElement && currentTarget.contains(target)) {
          lastFocusedInForm.current = target;
        }
      }}
    >
      <MemesArtSubmissionShell
        title={copy.title}
        description={shellDescription}
        onClose={requestClose}
      >
        <div className="tw-flex tw-h-full tw-min-h-0 tw-flex-col">
          <EntryEditLiveStatus active={isEdit} text={copy.editStatus} />
          {storageFailed && submissionPhase !== "success" && (
            <p
              role="status"
              className="tw-m-0 tw-px-4 tw-py-2 tw-text-sm tw-text-iron-200 md:tw-px-8"
            >
              {t(locale, "memes.submission.draft.storageFailed")}
            </p>
          )}
          <div className="tw-min-h-0 tw-flex-1">{submissionContent}</div>
          {connectedProfile?.id && !activeProfileProxy && (
            <MemesSubmissionDocumentation
              key={documentationActor}
              ref={documentationRef}
              waveId={wave.id}
              title={form.traits.title}
              description={form.traits.description}
              preferredCredit={connectedProfile.handle ?? undefined}
              visible={
                form.currentStep === SubmissionStep.ADDITIONAL_INFO ||
                hasDocumentation
              }
              onStarted={() => setDocumentationStartedBy(documentationActor)}
              onDiscardClose={closeSubmission}
            />
          )}
        </div>
      </MemesArtSubmissionShell>
      {confirmDiscard && submissionPhase !== "success" && (
        <MobileWrapperConfirmationDialog
          isOpen
          title={t(locale, "waves.create.dialog.discardTitle")}
          message={t(locale, "memes.submission.draft.discardMessage")}
          messageClassName="tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-400"
          confirmText={t(locale, "waves.create.dialog.discardConfirm")}
          confirmVariant="destructive"
          cancelText={t(locale, "waves.create.dialog.keepEditing")}
          onClose={keepEditing}
          onConfirm={() => {
            setConfirmDiscard(false);
            prepareClose();
          }}
          zIndexClassName="tw-z-[10000]"
        />
      )}
    </div>
  );
};

export default MemesArtSubmissionContainer;
