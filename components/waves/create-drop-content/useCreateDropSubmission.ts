"use client";

import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type {
  DropErrorReport,
  DropMutationBody,
} from "./drop-submission.types";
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
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/wave-thread";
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
import { signEntryRequest } from "./signEntryRequest";
import type { DraftRefreshOptions } from "./useCreateDropDraftState";
import {
  isChatPollDrop,
  useChainPollDraftRefusal,
  withoutPoll,
} from "./useChainPollSender";
import { isBlockedChatDropRequest } from "./chat-drop-blocked";
import {
  useChainPollsActive,
  useChainWavesActive,
} from "@/hooks/useWavesMovePhase";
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
  isChatSubmit,
  isApp,
  createDropInputRef,
  dismissMobileComposer,
}: {
  readonly isChatSubmit: boolean;
  readonly isApp: boolean;
  readonly createDropInputRef: MutableCurrentRef<CreateDropInputHandles | null>;
  readonly dismissMobileComposer: ReturnType<typeof useDismissMobileComposer>;
}) => {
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
  readonly refreshState: (options?: DraftRefreshOptions) => void;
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
  // So do chat messages' new polls.
  const chainPolls = useChainPollsActive();
  const chainPollRefusal = useChainPollDraftRefusal();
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

  // A composer that has unmounted can't take a failed draft back.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const canRestoreDraft = (preservedText: string | null): boolean => {
    const latestDraftState = latestDraftStateRef.current;
    return (
      latestDraftState.drop === null &&
      latestDraftState.files.length === 0 &&
      (preservedText === null
        ? !latestDraftState.getMarkdown?.trim()
        : latestDraftState.getMarkdown === preservedText) &&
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
    submittedDraftState: DraftStateSnapshot,
    preservedText: string | null
  ): boolean => {
    if (!mountedRef.current || !canRestoreDraft(preservedText)) {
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
    setFiles(lastPart ? [...lastPart.media] : []);
    setUploadingFiles([]);

    // Saved parts carry their own references. Keep the live editor and
    // its mentions intact instead of replacing the text with the GIF URL.
    if (preservedText !== null) return true;
    restoreMentionedEntities({
      mentionedUsers: failedDropRequest.mentioned_users,
      mentionedWaves: failedDropRequest.mentioned_waves ?? [],
      referencedNfts: failedDropRequest.referenced_nfts,
    });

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
    return signEntryRequest(requestBody, wave.participation.terms, {
      signDrop,
      toChain: chainWaves,
      locale,
      setToast,
    });
  };

  const prepareAndSubmitDrop = async (
    dropRequest: CreateDropConfig,
    {
      restoreFocusAfterSubmit = false,
      preserveEditor = false,
    }: DraftRefreshOptions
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

    // A poll the 6529 Network's writer would refuse at once is refused
    // here, before the message's media is uploaded. The wave is the one
    // the message goes to, so a poll already made for this draft is known.
    const pollRefusal = chainPollRefusal({ ...dropRequest, wave_id: wave.id });
    if (pollRefusal !== null) {
      setToast({
        type: "error",
        title: t(locale, "chainIdentity.waves.poll.failed"),
        description: pollRefusal,
      });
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
        // A poll made on the 6529 Network shows on its message once 6529.io
        // links it, not before: the message posts without one.
        updatedDropRequest:
          chainPolls && isChatPollDrop(updatedDropRequest)
            ? withoutPoll(updatedDropRequest)
            : updatedDropRequest,
        generatedParts,
        connectedProfile,
        wave,
        activeDrop: optimisticActiveDrop,
        isDropMode,
      });

      const preservedText =
        preserveEditor && getMarkdown?.trim() ? getMarkdown : null;
      const handleReplyTargetUnavailableError = (
        error: unknown,
        report?: DropErrorReport
      ): boolean => {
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
          submittedDraftState,
          preservedText
        );
        if (wasDraftRestored) {
          report?.draftRestored();
        }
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
        ...(preserveEditor && updatedDropRequest.reply_to
          ? {
              hasUnsentReplyText: () =>
                Boolean(latestDraftStateRef.current.getMarkdown?.trim()),
            }
          : {}),
        onSuccess: dropModeSubmitCallbacks.onSuccess,
        onError: (error, report) => {
          if (handleReplyTargetUnavailableError(error, report)) {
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
      refreshState({
        restoreFocusAfterSubmit:
          isChatSubmit && isDesktop && restoreFocusAfterSubmit,
        preserveEditor,
      });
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

    await prepareAndSubmitDrop(getUpdatedDrop(submissionMarkdown), {
      restoreFocusAfterSubmit,
    });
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

    // A GIF posts saved parts and attachments, not the live editor draft.
    await prepareAndSubmitDrop(createGifDrop(gif), { preserveEditor: true });
  };

  return {
    missingRequirements,
    onDrop,
    onGifDrop,
  };
};
