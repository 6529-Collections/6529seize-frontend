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
import {
  isUserRejectedSigningError,
  isWalletSigningError,
} from "@/helpers/wallet-error.helpers";
import {
  getSubmissionSigningOutcome,
  type SubmissionSigningOutcome,
  toChainWalletSigningError,
} from "../utils/submissionSigningOutcome";
import { getAuthStateFingerprint } from "@/services/auth/auth-token-fingerprint";
import { getAuthJwt, getWalletAddress } from "@/services/auth/auth.utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useContext, useRef, useState } from "react";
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
import type { ApiDropMetadata } from "@/generated/models/ApiDropMetadata";
import {
  ACTIVE_WALLET_CHANGED_ERROR,
  chainEntryFailure,
  getEditFailure,
  getSubmitFailure,
} from "./artworkSubmissionFailures";
import { ChainEntryEditOpenedOn } from "@/components/chain-waves/ChainEntryEditOpenedOn";
import { chainEntryEditRoute } from "@/components/chain-waves/chainEntryEditRoute";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import { chainWriteFailure } from "@/components/chain-waves/chainWavesErrorMessage";
import {
  invalidateChainEntryQueries,
  useChainEntryEdit,
  useChainEntrySubmit,
  type ChainEntryEdit,
  type ChainEntrySubmit,
} from "@/components/chain-waves/useChainEntryWriters";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import {
  ChainEntryPendingError,
  EDIT_PENDING,
  type ChainEntryReceipt,
} from "@/lib/chain-waves/entryWriters";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { heldEntryIn } from "@/lib/chain-waves/heldWrites";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { followedInBlock, resumeInBlock } from "@/lib/chain-waves/inBlockWatch";

/**
 * An artwork the 6529 Network took as an entry. 6529.io lists it once its
 * index reads it from the chain, so there is no 6529.io drop yet.
 */
export interface ChainSubmittedArtwork {
  readonly chainEntry: ChainEntryReceipt;
  readonly title: string | null;
  readonly metadata: ApiDropMetadata[];
  /** Sent, but in no block when the wait ended: it may still land. */
  readonly pending: boolean;
}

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

/**
 * Phase transition callback type
 */
interface PhaseChangeCallbacks {
  onPhaseChange?:
    | ((phase: SubmissionPhase, error?: string) => void)
    | undefined;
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
  options: SubmissionOptions
): string | null {
  const validationError = getArtworkValidationError(data);
  if (validationError) return validationError;
  return isSubmissionWalletCurrent({
    signerAddress,
    expectedAuthStateFingerprint: options.expectedAuthStateFingerprint,
  })
    ? null
    : options.identityChangedMessage;
}

const ARTWORK_PENDING =
  "Your artwork was sent to the 6529 Network but isn't in a block yet. It may still land, so check in a few minutes before you send it again.";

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
}: {
  readonly updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks,
    error?: string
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
      const errorMsg = `Error uploading file: ${
        error.message || error.toString() || "Unknown error"
      }`;
      updatePhase("error", variables.callbacks, errorMsg);

      setToast({
        message: errorMsg,
        type: "error",
      });
    },
  });
}

function getArtworkValidationError(data: ArtworkSubmissionData): string | null {
  const hasExisting = Boolean(data.existingMedia?.url.trim());
  const hasExternal = Boolean(data.externalMedia?.url.trim());
  if (!data.imageFile && !hasExisting && !hasExternal)
    return "Upload a file or provide valid media.";
  if (hasExisting && !data.existingMedia?.mimeType)
    return "Select the media type for this media.";
  if (hasExternal && !data.externalMedia?.mimeType)
    return "Select the media type for your URL.";
  if (!data.traits.title) return "Add a title for your artwork.";
  const validation = getSubmissionMetadataLengthValidation({
    traits: data.traits,
    operationalData: data.operationalData,
    isAdditionalActionPromised: data.isAdditionalActionPromised,
  });
  if (!validation.hasErrors) return null;
  const fields = validation.errors
    .map((item) => `${item.dataKey} (${item.length}/${item.maxLength})`)
    .join(", ");
  return `Metadata exceeds character limits for: ${fields}`;
}

