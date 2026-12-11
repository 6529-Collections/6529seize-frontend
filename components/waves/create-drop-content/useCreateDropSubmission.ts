"use client";

import { containsDisallowedLink } from "@/components/drops/view/part/dropPartMarkdown/linkPreviewDetection";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { DropMutationBody } from "./drop-submission.types";
import type { CreateDropInputHandles } from "@/components/waves/CreateDropInput";
import type { MissingRequirements } from "@/components/waves/utils/getMissingRequirements";
import { getMissingRequirements } from "@/components/waves/utils/getMissingRequirements";
import { getOptimisticDrop } from "@/components/waves/utils/getOptimisticDrop";
import { ProcessIncomingDropType } from "@/contexts/wave/hooks/useWaveRealtimeUpdater";
import type { CreateDropConfig } from "@/entities/IDrop";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { useDropSignature } from "@/hooks/drops/useDropSignature";
import {
  hideAndroidComposerKeyboard,
  useDismissMobileComposer,
} from "@/hooks/useDismissMobileComposer";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import type { Dispatch, SetStateAction } from "react";
import { useEffect, useMemo, useRef } from "react";
import type { CreateDropPollDraft } from "../CreateDropPoll";
import {
  filterMentionedUsers,
  filterMentionedWaves,
  getMentionedGroupsForParts,
  hasMetadataContent,
} from "./content-helpers";
import { generateParts, toApiCreateDropParts } from "./part-builders";
import { chainEntryMaySign } from "./chainEntryMaySign";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { withClientDropId } from "@/services/api/client-drop-ids";
import { getDropMediaUploadPurpose } from "@/services/uploads/mediaUploadPurpose";
import { ImageProcessingError } from "@/services/uploads/ImageProcessingError";
import { MediaUploadRefusedError } from "@/services/uploads/MediaUploadRefusedError";
import {
  isReplyTargetUnavailableError,
  REPLY_TARGET_UNAVAILABLE_TOAST_ID,
} from "./reply-target-unavailable";
import type {
  ConnectedProfile,
  CreateDropMetadataType,
  MutableCurrentRef,
  ScopedValueState,
  UploadingFile,
} from "./types";

type GeneratedParts = Awaited<ReturnType<typeof generateParts>>;
type ProcessIncomingDrop = (
  drop: ApiDrop,
  type: ProcessIncomingDropType
) => Promise<void>;
type DropModeSubmitCallbacks = Pick<DropMutationBody, "onSuccess" | "onError">;
type DraftStateSnapshot = {
  readonly metadata: CreateDropMetadataType[];
  readonly pollDraft: CreateDropPollDraft | null;
};
type ReplyTargetRecovery = {
  readonly locale: SupportedLocale;
  readonly pollDraft: CreateDropPollDraft | null;
  readonly setMetadata: Dispatch<SetStateAction<CreateDropMetadataType[]>>;
  readonly setPollDraftState: Dispatch<
    SetStateAction<ScopedValueState<CreateDropPollDraft> | null>
  >;
  readonly onReplyTargetUnavailable: (() => void) | undefined;
  readonly restoreMentionedEntities: (params: {
    readonly mentionedUsers: CreateDropConfig["mentioned_users"];
    readonly mentionedWaves: NonNullable<CreateDropConfig["mentioned_waves"]>;
    readonly referencedNfts: CreateDropConfig["referenced_nfts"];
  }) => void;
};

const isBlockedChatDropRequest = ({
  dropRequest,
  isChatBlockedBySlowMode,
  isChatLinksRestrictionActive,
}: {
  readonly dropRequest: CreateDropConfig;
  readonly isChatBlockedBySlowMode: boolean;
  readonly isChatLinksRestrictionActive: boolean;
}): boolean => {
  if (dropRequest.drop_type !== ApiDropType.Chat) {
    return false;
  }

  if (isChatBlockedBySlowMode) {
    return true;
  }

  return (
    isChatLinksRestrictionActive &&
    dropRequest.parts.some((part) => containsDisallowedLink(part.content))
  );
};

