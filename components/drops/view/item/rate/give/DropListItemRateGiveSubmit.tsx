"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-drop-controls";
import { AuthContext } from "@/components/auth/Auth";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import type { DropRateChangeRequest } from "@/entities/IDrop";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropContextProfileContext } from "@/generated/models/ApiDropContextProfileContext";
import { DropSize } from "@/helpers/waves/drop.helpers";
import {
  chainWriteDetails,
  chainWriteFailure,
} from "@/components/chain-waves/chainWavesErrorMessage";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import { t } from "@/i18n/messages";
import { getVoteStateError } from "./voteStateError";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useProfileActionSession } from "@/hooks/useProfileActionSession";
import { commonApiPost } from "@/services/api/common-api";
import { applyWaveDropVoteUpdate } from "@/hooks/waves/invalidateWaveApprovalStatusQueries";
import { useChainWavesWriters } from "@/components/chain-waves/useChainWavesWriters";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { withViewerVote } from "@/lib/chain-waves/optimistic";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useCallback, useContext, useEffect, useRef, useState } from "react";

const DropListItemRateGiveClap = dynamic(
  () => import("./clap/DropListItemRateGiveClap"),
  { ssr: false }
);

const DEFAULT_DROP_RATE_CATEGORY = "Rep";
const DEBOUNCE_DELAY = 300; // milliseconds