/**
 * Sends an entry to the 6529 Network. The consent and the entry carry the
 * artist's own wallet signatures; no 6529.io sign-in is needed to send them.
 */
async function sendChainEntry({
  submitChainEntry,
  data,
  signerAddress,
  callbacks,
  locale,
  updatePhase,
  queryClient,
}: {
  readonly submitChainEntry: ChainEntrySubmit;
  readonly data: ApiCreateDropRequest;
  readonly signerAddress: string;
  readonly callbacks: PhaseChangeCallbacks | undefined;
  readonly locale: ReturnType<typeof useBrowserLocale>;
  readonly updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks
  ) => void;
  readonly queryClient: ReturnType<typeof useQueryClient>;
}): Promise<ChainSubmittedArtwork> {
  if (getWalletAddress()?.toLowerCase() !== signerAddress.toLowerCase()) {
    throw new Error(ACTIVE_WALLET_CHANGED_ERROR);
  }
  // An entry in this wave a block took, from any form or tab of this
  // browser, holds the next one until its block is final.
  resumeInBlock();
  if (heldEntryIn(followedInBlock(), data.wave_id, signerAddress) !== null) {
    throw new ChainOperationError("rejected", inBlockWords(locale).held);
  }
  let chainEntry: ChainEntryReceipt;
  let pending = false;
  // Updated from onStage, so kept in an object TypeScript won't narrow.
  const walletStage = { waiting: false };
  try {
    chainEntry = await submitChainEntry({
      request: data,
      terms: null,
      onStage: (stage) => {
        walletStage.waiting = stage === "wallet";
        updatePhase(stage === "wallet" ? "signing" : "processing", callbacks);
      },
    });
  } catch (error) {
    const signingFailure = toChainWalletSigningError(error, {
      waitingForWallet: walletStage.waiting,
      isKnownChainFailure: chainEntryFailure(locale, error) !== null,
    });
    if (signingFailure) throw signingFailure;
    // Sent but in no block yet: it may still land, so it counts as
    // sent and the form offers no retry.
    if (!(error instanceof ChainEntryPendingError) || !error.receipt) {
      throw error;
    }
    chainEntry = error.receipt;
    pending = true;
  }
  await invalidateChainEntryQueries(queryClient, data.wave_id).catch(
    () => undefined
  );
  return {
    chainEntry,
    title: data.title ?? null,
    metadata: data.metadata,
    pending,
  };
}

/**
 * Sends an edit of the artist's entry on the 6529 Network (rule version
 * 16): the new content, made as a new entry's is, replaces the entry the
 * drop is. Like an entry it needs no 6529.io sign-in.
 */