const buildCreateDropRequest = ({
  dropRequest,
  generatedParts,
  canMentionAll,
  waveId,
}: {
  readonly dropRequest: CreateDropConfig;
  readonly generatedParts: GeneratedParts;
  readonly canMentionAll: boolean;
  readonly waveId: string;
}): ApiCreateDropRequest => {
  const parts = toApiCreateDropParts(generatedParts);

  return {
    ...dropRequest,
    mentioned_users: filterMentionedUsers({
      mentionedUsers: dropRequest.mentioned_users,
      parts: dropRequest.parts,
    }),
    mentioned_waves: filterMentionedWaves({
      mentionedWaves: dropRequest.mentioned_waves ?? [],
      parts: dropRequest.parts,
    }),
    mentioned_groups: getMentionedGroupsForParts({
      parts: dropRequest.parts,
      canMentionAll,
    }),
    metadata: dropRequest.metadata,
    wave_id: waveId,
    parts,
  };
};

const getOptimisticDropForSubmission = ({
  updatedDropRequest,
  generatedParts,
  connectedProfile,
  wave,
  activeDrop,
  isDropMode,
}: {
  readonly updatedDropRequest: ApiCreateDropRequest;
  readonly generatedParts: GeneratedParts;
  readonly connectedProfile: ConnectedProfile;
  readonly wave: ApiWave;
  readonly activeDrop: ActiveDropState | null;
  readonly isDropMode: boolean;
}): ApiDrop | null =>
  getOptimisticDrop(
    {
      ...updatedDropRequest,
      parts: updatedDropRequest.parts.map((part, index) => ({
        ...part,
        media: generatedParts[index]?.media ?? part.media,
      })),
    },
    connectedProfile,
    wave,
    activeDrop,
    isDropMode ? ApiDropType.Participatory : ApiDropType.Chat
  );

const addOptimisticDropWithAttachments = ({
  optimisticDrop,
  generatedParts,
  addOptimisticDrop,
  processIncomingDrop,
}: {
  readonly optimisticDrop: ApiDrop | null;
  readonly generatedParts: GeneratedParts;
  readonly addOptimisticDrop: (params: {
    readonly drop: ApiDrop;
  }) => Promise<void>;
  readonly processIncomingDrop: ProcessIncomingDrop;
}) => {
  if (!optimisticDrop) {
    return;
  }

  const optimisticDropWithAttachments = {
    ...optimisticDrop,
    parts: optimisticDrop.parts.map((part, index) => ({
      ...part,
      attachments: generatedParts[index]?.uploaded_attachments ?? [],
    })),
  };
  addOptimisticDrop({ drop: optimisticDropWithAttachments });
  setTimeout(
    () =>
      processIncomingDrop(
        optimisticDropWithAttachments,
        ProcessIncomingDropType.DROP_INSERT
      ),
    0
  );
};

const updateFocusAfterAcceptedSubmit = ({
  getMarkdown,
  isChatSubmit,
  isApp,
  createDropInputRef,
  dismissMobileComposer,
}: {
  readonly getMarkdown: string | null;
  readonly isChatSubmit: boolean;
  readonly isApp: boolean;
  readonly createDropInputRef: MutableCurrentRef<CreateDropInputHandles | null>;
  readonly dismissMobileComposer: ReturnType<typeof useDismissMobileComposer>;
}) => {
  if (getMarkdown?.length) {
    createDropInputRef.current?.clearEditorState();
  }

  if (isChatSubmit) {
    dismissMobileComposer(createDropInputRef.current);
    return;
  }

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  if (isApp) {
    hideAndroidComposerKeyboard().catch(() => {});
  }
};

const getDropModeSubmitCallbacks = ({
  isDropMode,
  canExitDropMode,
  handleDropModeChange,
  handleDuplicateIdentitySubmissionError,
}: {
  readonly isDropMode: boolean;
  readonly canExitDropMode: boolean;
  readonly handleDropModeChange: (newIsDropMode: boolean) => void;
  readonly handleDuplicateIdentitySubmissionError: (error: unknown) => void;
}): DropModeSubmitCallbacks => {
  if (!isDropMode || !canExitDropMode) {
    return {
      onSuccess: undefined,
      onError: undefined,
    };
  }

  return {
    onSuccess: () => handleDropModeChange(false),
    onError: handleDuplicateIdentitySubmissionError,
  };
};

