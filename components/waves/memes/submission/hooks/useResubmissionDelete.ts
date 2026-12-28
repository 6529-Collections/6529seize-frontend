"use client";

import { useAuth } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMyStreamActionsOptional } from "@/contexts/wave/MyStreamContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { deleteDrop } from "@/services/api/signed-drop-writes";
import { isSignedWriteCancelled } from "@/lib/device-signing/signing-decision";
import { useCallback, useContext, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  invalidateChainEntryQueries,
  useChainEntryWriters,
  type ChainEntryWriters,
} from "@/components/chain-waves/useChainEntryWriters";
import { ChainEntryPendingError } from "@/lib/chain-waves/entryWriters";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { isRefusedInBlock } from "@/lib/chain-waves/inBlock";
import {
  inBlockOutcome,
  subscribeInBlock,
} from "@/lib/chain-waves/inBlockWatch";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import {
  chainWriteDetails,
  chainWriteFailure,
  withdrawalPendingMessage,
} from "@/components/chain-waves/chainWavesErrorMessage";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { SupportedLocale } from "@/i18n/locales";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  isChainSubmittedArtwork,
  type SubmittedArtwork,
} from "./useArtworkSubmissionMutation";

// The private helper returns this canonical status. Translate only the toast.
const ORIGINAL_WITHDRAWN = "Original submission withdrawn.";

interface UseResubmissionDeleteParams {
  readonly sourceDrop?: ExtendedDrop | undefined;
  readonly onClose: () => void;
  readonly onSourceDropDeleted?: (() => void) | undefined;
}

/**
 * Withdraws the original on the 6529 Network; returns what to tell the
 * author. A withdrawal sent but in no block yet counts as done: it may still
 * land, and sending it again would only be refused.
 */
async function withdrawOriginal(
  chainEntries: ChainEntryWriters,
  dropId: string
): Promise<string> {
  try {
    await chainEntries.withdrawEntry({ dropId });
    return ORIGINAL_WITHDRAWN;
  } catch (error) {
    if (error instanceof ChainEntryPendingError) {
      return error.message;
    }
    throw error;
  }
}

function originalSubmissionNotice(
  locale: SupportedLocale,
  withdrawal: string | null
): AppToastInput {
  if (withdrawal === null) {
    return {
      message: t(locale, "chainIdentity.waves.withdraw.originalDeleted"),
      type: "warning",
    };
  }
  if (withdrawal === ORIGINAL_WITHDRAWN) {
    // A block holds the withdrawal. Its block is final later.
    return {
      title: t(locale, "chainIdentity.waves.withdraw.originalWithdrawn"),
      description: inBlockWords(locale).note,
      type: "warning",
    };
  }
  return {
    message: withdrawalPendingMessage(locale, withdrawal),
    type: "warning",
  };
}

