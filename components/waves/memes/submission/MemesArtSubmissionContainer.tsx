"use client";

import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import useKeyboardFocusScroll from "@/components/waves/create-wave/hooks/useKeyboardFocusScroll";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { getAuthStateFingerprint } from "@/services/auth/auth-token-fingerprint";
import { getAuthJwt, getWalletAddress } from "@/services/auth/auth.utils";
import type { FC, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { ApiCompetitionEntryStatus } from "@/generated/models/ApiCompetitionEntryStatus";
import type { CompetitionEntryEditTarget as EditTarget } from "@/hooks/competitions/useCompetitionEntrySubmit";
import { fetchDropCompetitionContextNow } from "@/services/api/competitions-api";
import { EntryEditResetVotesConfirmation } from "./edit/EntryEditResetVotesConfirmation";
import {
  formatEntryEditTimeLeft,
  getEntryEditDeadline,
} from "./edit/entryEditWindow";
import { useEntryEditMinutesLeft } from "./edit/useEntryEditWindow";

interface MemesArtSubmissionContainerProps {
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
const MemesArtSubmissionContainer: FC<MemesArtSubmissionContainerProps> = ({
  onClose,
  wave,
  sourceDrop,
  onSourceDropDeleted,
  editing = false,
}) => {
  const keyboardFocusContainerRef = useRef<HTMLDivElement>(null);
  useKeyboardFocusScroll(keyboardFocusContainerRef);

  const initialDraft = useMemo(
    () =>
      sourceDrop ? buildMemesSubmissionDraftFromDrop(sourceDrop) : undefined,
    [sourceDrop]
  );
  const isEdit = Boolean(editing && sourceDrop);
  const isResubmission = Boolean(sourceDrop) && !isEdit;
  const [hasAcknowledgedResubmission, setHasAcknowledgedResubmission] =
    useState(!isResubmission);

  // Use the form hook to manage all state
  const form = useArtworkSubmissionForm(
    { waveId: wave.id, terms: wave.participation.terms },
    initialDraft
  );
  const { handleBackToArtwork, setAdditionalMedia } = form;
  const { connectedProfile, activeProfileProxy, setToast } = useAuth();
  const { isSafeWallet } = useSeizeConnectContext();
  const submissionIdentity = useMemesSubmissionIdentity(wave, {
    editing: isEdit,
  });
  const locale = useBrowserLocale();
  let submitLabel = t(locale, "memes.submission.action.submitArtwork");
  if (isEdit) {
    submitLabel = t(locale, "memes.entryEdit.save");
  } else if (isResubmission) {
    submitLabel = t(locale, "memes.submission.action.submitNewVersion");
  }
  const editMinutesLeft = useEntryEditMinutesLeft(
    isEdit && sourceDrop ? getEntryEditDeadline(sourceDrop.created_at) : null
  );
  // Once the edit window closes, the form offers no Save.
  const identity = useMemo(
    () =>
      isEdit && editMinutesLeft === 0
        ? { ...submissionIdentity, canSubmit: false }
        : submissionIdentity,
    [editMinutesLeft, isEdit, submissionIdentity]
  );
  // Where focus was when the vote reset confirmation opened.
  const confirmationReturnFocusRef = useRef<HTMLElement | null>(null);
  const [isCheckingEdit, setIsCheckingEdit] = useState(false);
  // The entry an edit replaces, set right before the submit it belongs to.
  const editTargetRef = useRef<EditTarget | null>(null);
  const [resetVotesConfirmation, setResetVotesConfirmation] = useState<{
    readonly target: EditTarget;
    readonly voterCount: number;
  } | null>(null);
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
  const requestClose = useCallback(() => {
    const preparation = documentationRef.current?.prepareClose();
    if (!preparation) {
      onClose();
      return;
    }
    void preparation.then((saved) => {
      if (saved) onClose();
    });
  }, [onClose]);

  // Use the mutation hook for submission
  const {
    submitArtwork,
    uploadProgress,
    submissionPhase,
    submissionError,
    isSubmitting,
  } = useArtworkSubmissionMutation(presentationCompetition(wave));
  const {
    replacementDrop,
    replacementPending,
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
      onClose();
    }, 1200); // Brief delay to show success state

    return () => clearTimeout(timer);
  }, [isResubmission, hasDocumentation, submissionPhase, onClose]);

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
    form,
    handlePhaseChange,
    handleResubmissionSubmitted,
    hasDocumentation,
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

  const submitEdit = useCallback(
    async (target: EditTarget) => {
      editTargetRef.current = target;
      try {
        return await handleSubmit();
      } finally {
        editTargetRef.current = null;
      }
    },
    [handleSubmit]
  );

  /**
   * Before signing an edit: the entry must still be the artist's active
   * entry inside its window (the server decides again), and an entry with
   * votes asks first, because the edit resets them.
   */
  const handleEditSave = useCallback(async () => {
    if (!sourceDrop) return;
    setIsCheckingEdit(true);
    try {
      const context = await fetchDropCompetitionContextNow(
        wave.id,
        sourceDrop.id
      );
      const entry = context.entry;
      if (
        entry?.drop_id !== sourceDrop.id ||
        entry.status !== ApiCompetitionEntryStatus.Active
      ) {
        setToast({
          type: "error",
          message: t(locale, "memes.entryEdit.error.notActive"),
        });
        return;
      }
      const deadline = getEntryEditDeadline(entry.submitted_at);
      if (deadline === null || Date.now() >= deadline) {
        setToast({
          type: "error",
          message: t(locale, "memes.entryEdit.error.windowClosed"),
        });
        return;
      }
      const target = { entryId: entry.id, dropId: entry.drop_id };
      const voterCount = context.vote_summary?.raters_count ?? 0;
      if (voterCount > 0) {
        confirmationReturnFocusRef.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        setResetVotesConfirmation({ target, voterCount });
        return;
      }
      await submitEdit(target);
    } catch {
      setToast({
        type: "error",
        message: t(locale, "memes.entryEdit.error.unavailable"),
      });
    } finally {
      setIsCheckingEdit(false);
    }
  }, [submitEdit, locale, setToast, sourceDrop, wave.id]);

  const handleSubmitClick = useCallback(() => {
    if (isEdit) {
      void handleEditSave();
      return;
    }
    void handleSubmit();
  }, [handleEditSave, handleSubmit, isEdit]);

  const handleConfirmResetVotes = useCallback(() => {
    const confirmation = resetVotesConfirmation;
    setResetVotesConfirmation(null);
    if (confirmation) void submitEdit(confirmation.target);
  }, [submitEdit, resetVotesConfirmation]);

  const handleCancelResetVotes = useCallback(() => {
    setResetVotesConfirmation(null);
    const returnFocus = confirmationReturnFocusRef.current;
    confirmationReturnFocusRef.current = null;
    // The form stayed mounted (hidden): focus goes back to Save.
    requestAnimationFrame(() => returnFocus?.focus());
  }, []);

  const handleAcceptResubmissionAcknowledgement = useCallback(() => {
    setHasAcknowledgedResubmission(true);
  }, []);

  let shellDescription =
    isResubmission && hasAcknowledgedResubmission && !replacementDrop
      ? t(locale, "memes.submission.shell.resubmissionDescription")
      : undefined;
  if (isEdit && submissionPhase !== "success") {
    shellDescription =
      editMinutesLeft > 0
        ? t(locale, "memes.entryEdit.shellDescription", {
            timeLeft: formatEntryEditTimeLeft(locale, editMinutesLeft),
          })
        : t(locale, "memes.entryEdit.shellDescriptionClosed");
  }
  let shellTitle = t(locale, "memes.submission.shell.submitTitle");
  if (isEdit) {
    shellTitle = t(locale, "memes.entryEdit.shellTitle");
  } else if (isResubmission) {
    shellTitle = t(locale, "memes.submission.shell.resubmitTitle");
  }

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
      originalAction = "pending";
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
        form={form}
        wave={wave}
        isPreviewMode={isPreviewMode}
        previewDrop={previewDrop}
        isSubmitting={isSubmitting || isPreparingPreview || isCheckingEdit}
        submissionPhase={submissionPhase}
        uploadProgress={uploadProgress}
        submissionError={submissionError}
        submitLabel={submitLabel}
        identity={identity}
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
  if (isEdit) {
    // One stable tree while editing: the form stays mounted (hidden) under
    // the vote reset confirmation, so Keep Editing returns focus to Save.
    submissionContent = (
      <>
        {resetVotesConfirmation && (
          <EntryEditResetVotesConfirmation
            voterCount={resetVotesConfirmation.voterCount}
            onConfirm={handleConfirmResetVotes}
            onCancel={handleCancelResetVotes}
          />
        )}
        <div hidden={Boolean(resetVotesConfirmation)} className="tw-h-full">
          {submissionContent}
        </div>
      </>
    );
  }
  let editStatus = "";
  if (isEdit && isCheckingEdit) {
    editStatus = t(locale, "memes.entryEdit.checking");
  } else if (isEdit && editMinutesLeft === 0) {
    editStatus = t(locale, "memes.entryEdit.shellDescriptionClosed");
  } else if (isEdit && editMinutesLeft <= 2) {
    // Announced as the window nears its end, not every minute.
    editStatus = formatEntryEditTimeLeft(locale, editMinutesLeft);
  }

  return (
    <div ref={keyboardFocusContainerRef} className="tw-h-full tw-min-h-0">
      <MemesArtSubmissionShell
        title={shellTitle}
        description={shellDescription}
        onClose={requestClose}
      >
        <div className="tw-flex tw-h-full tw-min-h-0 tw-flex-col">
          {isEdit && (
            <span role="status" aria-live="polite" className="tw-sr-only">
              {editStatus}
            </span>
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
              onDiscardClose={onClose}
            />
          )}
        </div>
      </MemesArtSubmissionShell>
    </div>
  );
};

export default MemesArtSubmissionContainer;
