"use client";

import "@/i18n/namespaces/entry-edit";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiMemeCollaboratorProfile } from "@/generated/models/ApiMemeCollaboratorProfile";
import { useOptionalCompetition } from "@/contexts/CompetitionContext";
import {
  useCompetitionEntrySubmit,
  type CompetitionEntryEditTarget,
} from "@/hooks/competitions/useCompetitionEntrySubmit";
import { useAuth } from "@/components/auth/Auth";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropMedia } from "@/generated/models/ApiDropMedia";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { formatInteger, formatList } from "@/i18n/format";
import "@/i18n/namespaces/wave-art-submission";
import "@/i18n/namespaces/wave-stream-controls";
import {
  isUserRejectedSigningError,
  isWalletSigningError,
} from "@/helpers/wallet-error.helpers";
import {
  getSubmissionSigningOutcome,
  type SubmissionSigningOutcome,
} from "../utils/submissionSigningOutcome";
import { getAuthStateFingerprint } from "@/services/auth/auth-token-fingerprint";
import { getAuthJwt, getWalletAddress } from "@/services/auth/auth.utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import type { Hex } from "viem";
import type { OperationalData } from "../types/OperationalData";
import type { TraitsData } from "../types/TraitsData";
import type { SubmissionPhase } from "../ui/SubmissionProgress";
import { getSubmissionMetadataLengthValidation } from "../utils/submissionMetadata";
import { transformToApiRequest } from "../utils/artworkSubmissionRequest";
import type { ProposalCardLayout } from "@/lib/proposal-card/document";
import { prepareProposalCard } from "../utils/prepareProposalCard";
import {
  PROPOSAL_FRAME_METADATA_KEY,
  type ProposalFrameMetadata,
} from "@/lib/proposal-card/metadata";
import {
  ACTIVE_WALLET_CHANGED_ERROR,
  chainEntryFailure,
  getEditFailure,
  getSubmitFailure,
} from "./artworkSubmissionFailures";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import {
  useChainEntryEdit,
  useChainEntrySubmit,
} from "@/components/chain-waves/useChainEntryWriters";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import {
  sendChainEdit,
  sendChainEntry,
  useChainEditCheck,
  waveMovedRefusal,
  type ChainSubmittedArtwork,
  type PhaseChangeCallbacks,
} from "./chainArtworkEdit";

export type { ChainSubmittedArtwork } from "./chainArtworkEdit";
export type SubmittedArtwork = ApiDrop | ChainSubmittedArtwork;

export const isChainSubmittedArtwork = (
  artwork: SubmittedArtwork
): artwork is ChainSubmittedArtwork => "chainEntry" in artwork;

/**
 * Interface for the artwork submission data
 */
interface ArtworkSubmissionData {
  collaborators?: ApiMemeCollaboratorProfile[];
  proposalFrame?: ProposalCardLayout | null | undefined;
  imageFile?: File | undefined;
  existingMedia?:
    | {
        url: string;
        mimeType: string;
      }
    | undefined;
  externalMedia?:
    | {
        url: string;
        mimeType: string;
      }
    | undefined;
  traits: TraitsData;
  operationalData?: OperationalData;
  isAdditionalActionPromised: boolean;
  waveId: string;
  waveName: string;
  termsOfService: string | null;
  /** Replace this entry's content instead of submitting a new entry. */
  editTarget?: CompetitionEntryEditTarget | undefined;
}

interface SubmissionOptions extends PhaseChangeCallbacks {
  readonly onSuccess?: ((data: SubmittedArtwork) => void) | undefined;
  readonly onError?: ((error: Error) => void) | undefined;
  readonly expectedAuthStateFingerprint: string;
  readonly identityChangedMessage: string;
}

/** Why a submit can't start (invalid artwork, a changed wallet), or null. */
function getSubmitRefusal(
  data: ArtworkSubmissionData,
  signerAddress: string,
  options: SubmissionOptions,
  locale: MessageLocale
): string | null {
  const validationError = getArtworkValidationError(data, locale);
  if (validationError) return validationError;
  return isSubmissionWalletCurrent({
    signerAddress,
    expectedAuthStateFingerprint: options.expectedAuthStateFingerprint,
  })
    ? null
    : options.identityChangedMessage;
}