async function sendChainEdit({
  editChainEntry,
  dropId,
  openedOn,
  data,
  signerAddress,
  inDesktop,
  callbacks,
  locale,
  updatePhase,
  queryClient,
}: {
  readonly editChainEntry: ChainEntryEdit;
  readonly dropId: string;
  /** The entry version the form was filled from. */
  readonly openedOn: Hex;
  readonly data: ApiCreateDropRequest;
  readonly signerAddress: string;
  readonly inDesktop: boolean;
  readonly callbacks: PhaseChangeCallbacks | undefined;
  readonly locale: ReturnType<typeof useBrowserLocale>;
  readonly updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks
  ) => void;
  readonly queryClient: ReturnType<typeof useQueryClient>;
}): Promise<ChainSubmittedArtwork> {
  if (getWalletAddress()?.toLowerCase() !== signerAddress.toLowerCase()) {
    throw new Error(ACTIVE_WALLET_CHANGED_ERROR);
  }
  let chainEntry: ChainEntryReceipt;
  let pending = false;
  // Updated from onStage, so kept in an object TypeScript won't narrow.
  const walletStage = { waiting: false };
  try {
    chainEntry = await editChainEntry({
      dropId,
      openedOn,
      request: data,
      terms: null,
      inDesktop,
      onStage: (stage) => {
        walletStage.waiting = stage === "wallet";
        updatePhase(stage === "wallet" ? "signing" : "processing", callbacks);
      },
    });
  } catch (error) {
    const signingFailure = toChainWalletSigningError(error, {
      waitingForWallet: walletStage.waiting,
      isKnownChainFailure: chainWriteFailure(locale, error, "", "edit") !== "",
    });
    if (signingFailure) throw signingFailure;
    // Sent but in no block yet: it may still land, so it counts as sent
    // and the form offers no retry.
    if (!(error instanceof ChainEntryPendingError) || !error.receipt) {
      throw error;
    }
    chainEntry = error.receipt;
    pending = true;
  }
  await invalidateChainEntryQueries(queryClient, data.wave_id).catch(
    () => undefined
  );
  return {
    chainEntry,
    title: data.title ?? null,
    metadata: data.metadata,
    pending,
  };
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
  const openedOn = useContext(ChainEntryEditOpenedOn);
  const inDesktop = useIsDesktopBrowserWallet();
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
    }
  >({
    mutationFn: async ({
      data,
      callbacks,
      expectedAuthStateFingerprint,
      signerAddress,
      editTarget,
    }) => {
      // Update phase to processing
      updatePhase("processing", callbacks);

      // An entry on the 6529 Network keeps its votes on chain: 6529.io takes
      // no edit of it. One made there is edited there, from rule version 16;
      // one brought over from 6529.io can't be edited at all.
      if (editTarget && submitChainEntry) {
        const route = editChainEntry
          ? await chainEntryEditRoute(
              queryClient,
              editTarget.dropId,
              signerAddress
            )
          : "imported";
        // The version the entry's panel filled the form from: only that
        // panel opens an edit on the 6529 Network.
        const filledFrom =
          openedOn?.dropId === editTarget.dropId ? openedOn.entryId : null;
        if (route !== "chain" || !editChainEntry || filledFrom === null) {
          // Shaped like the backend's refusal, so the form says it the same way.
          throw Object.assign(
            new Error(t(locale, "memes.entryEdit.error.waveMoved")),
            {
              response: { body: { code: "COMPETITION_ENTRY_EDIT_WAVE_MOVED" } },
            }
          );
        }
        return sendChainEdit({
          editChainEntry,
          dropId: editTarget.dropId,
          openedOn: filledFrom,
          data,
          signerAddress,
          inDesktop,
          callbacks,
          locale,
          updatePhase,
          queryClient,
        });
      }

      if (submitChainEntry) {
        if (!competition) {
          throw new Error("Competition entry scope is required");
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
        throw new Error("Authentication required");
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
        // A block holds the edit; 6529.io lists the new version once that
        // block is final, and shows the entry as it was until then.
        setToast(
          artwork.pending
            ? { message: EDIT_PENDING, type: "warning" }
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
        setToast({ message: ARTWORK_PENDING, type: "warning" });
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
          : { message: "Artwork submitted.", type: "success" }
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
          title: "Couldn't submit this artwork.",
          description: chainIdentityPointer(locale, error) ?? chainReason,
        });
        return;
      }
      const errorMsg =
        getToastErrorDetails(error) ?? "Submission failed. Please try again.";
      updatePhase("error", variables.callbacks, errorMsg);

      setToast({
        type: "error",
        title: "Couldn't submit this artwork.",
        description: "Please try again.",
        details: errorMsg,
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
    throw new Error("Upload a file or provide valid media.");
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
      errorCode: string | null = null
    ) => {
      setSubmissionPhase(phase);
      setSubmissionError(error);
      setSubmissionErrorCode(errorCode);

      callbacks?.onPhaseChange?.(phase, error);
    },
    []
  );

  const uploadMutation = useArtworkUpload({
    updatePhase,
    setUploadProgress,
    setToast,
  });

  const submissionMutation = useArtworkSubmissionPost(competition, updatePhase);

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

      const refusal = getSubmitRefusal(data, signerAddress, options);
      if (refusal) {
        setToast({ message: refusal, type: "error" });
        return null;
      }

      submissionInFlightRef.current = true;
      setIsSubmitting(true);

      // Create callbacks object
      const callbacks = { onPhaseChange: options?.onPhaseChange };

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
        failure.message,
        failure.code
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