const getDropRequestWithoutReply = (
  dropRequest: CreateDropConfig
): CreateDropConfig => {
  const { reply_to: _replyTo, ...dropWithoutReply } = dropRequest;
  return dropWithoutReply;
};

export const useCreateDropSubmission = ({
  activeDrop,
  wave,
  isDropMode,
  isStormMode,
  canExitDropMode,
  isChatBlockedBySlowMode,
  isChatLinksRestrictionActive,
  isSlowModeSubmitBlocked,
  isLinksSubmitBlocked,
  canMentionAll,
  connectedProfile,
  replyTargetRecovery,
  submitting,
  getMarkdown,
  files,
  metadata,
  drop,
  hasPendingInlineImageUpload,
  identityValidationMessage,
  hasMetadataValidationErrors,
  hasPollValidationError,
  dropModeSessionScopeKey,
  isIdentityPickerAllowed,
  isApp,
  isDesktop,
  requestAuth,
  setToast,
  signDrop,
  submitDrop,
  addOptimisticDrop,
  processIncomingDrop,
  handleDropModeChange,
  handleDuplicateIdentitySubmissionError,
  markIdentitySubmitAttempted,
  disableIdentityPickerAutoOpen,
  getUpdatedDrop,
  createGifDrop,
  finalizeAndAddDropPart,
  refreshState,
  setSubmitting,
  setUploadingFiles,
  setFiles,
  setDrop,
  setIsStormMode,
  setMetadataOpenState,
  createDropInputRef,
}: {
  readonly activeDrop: ActiveDropState | null;
  readonly wave: ApiWave;
  readonly isDropMode: boolean;
  readonly isStormMode: boolean;
  readonly canExitDropMode: boolean;
  readonly isChatBlockedBySlowMode: boolean;
  readonly isChatLinksRestrictionActive: boolean;
  readonly isSlowModeSubmitBlocked: boolean;
  readonly isLinksSubmitBlocked: boolean;
  readonly canMentionAll: boolean;
  readonly connectedProfile: ConnectedProfile;
  readonly replyTargetRecovery: ReplyTargetRecovery;
  readonly submitting: boolean;
  readonly getMarkdown: string | null;
  readonly files: File[];
  readonly metadata: CreateDropMetadataType[];
  readonly drop: CreateDropConfig | null;
  readonly hasPendingInlineImageUpload: boolean;
  readonly identityValidationMessage: string | null;
  readonly hasMetadataValidationErrors: boolean;
  readonly hasPollValidationError: boolean;
  readonly dropModeSessionScopeKey: string;
  readonly isIdentityPickerAllowed: boolean;
  readonly isApp: boolean;
  readonly isDesktop: boolean;
  readonly requestAuth: () => Promise<{ success: boolean }>;
  readonly setToast: (toast: AppToastInput) => void;
  readonly signDrop: ReturnType<typeof useDropSignature>["signDrop"];
  readonly submitDrop: (
    dropRequest: DropMutationBody
  ) => boolean | Promise<boolean>;
  readonly addOptimisticDrop: (params: {
    readonly drop: ApiDrop;
  }) => Promise<void>;
  readonly processIncomingDrop: ProcessIncomingDrop;
  readonly handleDropModeChange: (newIsDropMode: boolean) => void;
  readonly handleDuplicateIdentitySubmissionError: (error: unknown) => void;
  readonly markIdentitySubmitAttempted: () => void;
  readonly disableIdentityPickerAutoOpen: () => void;
  readonly getUpdatedDrop: (
    markdownOverride?: string | null
  ) => CreateDropConfig;
  readonly createGifDrop: (gif: string) => CreateDropConfig;
  readonly finalizeAndAddDropPart: (
    markdownOverride: string | null
  ) => CreateDropConfig;
  readonly refreshState: (restoreFocusAfterSubmit?: boolean) => void;
  readonly setSubmitting: Dispatch<SetStateAction<boolean>>;
  readonly setUploadingFiles: Dispatch<SetStateAction<UploadingFile[]>>;
  readonly setFiles: Dispatch<SetStateAction<File[]>>;
  readonly setDrop: Dispatch<SetStateAction<CreateDropConfig | null>>;
  readonly setIsStormMode: Dispatch<SetStateAction<boolean>>;
  readonly setMetadataOpenState: Dispatch<
    SetStateAction<ScopedValueState<boolean> | null>
  >;
  readonly createDropInputRef: MutableCurrentRef<CreateDropInputHandles | null>;
}) => {
  const dismissMobileComposer = useDismissMobileComposer();
  // Entries in this wave go to the 6529 Network.
  const chainWaves = useChainWavesActive();
  const {
    locale,
    pollDraft,
    setMetadata,
    setPollDraftState,
    onReplyTargetUnavailable,
    restoreMentionedEntities,
  } = replyTargetRecovery;

  const latestDraftStateRef = useRef({
    drop,
    files,
    getMarkdown,
    metadata,
    pollDraft,
  });

  useEffect(() => {
    latestDraftStateRef.current = {
      drop,
      files,
      getMarkdown,
      metadata,
      pollDraft,
    };
  }, [drop, files, getMarkdown, metadata, pollDraft]);

  const isComposerStillEmptyForRestore = (): boolean => {
    const latestDraftState = latestDraftStateRef.current;
    return (
      latestDraftState.drop === null &&
      latestDraftState.files.length === 0 &&
      (latestDraftState.getMarkdown?.trim().length ?? 0) === 0 &&
      !hasMetadataContent(latestDraftState.metadata) &&
      latestDraftState.pollDraft === null
    );
  };

  const getDraftStateSnapshot = (): DraftStateSnapshot => {
    const latestDraftState = latestDraftStateRef.current;
    return {
      metadata: latestDraftState.metadata.map((item) => ({ ...item })),
      pollDraft: latestDraftState.pollDraft
        ? {
            ...latestDraftState.pollDraft,
            options: [...latestDraftState.pollDraft.options],
          }
        : null,
    };
  };

  const restoreFailedDropDraft = (
    failedDropRequest: CreateDropConfig,
    submittedDraftState: DraftStateSnapshot
  ): boolean => {
    if (!isComposerStillEmptyForRestore()) {
      return false;
    }

    const lastPart = failedDropRequest.parts.at(-1) ?? null;
    const restoredParts = failedDropRequest.parts.slice(0, -1);
    const restoredDrop =
      restoredParts.length > 0
        ? {
            ...getDropRequestWithoutReply(failedDropRequest),
            parts: restoredParts,
          }
        : null;

    setDrop(restoredDrop);
    setIsStormMode(restoredParts.length > 0);
    setMetadata(submittedDraftState.metadata);
    setPollDraftState(
      submittedDraftState.pollDraft
        ? { scopeKey: wave.id, value: submittedDraftState.pollDraft }
        : null
    );
    restoreMentionedEntities({
      mentionedUsers: failedDropRequest.mentioned_users,
      mentionedWaves: failedDropRequest.mentioned_waves ?? [],
      referencedNfts: failedDropRequest.referenced_nfts,
    });
    setFiles(lastPart ? [...lastPart.media] : []);
    setUploadingFiles([]);

    if (lastPart?.content) {
      createDropInputRef.current?.clearEditorState();
      createDropInputRef.current?.setMarkdown(lastPart.content);
      return true;
    }

    createDropInputRef.current?.clearEditorState();
    return true;
  };

  const getUpdatedDropRequest = async (
    requestBody: ApiCreateDropRequest
  ): Promise<ApiCreateDropRequest | null> => {
    if (requestBody.drop_type === ApiDropType.Chat) {
      return requestBody;
    }
    if (!wave.participation.signature_required) {
      return requestBody;
    }
    if (!(await chainEntryMaySign({ toChain: chainWaves, locale, setToast }))) {
      return null;
    }

    // Use direct signature if there are no terms to display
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

    // For terms that need to be displayed, use the terms flow
    return new Promise<ApiCreateDropRequest | null>((resolve) => {
      // Define callback for when signing completes
      const handleSigningComplete = (result: {
        success: boolean;
        signature?: string | undefined;
        signatureMessage?: string | undefined;
      }) => {
        if (!result.success || !result.signature) {
          resolve(null);
          return;
        }

        const updatedDropRequest = {
          ...requestBody,
          signature: result.signature,
          ...(result.signatureMessage
            ? { signature_message: result.signatureMessage }
            : {}),
        };
        resolve(updatedDropRequest);
      };

      // Show the terms modal through a global event
      const event = new CustomEvent("showTermsModal", {
        detail: {
          drop: requestBody,
          termsOfService: wave.participation.terms,
          onComplete: handleSigningComplete,
        },
      });
      document.dispatchEvent(event);
    });
  };

  const prepareAndSubmitDrop = async (
    dropRequest: CreateDropConfig,
    restoreFocusAfterSubmit = false
  ) => {
    if (submitting) return;

    if (
      isBlockedChatDropRequest({
        dropRequest,
        isChatBlockedBySlowMode,
        isChatLinksRestrictionActive,
      })
    ) {
      return;
    }

    const submittedDraftState = getDraftStateSnapshot();

    setSubmitting(true);
    try {
      const { success } = await requestAuth();
      if (!success) {
        return;
      }

      if (!dropRequest.parts.length) {
        return;
      }

      const generatedParts = await generateParts(
        dropRequest.parts,
        setUploadingFiles,
        getDropMediaUploadPurpose(dropRequest),
        locale
      );
      if (!generatedParts.length) {
        return;
      }
      // The client_drop_id is part of the signed payload.
      const requestBody = withClientDropId(
        buildCreateDropRequest({
          dropRequest,
          generatedParts,
          canMentionAll,
          waveId: wave.id,
        })
      );
      const updatedDropRequest = await getUpdatedDropRequest(requestBody);
      if (!updatedDropRequest) {
        return;
      }

      const optimisticActiveDrop = updatedDropRequest.reply_to
        ? activeDrop
        : null;
      const optimisticDrop = getOptimisticDropForSubmission({
        updatedDropRequest,
        generatedParts,
        connectedProfile,
        wave,
        activeDrop: optimisticActiveDrop,
        isDropMode,
      });

      const handleReplyTargetUnavailableError = (error: unknown): boolean => {
        if (
          dropRequest.reply_to === undefined ||
          !isReplyTargetUnavailableError(error)
        ) {
          return false;
        }

        const dropWithoutReply = getDropRequestWithoutReply(dropRequest);
        onReplyTargetUnavailable?.();
        const wasDraftRestored = restoreFailedDropDraft(
          dropWithoutReply,
          submittedDraftState
        );
        setToast({
          type: "error",
          title: t(locale, "waves.chat.replyTargetUnavailableToast.title"),
          description: t(
            locale,
            wasDraftRestored
              ? "waves.chat.replyTargetUnavailableToast.descriptionRestored"
              : "waves.chat.replyTargetUnavailableToast.descriptionKept"
          ),
          details: t(
            locale,
            wasDraftRestored
              ? "waves.chat.replyTargetUnavailableToast.detailsRestored"
              : "waves.chat.replyTargetUnavailableToast.detailsKept"
          ),
          action: {
            label: t(
              locale,
              "waves.chat.replyTargetUnavailableToast.actionReviewDraft"
            ),
            onClick: () => {
              createDropInputRef.current?.focus();
            },
          },
          autoClose: false,
          toastId: REPLY_TARGET_UNAVAILABLE_TOAST_ID,
        });
        return true;
      };

      const dropModeSubmitCallbacks = getDropModeSubmitCallbacks({
        isDropMode,
        canExitDropMode,
        handleDropModeChange,
        handleDuplicateIdentitySubmissionError,
      });

      // The composer clears only once the send is accepted; an entry for the
      // 6529 Network is accepted once it is on its way, so a declined wallet
      // prompt leaves the draft here.
      const submitResult = submitDrop({
        drop: updatedDropRequest,
        dropId: optimisticDrop?.id ?? null,
        keepsDraftWhenRefused: true,
        onSuccess: dropModeSubmitCallbacks.onSuccess,
        onError: (error) => {
          if (handleReplyTargetUnavailableError(error)) {
            return true;
          }
          return dropModeSubmitCallbacks.onError?.(error);
        },
      });
      const submitAccepted =
        typeof submitResult === "boolean" ? submitResult : await submitResult;
      if (!submitAccepted) {
        return;
      }

      const isChatSubmit = updatedDropRequest.drop_type === ApiDropType.Chat;

      addOptimisticDropWithAttachments({
        optimisticDrop,
        generatedParts,
        addOptimisticDrop,
        processIncomingDrop,
      });
      updateFocusAfterAcceptedSubmit({
        getMarkdown,
        isChatSubmit,
        isApp,
        createDropInputRef,
        dismissMobileComposer,
      });
      setFiles([]);
      if (isIdentityPickerAllowed) {
        disableIdentityPickerAutoOpen();
      }
      setIsStormMode(false);
      refreshState(isChatSubmit && isDesktop && restoreFocusAfterSubmit);
    } catch (error) {
      setToast({
        type: "error",
        title: t(locale, "drop.upload.submitFailed"),
        description:
          error instanceof ImageProcessingError ||
          error instanceof MediaUploadRefusedError
            ? error.message
            : t(locale, "drop.upload.tryAgain"),
        details: getToastErrorDetails(error),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const missingRequirements = useMemo<MissingRequirements>(
    () =>
      getMissingRequirements(
        isDropMode,
        metadata,
        files,
        wave.participation.required_media
      ),
    [files, isDropMode, metadata, wave.participation.required_media]
  );

  const onDrop = async (
    markdownOverride?: string,
    restoreFocusAfterSubmit = false
  ): Promise<void> => {
    if (submitting) {
      return;
    }

    if (hasPendingInlineImageUpload) {
      return;
    }

    if (isSlowModeSubmitBlocked) {
      return;
    }

    if (isLinksSubmitBlocked) {
      return;
    }

    if (identityValidationMessage) {
      markIdentitySubmitAttempted();
      return;
    }

    if (hasMetadataValidationErrors) {
      setMetadataOpenState({
        scopeKey: dropModeSessionScopeKey,
        value: true,
      });
      return;
    }

    if (hasPollValidationError) {
      return;
    }

    if (
      missingRequirements.metadata.length ||
      missingRequirements.media.length
    ) {
      return;
    }

    const hasPartsInDrop = (drop?.parts.length ?? 0) > 0;
    const submissionMarkdown = markdownOverride ?? getMarkdown;
    const hasCurrentContent =
      (submissionMarkdown?.trim().length ?? 0) > 0 || files.length > 0;

    if ((isStormMode || hasPartsInDrop) && hasCurrentContent) {
      finalizeAndAddDropPart(submissionMarkdown);
      return;
    }

    await prepareAndSubmitDrop(
      getUpdatedDrop(submissionMarkdown),
      restoreFocusAfterSubmit
    );
  };

  const onGifDrop = async (gif: string): Promise<void> => {
    if (submitting) {
      return;
    }
    if (hasPendingInlineImageUpload) {
      return;
    }
    if (identityValidationMessage) {
      markIdentitySubmitAttempted();
      return;
    }

    if (hasMetadataValidationErrors) {
      setMetadataOpenState({
        scopeKey: dropModeSessionScopeKey,
        value: true,
      });
      return;
    }

    if (hasPollValidationError) {
      return;
    }

    await prepareAndSubmitDrop(createGifDrop(gif));
  };

  return {
    missingRequirements,
    onDrop,
    onGifDrop,
  };
};