// Keep these failures stable for onError and onPhaseChange. Translate only
// their presentation, never a wallet or server's arbitrary error details.
const authRequired = "Authentication required";
const scopeRequired = "Competition entry scope is required";
const mediaRequired = "Upload a file or provide valid media.";

function artworkFailureCopy(
  locale: MessageLocale,
  message: string | undefined
) {
  switch (message) {
    case authRequired:
      return t(locale, "waves.artSubmission.validation.authRequired");
    case scopeRequired:
      return t(locale, "waves.artSubmission.validation.scopeRequired");
    case mediaRequired:
      return t(locale, "waves.artSubmission.validation.mediaRequired");
    default:
      return message;
  }
}

const isSubmissionSignerCurrent = (signerAddress: string): boolean =>
  getWalletAddress()?.toLowerCase() === signerAddress.toLowerCase();

const isSubmissionWalletCurrent = ({
  signerAddress,
  expectedAuthStateFingerprint,
}: {
  readonly signerAddress: string;
  readonly expectedAuthStateFingerprint: string;
}): boolean => {
  const walletAddress = getWalletAddress();
  if (!isSubmissionSignerCurrent(signerAddress)) {
    return false;
  }

  return (
    getAuthStateFingerprint({ walletAddress, jwt: getAuthJwt() }) ===
    expectedAuthStateFingerprint
  );
};

function useArtworkUpload({
  updatePhase,
  setUploadProgress,
  setToast,
  locale,
}: {
  readonly locale: MessageLocale;
  readonly updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks,
    error?: string,
    errorCode?: string | null,
    callbackError?: string
  ) => void;
  readonly setUploadProgress: (progress: number) => void;
  readonly setToast: ReturnType<typeof useAuth>["setToast"];
}) {
  return useMutation<
    ApiDropMedia, // Response type
    Error, // Error type
    {
      file: File;
      callbacks?: PhaseChangeCallbacks | undefined;
    }
  >({
    mutationFn: async ({ file, callbacks }) => {
      updatePhase("uploading", callbacks);

      // The artwork becomes a decision entry, which keeps the original file.
      return multiPartUpload({
        file,
        path: "drop",
        purpose: ApiMediaUploadPurpose.DecisionEntry,
        onProgress: setUploadProgress,
      });
    },
    onError: (error, variables) => {
      console.error("Upload error:", error);
      const reason = error.message || error.toString();
      const errorMsg = t(
        locale,
        "waves.artSubmission.upload.failedWithReason",
        {
          reason:
            reason || t(locale, "waves.artSubmission.upload.unknownError"),
        }
      );
      const callbackError = t(
        DEFAULT_LOCALE,
        "waves.artSubmission.upload.failedWithReason",
        {
          reason:
            reason ||
            t(DEFAULT_LOCALE, "waves.artSubmission.upload.unknownError"),
        }
      );
      updatePhase("error", variables.callbacks, errorMsg, null, callbackError);

      setToast({
        message: errorMsg,
        type: "error",
      });
    },
  });
}

function getArtworkValidationError(
  data: ArtworkSubmissionData,
  locale: MessageLocale
): string | null {
  const hasExisting = Boolean(data.existingMedia?.url.trim());
  const hasExternal = Boolean(data.externalMedia?.url.trim());
  if (!data.imageFile && !hasExisting && !hasExternal)
    return t(locale, "waves.artSubmission.validation.mediaRequired");
  if (hasExisting && !data.existingMedia?.mimeType)
    return t(locale, "waves.artSubmission.validation.mediaType");
  if (hasExternal && !data.externalMedia?.mimeType)
    return t(locale, "waves.artSubmission.validation.urlType");
  if (!data.traits.title)
    return t(locale, "waves.artSubmission.validation.title");
  const validation = getSubmissionMetadataLengthValidation({
    traits: data.traits,
    operationalData: data.operationalData,
    isAdditionalActionPromised: data.isAdditionalActionPromised,
  });
  if (!validation.hasErrors) return null;
  const fields = validation.errors.map(
    (item) =>
      `${item.dataKey} (${formatInteger(locale, item.length)}/${formatInteger(locale, item.maxLength)})`
  );
  return t(locale, "waves.artSubmission.validation.metadata", {
    fields: formatList(locale, fields, { type: "unit", style: "short" }),
  });
}