export function useResubmissionDelete({
  sourceDrop,
  onClose,
  onSourceDropDeleted,
}: UseResubmissionDeleteParams) {
  const { requestAuth, setToast } = useAuth();
  const locale = useBrowserLocale();
  const { addOptimisticDrop, invalidateDrops } = useContext(
    ReactQueryWrapperContext
  );
  const myStream = useMyStreamActionsOptional();
  const queryClient = useQueryClient();
  // On the 6529 Network the original is withdrawn by its author's wallet.
  const chainEntries = useChainEntryWriters();
  const [replacementDrop, setReplacementDrop] = useState<Pick<
    ApiDrop,
    "title" | "metadata"
  > | null>(null);
  // A new version sent to the 6529 Network that isn't final yet: no block
  // held it when the wait ended, or its block isn't final. It may still not
  // stand (a block not kept, then its time passing), so the original stays
  // until it is final; the author can withdraw it from its menu later.
  const [replacementPending, setReplacementPending] = useState(false);
  // Of those, one a block holds, waiting for that block to be final.
  const [replacementInBlock, setReplacementInBlock] = useState(false);
  // Of those, one a final block refused: it didn't go in.
  const [replacementFailed, setReplacementFailed] = useState(false);
  const [isDeletingOriginal, setIsDeletingOriginal] = useState(false);
  const [deleteOriginalError, setDeleteOriginalError] = useState<string | null>(
    null
  );

  const handleResubmissionSuccess = useCallback(
    async (drop: SubmittedArtwork) => {
      if (isChainSubmittedArtwork(drop)) {
        // No 6529.io drop to cache until its index lists the entry.
        setReplacementDrop({ title: drop.title, metadata: drop.metadata });
        setReplacementPending(true);
        setReplacementInBlock(!drop.pending);
        setReplacementFailed(false);
        setDeleteOriginalError(null);
        if (!drop.pending) {
          // In a block: the original may go only once that block is final.
          // Refused, its time passed with its block not kept, or no longer
          // followed (its time to follow ran out): withdrawing can't be
          // undone, so the original stays, to withdraw from its menu once
          // the new version shows. Meanwhile it says done only while a
          // block holds it OK: not while its block wasn't kept, nor while a
          // block not final refused it.
          const txId = String(drop.chainEntry.txId).toLowerCase();
          const stop = subscribeInBlock((record) => {
            if (
              record.txId.toLowerCase() === txId &&
              (record.phase === "in_block" || record.phase === "waiting")
            ) {
              setReplacementInBlock(
                record.phase === "in_block" && !isRefusedInBlock(record)
              );
            }
          });
          void inBlockOutcome(drop.chainEntry.txId).then((outcome) => {
            stop();
            setReplacementInBlock(false);
            setReplacementFailed(outcome === "failed");
            if (outcome === "final") {
              setReplacementPending(false);
            }
          });
        }
        return;
      }
      try {
        await addOptimisticDrop({ drop });
      } catch (error) {
        console.error(
          "[MemesArtSubmissionContainer] Failed to cache resubmitted drop",
          error
        );
        invalidateDrops();
      }

      setReplacementDrop(drop);
      setDeleteOriginalError(null);
    },
    [addOptimisticDrop, invalidateDrops]
  );

  const handleDeleteOriginal = useCallback(async () => {
    if (!sourceDrop || isDeletingOriginal || replacementPending) {
      return;
    }

    setIsDeletingOriginal(true);
    setDeleteOriginalError(null);

    // On the 6529 Network the withdrawal carries its own signature.
    const { success } = chainEntries ? { success: true } : await requestAuth();
    if (!success) {
      setIsDeletingOriginal(false);
      return;
    }

    let didClose = false;

    try {
      let withdrawal: string | null = null;
      if (chainEntries) {
        withdrawal = await withdrawOriginal(chainEntries, sourceDrop.id);
      } else {
        await deleteDrop({ dropId: sourceDrop.id, waveId: sourceDrop.wave.id });
      }

      setToast(originalSubmissionNotice(locale, withdrawal));
      invalidateDrops();
      if (chainEntries) {
        void invalidateChainEntryQueries(queryClient, sourceDrop.wave.id).catch(
          () => undefined
        );
      }
      myStream?.processDropRemoved(sourceDrop.wave.id, sourceDrop.id);
      setIsDeletingOriginal(false);
      didClose = true;
      onClose();
      onSourceDropDeleted?.();
    } catch (error) {
      if (didClose) {
        throw error;
      }
      // Cancelled at the signing prompt: nothing was sent.
      if (isSignedWriteCancelled(error) || isUserRejectedSigningError(error)) {
        setIsDeletingOriginal(false);
        return;
      }

      let message = t(
        locale,
        chainEntries
          ? "chainIdentity.waves.withdraw.originalUnavailable"
          : "chainIdentity.waves.withdraw.deleteUnavailable"
      );
      if (chainEntries) {
        // The 6529 Network's reason in plain words, and that a refusal from
        // a block still paid its fee.
        message = chainWriteFailure(locale, error, message, "withdrawal");
      } else if (error instanceof Error) {
        message = error.message;
      } else if (typeof error === "string") {
        message = error;
      }
      setDeleteOriginalError(message);
      // A withdrawal the 6529 Network refused gives its reason under a
      // title, so 6529.io's wording for connection errors never replaces it.
      setToast(
        chainEntries
          ? {
              type: "error",
              title: t(locale, "chainIdentity.waves.withdraw.originalFailed"),
              description:
                chainIdentityPointer(locale, error) ??
                chainWriteFailure(
                  locale,
                  error,
                  t(locale, "common.pleaseTryAgain"),
                  "withdrawal"
                ),
              details: chainWriteDetails(error),
            }
          : { message, type: "error" }
      );
      setIsDeletingOriginal(false);
    }
  }, [
    sourceDrop,
    isDeletingOriginal,
    replacementPending,
    chainEntries,
    queryClient,
    locale,
    requestAuth,
    setToast,
    invalidateDrops,
    myStream,
    onClose,
    onSourceDropDeleted,
  ]);

  const handleDeleteOriginalClick = useCallback(() => {
    void handleDeleteOriginal();
  }, [handleDeleteOriginal]);

  const handleKeepBoth = useCallback(() => {
    onClose();
  }, [onClose]);

  return {
    replacementDrop,
    replacementPending,
    replacementInBlock,
    replacementFailed,
    // On the 6529 Network the original is withdrawn, not deleted.
    withdrawsOriginal: chainEntries !== null,
    isDeletingOriginal,
    deleteOriginalError,
    handleResubmissionSuccess,
    handleDeleteOriginalClick,
    handleKeepBoth,
  };
}