export default function DropListItemRateGiveSubmit({
  rate,
  drop,
  canVote,
  onSuccessfulRateChange,
  isMobile = false,
}: {
  readonly rate: number;
  readonly drop: ApiDrop;
  readonly canVote: boolean;
  readonly onSuccessfulRateChange: () => void;
  readonly isMobile?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  const auth = useContext(AuthContext);
  const { setToast, connectedProfile, activeProfileProxy } = auth;
  const { hasProfileSession, isSessionActive, requestAuth } =
    useProfileActionSession(auth);
  const queryClient = useQueryClient();
  const [mutating, setMutating] = useState<boolean>(false);
  const [clickCount, setClickCount] = useState<number>(0);
  const [clickSession, setClickSession] = useState(() => isSessionActive);
  if (clickSession !== isSessionActive) {
    setClickSession(() => isSessionActive);
    setClickCount(0);
  }
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { voteState } = useDropInteractionRules(drop);
  const { applyOptimisticDropUpdate } = useMyStreamActions();
  const optimisticRollbackRef = useRef<(() => void) | null>(null);
  const chainWriters = useChainWavesWriters();

  const savingChainVote = chainWriters !== null && mutating;

  const rateChangeMutation = useMutation({
    mutationFn: async (param: {
      rate: number;
      category: string;
    }): Promise<ApiDrop | null> => {
      if (chainWriters) {
        // On the 6529 Network the vote carries its own signature; the caches
        // show it until 6529.io's index reads it from the chain.
        await chainWriters.vote({ dropId: drop.id, amount: param.rate });
        if (!isSessionActive()) return null;
        applyOptimisticDropUpdate({
          waveId: drop.wave.id,
          dropId: drop.id,
          update: (draft) => {
            if (draft.type === DropSize.FULL) {
              Object.assign(draft, withViewerVote(draft, param.rate));
            }
          },
        });
        return withViewerVote(drop, param.rate);
      }
      return await commonApiPost<DropRateChangeRequest, ApiDrop>({
        endpoint: `drops/${drop.id}/ratings`,
        body: {
          rating: param.rate,
          category: param.category,
        },
      });
    },
    onSuccess: (updatedDrop) => {
      if (!updatedDrop) return;
      onSuccessfulRateChange();
      applyWaveDropVoteUpdate(queryClient, updatedDrop, drop.wave.id, {
        contextProfile: activeProfileProxy
          ? undefined
          : connectedProfile?.handle,
        fromChain: chainWriters !== null,
      });
      optimisticRollbackRef.current = null;
    },
    onError: (error) => {
      optimisticRollbackRef.current?.();
      optimisticRollbackRef.current = null;
      // Cancelled at the wallet prompt: nothing was sent.
      if (isUserRejectedSigningError(error)) {
        return;
      }
      setToast({
        type: "error",
        title: t(locale, "waveDropControls.vote.submitFailed"),
        description:
          chainIdentityPointer(locale, error) ??
          chainWriteFailure(locale, error, t(locale, "common.pleaseTryAgain")),
        details: chainWriteDetails(error),
      });
    },
    onSettled: () => {
      setMutating(false);
      setClickCount(0);
    },
  });

  const submitRate = useCallback(async () => {
    if (!isSessionActive()) {
      setClickCount(0);
      return;
    }
    if (!canVote) {
      setToast({
        message: getVoteStateError(locale, voteState),
        type: "warning",
      });
      return;
    }
    if (!rate || mutating) return;
    setMutating(true);
    // On the 6529 Network each vote carries its own signature.
    const { success } = chainWriters ? { success: true } : await requestAuth();
    if (!success || !isSessionActive()) {
      setMutating(false);
      setClickCount(0);
      return;
    }

    const previousRate = drop.context_profile_context?.rating ?? 0;
    const rateIncrement = rate * clickCount;
    const calculatedNewRate = previousRate + rateIncrement;
    const newRate = drop.wave.forbid_negative_votes
      ? Math.max(0, calculatedNewRate)
      : calculatedNewRate;

    if (newRate === previousRate) {
      setMutating(false);
      setClickCount(0);
      return;
    }

    if (!chainWriters && applyOptimisticDropUpdate && drop.wave.id) {
      const previousHasRating = previousRate !== 0;
      const newHasRating = newRate !== 0;
      const ratersCountDelta = Number(newHasRating) - Number(previousHasRating);
      const ratingDelta = newRate - previousRate;

      optimisticRollbackRef.current?.();
      const handle = applyOptimisticDropUpdate({
        waveId: drop.wave.id,
        dropId: drop.id,
        update: (draft) => {
          if (draft.type !== DropSize.FULL) {
            return draft;
          }
          const baseContext: ApiDropContextProfileContext =
            draft.context_profile_context ??
              drop.context_profile_context ?? {
                rating: 0,
                min_rating: 0,
                max_rating: 0,
                reaction: null,
                boosted: false,
                bookmarked: false,
                curatable: false,
                curated: false,
              };

          draft.context_profile_context = {
            ...baseContext,
            rating: newRate,
          };

          const currentRating =
            typeof draft.rating === "number" ? draft.rating : 0;
          draft.rating = currentRating + ratingDelta;

          if (typeof draft.realtime_rating === "number") {
            draft.realtime_rating = draft.realtime_rating + ratingDelta;
          }

          const currentRaters =
            typeof draft.raters_count === "number" ? draft.raters_count : 0;
          draft.raters_count = Math.max(0, currentRaters + ratersCountDelta);

          return draft;
        },
      });

      optimisticRollbackRef.current = handle?.rollback ?? null;
    }

    try {
      await rateChangeMutation.mutateAsync({
        rate: newRate,
        category: DEFAULT_DROP_RATE_CATEGORY,
      });
    } catch {
      // The mutation handles refusals and wallet cancellations in onError.
    }
  }, [
    canVote,
    isSessionActive,
    rate,
    mutating,
    requestAuth,
    drop,
    clickCount,
    rateChangeMutation,
    voteState,
    locale,
    setToast,
    applyOptimisticDropUpdate,
    chainWriters,
  ]);

  useEffect(() => {
    if (clickCount > 0 && !mutating) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = setTimeout(() => {
        submitRate();
      }, DEBOUNCE_DELAY);
    }
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [clickCount, mutating, submitRate]);

  const onRateSubmit = () => {
    setClickCount((prevCount) => prevCount + 1);
  };

  if (!hasProfileSession) return null;

  return (
    <div className="tw-relative">
      <DropListItemRateGiveClap
        rate={rate}
        onSubmit={onRateSubmit}
        voteState={voteState}
        canVote={canVote && !savingChainVote}
        isMobile={isMobile}
      />
      {chainWriters && (
        <output
          aria-atomic="true"
          className={
            savingChainVote
              ? "tw-pointer-events-none tw-absolute tw-inset-0 tw-z-20 tw-flex tw-items-center tw-justify-center tw-rounded-full tw-bg-iron-900"
              : "tw-sr-only"
          }
        >
          {savingChainVote && (
            <>
              <span
                aria-hidden="true"
                className="tw-size-4 tw-rounded-full tw-border-2 tw-border-solid tw-border-iron-500 tw-border-t-primary-400 motion-safe:tw-animate-spin"
              />
              <span className="tw-sr-only">{t(locale, "common.saving")}</span>
            </>
          )}
        </output>
      )}
    </div>
  );
}