function useArtworkSubmissionPost(
  competition: ApiCompetition | null,
  updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks,
    error?: string,
    errorCode?: string | null
  ) => void
) {
  const { setToast, requestAuth } = useAuth();
  const locale = useBrowserLocale();
  const submitCompetitionEntry = useCompetitionEntrySubmit(competition);
  const submitChainEntry = useChainEntrySubmit(competition);
  const editChainEntry = useChainEntryEdit(competition);
  const chainEditCheck = useChainEditCheck(competition);
  const queryClient = useQueryClient();
  return useMutation<
    SubmittedArtwork, // Response type
    Error, // Error type
    {
      data: ApiCreateDropRequest;
      callbacks?: PhaseChangeCallbacks | undefined;
      expectedAuthStateFingerprint: string;
      signerAddress: string;
      identityChangedMessage: string;
      editTarget?: CompetitionEntryEditTarget | undefined;
      /** The route check's version, when it ran before an upload. */
      chainEditFrom?: Hex | undefined;
    }
  >({
    mutationFn: async ({
      data,
      callbacks,
      expectedAuthStateFingerprint,
      signerAddress,
      editTarget,
      chainEditFrom,
    }) => {
      // Update phase to processing
      updatePhase("processing", callbacks);

      // An entry on the 6529 Network is edited there (useChainEditCheck).
      if (editTarget && submitChainEntry) {
        const filledFrom =
          chainEditFrom ?? (await chainEditCheck(editTarget, signerAddress));
        if (!editChainEntry || filledFrom === null) {
          throw waveMovedRefusal(locale);
        }
        return sendChainEdit({
          editChainEntry,
          dropId: editTarget.dropId,
          openedOn: filledFrom,
          data,
          signerAddress,
          callbacks,
          locale,
          updatePhase,
          queryClient,
        });
      }

      if (submitChainEntry) {
        if (!competition) {
          throw new Error(scopeRequired);
        }
        return sendChainEntry({
          submitChainEntry,
          data,
          signerAddress,
          callbacks,
          locale,
          updatePhase,
          queryClient,
        });
      }

      // Ensure user is authenticated
      const { success } = await requestAuth({
        expectedAuthStateFingerprint,
      });
      if (!success) {
        throw new Error(authRequired);
      }

      const currentWalletAddress = getWalletAddress();
      if (currentWalletAddress?.toLowerCase() !== signerAddress.toLowerCase()) {
        throw new Error(ACTIVE_WALLET_CHANGED_ERROR);
      }

      // An edit says when the wallet is asked and when it has signed.
      return editTarget
        ? submitCompetitionEntry(data, editTarget, {
            onSigning: () => updatePhase("signing", callbacks),
            onSigned: () => updatePhase("processing", callbacks),
          })
        : submitCompetitionEntry(data);
    },
    onSuccess: (artwork, variables) => {
      updatePhase("success", variables.callbacks);

      if (variables.editTarget && isChainSubmittedArtwork(artwork)) {
        // A block holds the edit. The new version shows on the entry's drop
        // once the backend writes the edit into the first drop, and the
        // entry shows as it was until then.
        setToast(
          artwork.pending
            ? {
                message: t(locale, "waves.artSubmission.upload.editPending"),
                type: "warning",
              }
            : {
                title: inBlockWords(locale).done,
                description: inBlockWords(locale).entryNote,
                type: "success",
              }
        );
        return;
      }
      if (variables.editTarget) {
        setToast({
          message: t(locale, "memes.entryEdit.saved"),
          type: "success",
        });
        return;
      }

      // Show success toast
      if (isChainSubmittedArtwork(artwork) && artwork.pending) {
        setToast({
          message: t(locale, "waves.artSubmission.upload.artworkPending"),
          type: "warning",
        });
        return;
      }
      // On the 6529 Network a block holds it; 6529.io lists it once its
      // block is final.
      setToast(
        isChainSubmittedArtwork(artwork)
          ? {
              title: inBlockWords(locale).done,
              description: inBlockWords(locale).entryNote,
              type: "success",
            }
          : {
              title: t(
                locale,
                "waves.streamControls.submissions.artworkSubmitted"
              ),
              type: "success",
            }
      );
    },
    onError: (error, variables) => {
      if (isUserRejectedSigningError(error)) {
        // An edit says so in the form; nothing was sent.
        if (variables.editTarget) {
          const declined = getEditFailure(locale, error);
          updatePhase(
            declined.phase,
            variables.callbacks,
            declined.message,
            declined.code
          );
        } else updatePhase("idle", variables.callbacks);
        return;
      }
      console.error("Submission error:", error);
      if (error.message === ACTIVE_WALLET_CHANGED_ERROR) {
        updatePhase(
          "error",
          variables.callbacks,
          variables.identityChangedMessage
        );
        setToast({ message: variables.identityChangedMessage, type: "error" });
        return;
      }
      if (isWalletSigningError(error)) {
        // Shown in the form, not as a toast; the wallet's own text is logged.
        updatePhase(
          "error",
          variables.callbacks,
          t(
            locale,
            variables.editTarget
              ? "memes.entryEdit.signingFailed"
              : "memes.submission.signing.failed"
          )
        );
        return;
      }
      if (variables.editTarget) {
        const failure = getEditFailure(locale, error);
        const editErrorMsg = failure.message;
        updatePhase(
          failure.phase,
          variables.callbacks,
          editErrorMsg,
          failure.code
        );
        setToast({
          type: "error",
          title: t(locale, "memes.entryEdit.saveFailedTitle"),
          description: editErrorMsg,
        });
        return;
      }
      const chainReason = chainEntryFailure(locale, error);
      if (chainReason !== null) {
        updatePhase("error", variables.callbacks, chainReason);
        setToast({
          type: "error",
          title: t(locale, "memes.submission.failedTitle"),
          description: chainIdentityPointer(locale, error) ?? chainReason,
        });
        return;
      }
      const errorMsg =
        getToastErrorDetails(error) ?? t(locale, "memes.submission.failed");
      const localized = artworkFailureCopy(locale, error.message);
      updatePhase("error", variables.callbacks, errorMsg);

      setToast({
        type: "error",
        title: t(locale, "memes.submission.failedTitle"),
        description: t(locale, "common.pleaseTryAgain"),
        details: localized === error.message ? errorMsg : localized,
      });
    },
  });
}

async function prepareArtworkRequest({
  data,
  signerAddress,
  isSafeSignature,
  expectedAuthStateFingerprint,
  identityChangedMessage,
  callbacks,
  locale,
  upload,
  updatePhase,
  setToast,
}: {
  readonly data: ArtworkSubmissionData;
  readonly signerAddress: string;
  readonly isSafeSignature: boolean;
  readonly expectedAuthStateFingerprint: string;
  readonly identityChangedMessage: string;
  readonly callbacks: PhaseChangeCallbacks;
  readonly locale: ReturnType<typeof useBrowserLocale>;
  readonly upload: ReturnType<typeof useArtworkUpload>["mutateAsync"];
  readonly updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks,
    error?: string
  ) => void;
  readonly setToast: ReturnType<typeof useAuth>["setToast"];
}) {
  const existingUrl = data.existingMedia?.url.trim() ?? "";
  const externalUrl = data.externalMedia?.url.trim() ?? "";
  let media: ApiDropMedia;

  if (data.imageFile) {
    media = await upload({
      file: data.imageFile,
      callbacks,
    });
  } else if (existingUrl && data.existingMedia) {
    media = {
      url: existingUrl,
      mime_type: data.existingMedia.mimeType,
    };
  } else if (externalUrl && data.externalMedia) {
    media = {
      url: externalUrl,
      mime_type: data.externalMedia.mimeType,
    };
  } else {
    throw new Error(mediaRequired);
  }

  let operationalData = data.operationalData;
  let proposalFrameMetadata: ProposalFrameMetadata | null = null;
  if (data.proposalFrame) {
    updatePhase("processing", callbacks);
    const framed = await prepareProposalCard({
      media,
      layout: data.proposalFrame,
      title: data.traits.title,
      locale,
      operationalData,
      uploadThumbnail: async (file) => {
        const uploaded = await upload({
          file,
          callbacks,
        });
        updatePhase("processing", callbacks);
        return uploaded;
      },
      assertIdentity: () => {
        if (
          !isSubmissionWalletCurrent({
            signerAddress,
            expectedAuthStateFingerprint: expectedAuthStateFingerprint,
          })
        ) {
          throw new Error(ACTIVE_WALLET_CHANGED_ERROR);
        }
      },
    }).catch((error: unknown) => {
      setToast({
        type: "error",
        message:
          getToastErrorDetails(error) ??
          t(locale, "memes.proposalFrame.publishError"),
      });
      throw error;
    });
    media = framed.media;
    operationalData = framed.operationalData;
    proposalFrameMetadata = framed.metadata;
  }

  if (!isSubmissionSignerCurrent(signerAddress)) {
    setToast({ message: identityChangedMessage, type: "error" });
    throw new Error(ACTIVE_WALLET_CHANGED_ERROR);
  }
  const signingAuthStateFingerprint = getAuthStateFingerprint({
    walletAddress: getWalletAddress(),
    jwt: getAuthJwt(),
  });

  // Step 2: Transform data to API format
  const transformedRequest = transformToApiRequest({
    collaboratorIds: data.collaborators?.map((profile) => profile.id) ?? [],
    waveId: data.waveId,
    traits: data.traits,
    operationalData,
    isAdditionalActionPromised: data.isAdditionalActionPromised,
    media,
    signerAddress,
    isSafeSignature,
  });

  // An edit keeps the entry's collaborators: invitations are set only when
  // submitting a new artwork.
  if (data.editTarget) delete transformedRequest.collaborator_ids;

  if (proposalFrameMetadata) {
    transformedRequest.metadata.push({
      data_key: PROPOSAL_FRAME_METADATA_KEY,
      data_value: JSON.stringify(proposalFrameMetadata),
    });
  }

  return { transformedRequest, signingAuthStateFingerprint };
}

/**
 * Hook for submitting artwork with enhanced UX
 */
export function useArtworkSubmissionMutation(
  explicitCompetition?: ApiCompetition | null
) {
  const context = useOptionalCompetition();
  const competition =
    explicitCompetition === undefined
      ? (context?.competition ?? null)
      : explicitCompetition;
  const locale = useBrowserLocale();
  const { setToast } = useAuth();
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submissionPhase, setSubmissionPhase] =
    useState<SubmissionPhase>("idle");
  const [submissionError, setSubmissionError] = useState<string | undefined>(
    undefined
  );
  const [submissionErrorCode, setSubmissionErrorCode] = useState<string | null>(
    null
  );
  // How the last attempt's wallet signature ended, when it stopped there.
  const [signingOutcome, setSigningOutcome] =
    useState<SubmissionSigningOutcome>(null);
  const submissionInFlightRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Update submission phase with callbacks
  const updatePhase = useCallback(
    (
      phase: SubmissionPhase,
      callbacks?: PhaseChangeCallbacks,
      error?: string,
      errorCode: string | null = null,
      callbackError: string | undefined = error
    ) => {
      setSubmissionPhase(phase);
      setSubmissionError(error);
      setSubmissionErrorCode(errorCode);

      callbacks?.onPhaseChange?.(phase, callbackError);
    },
    []
  );

  const uploadMutation = useArtworkUpload({
    updatePhase,
    setUploadProgress,
    setToast,
    locale,
  });

  const submissionMutation = useArtworkSubmissionPost(competition, updatePhase);
  const chainEditCheck = useChainEditCheck(competition);

  /**
   * Submit the artwork with media upload
   */
  const submitArtwork = async (
    data: ArtworkSubmissionData,
    signerAddress: string,
    isSafeSignature: boolean,
    options: SubmissionOptions
  ) => {
    if (submissionInFlightRef.current) {
      return null;
    }

    try {
      // Reset state for a new submission
      setUploadProgress(0);
      setSubmissionError(undefined);
      setSubmissionErrorCode(null);
      setSigningOutcome(null);

      const refusal = getSubmitRefusal(data, signerAddress, options, locale);
      if (refusal) {
        setToast({ message: refusal, type: "error" });
        return null;
      }

      submissionInFlightRef.current = true;
      setIsSubmitting(true);

      // Create callbacks object
      const callbacks = { onPhaseChange: options?.onPhaseChange };

      // An edit's route is checked before any upload, so a refused edit
      // leaves no file behind. Its refusal reads as a failed save does.
      const editTarget = data.editTarget;
      const chainEditFrom = editTarget
        ? await chainEditCheck(editTarget, signerAddress).catch(
            (error: unknown) => {
              setToast({
                type: "error",
                title: t(locale, "memes.entryEdit.saveFailedTitle"),
                description: getEditFailure(locale, error).message,
              });
              throw error;
            }
          )
        : null;

      const { transformedRequest, signingAuthStateFingerprint } =
        await prepareArtworkRequest({
          data,
          signerAddress,
          isSafeSignature,
          callbacks,
          locale,
          expectedAuthStateFingerprint: options.expectedAuthStateFingerprint,
          identityChangedMessage: options.identityChangedMessage,
          upload: uploadMutation.mutateAsync,
          updatePhase,
          setToast,
        });

      // Step 3: Sign the drop (an edit reports its own signing step)
      if (!data.editTarget) updatePhase("signing", callbacks);
      // Step 4: Submit the signed drop
      const result = await submissionMutation.mutateAsync({
        data: transformedRequest,
        callbacks,
        expectedAuthStateFingerprint: signingAuthStateFingerprint,
        signerAddress,
        identityChangedMessage: options.identityChangedMessage,
        editTarget: data.editTarget,
        chainEditFrom: chainEditFrom ?? undefined,
      });

      // Call success callback if provided
      options.onSuccess?.(result);

      return result;
    } catch (error) {
      // How the wallet signature ended, for the form's inline message.
      setSigningOutcome(getSubmissionSigningOutcome(error));
      const failure = getSubmitFailure(
        locale,
        error,
        Boolean(data.editTarget),
        options.identityChangedMessage
      );
      updatePhase(
        failure.phase,
        { onPhaseChange: options.onPhaseChange },
        data.editTarget
          ? failure.message
          : artworkFailureCopy(locale, failure.message),
        failure.code,
        failure.message
      );
      // Call error callback if provided
      if (failure.phase === "error" && error instanceof Error)
        options.onError?.(error);
      return null;
    } finally {
      submissionInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  return {
    submitArtwork,
    isSubmitting,
    isUploading: uploadMutation.isPending,
    isSigning: submissionPhase === "signing",
    isProcessing: submissionMutation.isPending,
    uploadProgress,
    submissionPhase,
    submissionError,
    /** The structured code of the last failure (or a declined edit signature). */
    submissionErrorCode,
    signingOutcome,
    isSuccess: submissionMutation.isSuccess,
    isError: uploadMutation.isError || submissionMutation.isError,
    error: uploadMutation.error ?? submissionMutation.error,
    reset: () => {
      uploadMutation.reset();
      submissionMutation.reset();
      setUploadProgress(0);
      setSubmissionPhase("idle");
      setSubmissionError(undefined);
      setSubmissionErrorCode(null);
      setSigningOutcome(null);
    },
  };
}
