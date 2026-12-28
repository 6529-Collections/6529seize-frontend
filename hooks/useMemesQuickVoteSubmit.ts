"use client";

import type { DropRateChangeRequest } from "@/entities/IDrop";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import {
  addRecentQuickVoteAmount,
  getQuickVoteAbsoluteRemainingPower,
  getQuickVoteRatingRange,
  normalizeQuickVoteAmount,
} from "@/hooks/memesQuickVote.helpers";
import { commonApiPost } from "@/services/api/common-api";
import { useMutation } from "@tanstack/react-query";
import { useChainWavesWriters } from "@/components/chain-waves/useChainWavesWriters";
import { useWavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import { waveMoveSignal } from "@/lib/waves-move/scope";
import { withViewerVote } from "@/lib/chain-waves/optimistic";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { chainWriteFailure } from "@/components/chain-waves/chainWavesErrorMessage";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/quick-vote";
import "@/i18n/namespaces/wave-drop-controls";
import type { UseMutationResult } from "@tanstack/react-query";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TypeOptions } from "react-toastify";

const DEFAULT_DROP_RATE_CATEGORY = "Rep";

type SetToast = (options: {
  readonly message?: string | ReactNode;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly type: TypeOptions;
}) => void;

type PersistNumberArray = (updater: (current: number[]) => number[]) => void;

type ChainVote = NonNullable<ReturnType<typeof useChainWavesWriters>>["vote"];

/**
 * Whether a drop's wave takes its votes on the 6529 Network, read as a
 * WavesMoveScope around the drop would: the wave's own word, else the scope
 * around, and a wave that doesn't say outside any wave stays on 6529.io.
 */
const dropWaveMoves = (
  drop: ExtendedDrop,
  around: ReturnType<typeof useWavesMoveScope>
): boolean => waveMoveSignal(drop.wave) ?? around === "moves";

type QueuedRating = {
  readonly amount: number;
  readonly currentRating: number;
  readonly drop: ExtendedDrop;
  readonly remainingPower: number;
  readonly type: "skip" | "vote";
};

type UseMemesQuickVoteSubmitOptions = {
  readonly requestAuth: () => Promise<{ success: boolean }>;
  readonly setToast: SetToast;
  readonly setAndPersistRecentAmounts: PersistNumberArray;
  readonly onRatingFailure: (
    drop: ExtendedDrop,
    amount: number,
    type: QueuedRating["type"],
    message: string
  ) => void;
  readonly onRatingQueued: (
    drop: ExtendedDrop,
    amount: number,
    type: QueuedRating["type"]
  ) => void;
  /** `sentToChain`: the vote went to the 6529 Network, not 6529.io. */
  readonly onRatingSuccess: (
    drop: ExtendedDrop,
    amount: number,
    nextRemainingPower: number,
    type: QueuedRating["type"],
    sentToChain: boolean
  ) => void;
};

type UseMemesQuickVoteSubmitResult = {
  readonly isVoting: boolean;
  readonly pendingDropIds: readonly string[];
  readonly submitSkip: (drop: ExtendedDrop) => Promise<boolean>;
  readonly submitVote: (
    drop: ExtendedDrop,
    amount: number | string
  ) => Promise<boolean>;
};

type RefValue<T> = {
  current: T;
};

const getQueuedRatingAppliedAmount = ({
  nextRating,
  queuedRating,
}: {
  readonly nextRating: number | undefined;
  readonly queuedRating: QueuedRating;
}): number => {
  if (queuedRating.type === "skip") {
    return 0;
  }

  if (typeof nextRating === "number") {
    return Math.abs(nextRating - queuedRating.currentRating);
  }

  return Math.abs(queuedRating.amount);
};

/**
 * The toast for a quick vote that didn't go in. A vote the 6529 Network
 * refused shows its reason under a title, so 6529.io's wording for its own
 * connection errors never replaces it; a wallet with no identity gets the
 * link to the identity page when that page takes changes.
 */
const getQueuedRatingFailureToast = (
  locale: MessageLocale,
  error: unknown,
  message: string
): Parameters<SetToast>[0] => {
  const chainReason =
    chainIdentityPointer(locale, error) ??
    chainWriteFailure(locale, error, "");
  return chainReason === ""
    ? { message, type: "error" }
    : {
        type: "error",
        title: t(locale, "waves.dropControls.dropVoting.submitFailed"),
        description: chainReason,
      };
};

const getQueuedRatingErrorMessage = ({
  error,
  locale,
  type,
}: {
  readonly error: unknown;
  readonly locale: MessageLocale;
  readonly type: QueuedRating["type"];
}): string => {
  // The 6529 Network's reason in plain words, for a quick vote sent there.
  const chainReason = chainWriteFailure(locale, error, "");
  if (chainReason !== "") {
    return chainReason;
  }
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  return type === "skip"
    ? t(locale, "memes.quickVote.skipFailed")
    : t(locale, "memes.quickVote.voteFailed");
};

type RatingMutationInput = {
  readonly amount: number;
  readonly drop: ExtendedDrop;
  /** The 6529 Network's writer for this drop's vote; null for 6529.io. */
  readonly chainVote: ChainVote | null;
};

const flushMemesQuickVoteRatings = async ({
  chainVoteFor,
  isRuntimeActive,
  isFlushingRef,
  locale,
  onRatingFailure,
  onRatingSuccess,
  queuedDropIdsRef,
  ratingMutation,
  ratingQueueRef,
  requestAuth,
  setPendingDropIds,
  setPendingRatingCount,
  setToast,
}: {
  readonly chainVoteFor: (drop: ExtendedDrop) => ChainVote | null;
  readonly isRuntimeActive: () => boolean;
  readonly isFlushingRef: RefValue<boolean>;
  readonly locale: MessageLocale;
  readonly onRatingFailure: UseMemesQuickVoteSubmitOptions["onRatingFailure"];
  readonly onRatingSuccess: UseMemesQuickVoteSubmitOptions["onRatingSuccess"];
  readonly queuedDropIdsRef: RefValue<Set<string>>;
  readonly ratingMutation: UseMutationResult<
    ApiDrop,
    Error,
    RatingMutationInput
  >;
  readonly ratingQueueRef: RefValue<QueuedRating[]>;
  readonly requestAuth: UseMemesQuickVoteSubmitOptions["requestAuth"];
  readonly setPendingDropIds: Dispatch<SetStateAction<string[]>>;
  readonly setPendingRatingCount: Dispatch<SetStateAction<number>>;
  readonly setToast: SetToast;
}) => {
  if (isFlushingRef.current) {
    return;
  }

  isFlushingRef.current = true;

  try {
    while (isRuntimeActive() && ratingQueueRef.current.length > 0) {
      const queuedRating = ratingQueueRef.current[0];

      if (!queuedRating) {
        break;
      }

      try {
        // Decided once per vote, so its sign-in, its request and the
        // refresh after it agree on where it goes.
        const chainVote = chainVoteFor(queuedRating.drop);
        // On the 6529 Network each vote carries its own signature.
        const { success } = await (chainVote
          ? Promise.resolve({ success: true })
          : requestAuth());
        // The runtime is remounted when the voting identity changes. Never send
        // a queued rating using the next identity's authentication.
        if (!isRuntimeActive()) return;

        if (!success) {
          throw new Error(t(locale, "memes.quickVote.sessionFailed"));
        }

        const response = await ratingMutation.mutateAsync({
          amount: queuedRating.amount,
          drop: queuedRating.drop,
          chainVote,
        });
        // An already-sent vote must still reconcile its original profile cache,
        // even if that runtime has since unmounted. Callbacks belong to it.
        const appliedAmount = getQueuedRatingAppliedAmount({
          nextRating: response.context_profile_context?.rating,
          queuedRating,
        });
        const nextRemainingPower = Math.max(
          0,
          queuedRating.remainingPower - appliedAmount
        );

        onRatingSuccess(
          queuedRating.drop,
          queuedRating.amount,
          nextRemainingPower,
          queuedRating.type,
          chainVote !== null
        );
      } catch (error) {
        // Cancelled at the wallet prompt: nothing was sent, and that is not
        // an error to show.
        const declined = isUserRejectedSigningError(error);
        const message = declined
          ? t(locale, "memes.quickVote.nothingSent")
          : getQueuedRatingErrorMessage({
              error,
              locale,
              type: queuedRating.type,
            });
        if (isRuntimeActive() && !declined) {
          setToast(getQueuedRatingFailureToast(locale, error, message));
        }
        onRatingFailure(
          queuedRating.drop,
          queuedRating.amount,
          queuedRating.type,
          message
        );
      } finally {
        ratingQueueRef.current.shift();
        queuedDropIdsRef.current.delete(queuedRating.drop.id);
        setPendingDropIds((current) =>
          current.filter((dropId) => dropId !== queuedRating.drop.id)
        );
        setPendingRatingCount(ratingQueueRef.current.length);
      }
    }
  } finally {
    isFlushingRef.current = false;
  }
};

const queueMemesQuickVoteRating = ({
  amount,
  drop,
  flushQueuedRatings,
  onRatingQueued,
  queuedDropIdsRef,
  ratingQueueRef,
  setAndPersistRecentAmounts,
  setPendingDropIds,
  setPendingRatingCount,
  type,
}: {
  readonly amount: number;
  readonly drop: ExtendedDrop;
  readonly flushQueuedRatings: () => void;
  readonly onRatingQueued: UseMemesQuickVoteSubmitOptions["onRatingQueued"];
  readonly queuedDropIdsRef: RefValue<Set<string>>;
  readonly ratingQueueRef: RefValue<QueuedRating[]>;
  readonly setAndPersistRecentAmounts: PersistNumberArray;
  readonly setPendingDropIds: Dispatch<SetStateAction<string[]>>;
  readonly setPendingRatingCount: Dispatch<SetStateAction<number>>;
  readonly type: QueuedRating["type"];
}): boolean => {
  if (queuedDropIdsRef.current.has(drop.id)) {
    return false;
  }

  ratingQueueRef.current.push({
    amount,
    currentRating: drop.context_profile_context?.rating ?? 0,
    drop,
    remainingPower: getQuickVoteAbsoluteRemainingPower(
      getQuickVoteRatingRange(drop)
    ),
    type,
  });
  queuedDropIdsRef.current.add(drop.id);
  setPendingDropIds((current) =>
    current.includes(drop.id) ? current : [...current, drop.id]
  );
  setPendingRatingCount(ratingQueueRef.current.length);

  onRatingQueued(drop, amount, type);

  if (type === "vote") {
    setAndPersistRecentAmounts((current) =>
      addRecentQuickVoteAmount(current, amount)
    );
  }

  flushQueuedRatings();

  return true;
};

export const useMemesQuickVoteSubmit = ({
  requestAuth,
  setToast,
  setAndPersistRecentAmounts,
  onRatingFailure,
  onRatingQueued,
  onRatingSuccess,
}: UseMemesQuickVoteSubmitOptions): UseMemesQuickVoteSubmitResult => {
  const locale = useBrowserLocale();
  const isMountedRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  const ratingQueueRef = useRef<QueuedRating[]>([]);
  const queuedDropIdsRef = useRef<Set<string>>(new Set());
  const isFlushingRef = useRef(false);
  const [pendingDropIds, setPendingDropIds] = useState<string[]>([]);
  const [pendingRatingCount, setPendingRatingCount] = useState(0);

  // Quick vote opens outside any wave, and its queue can hold drops of more
  // than one wave: each vote follows its own drop's wave, so a wave that
  // stays on 6529.io keeps taking its votes there after the switch-on.
  const around = useWavesMoveScope();
  const chainWriters = useChainWavesWriters();
  const chainVoteFor = useCallback(
    (drop: ExtendedDrop): ChainVote | null =>
      chainWriters && dropWaveMoves(drop, around) ? chainWriters.vote : null,
    [around, chainWriters]
  );

  const ratingMutation = useMutation({
    mutationFn: async ({
      drop,
      amount,
      chainVote,
    }: RatingMutationInput): Promise<ApiDrop> => {
      if (chainVote) {
        await chainVote({ dropId: drop.id, amount });
        return withViewerVote(drop, amount);
      }
      return commonApiPost<DropRateChangeRequest, ApiDrop>({
        endpoint: `drops/${drop.id}/ratings`,
        body: {
          rating: amount,
          category: DEFAULT_DROP_RATE_CATEGORY,
        },
      });
    },
  });

  const flushQueuedRatings = useCallback(() => {
    void flushMemesQuickVoteRatings({
      chainVoteFor,
      isRuntimeActive: () => isMountedRef.current,
      isFlushingRef,
      locale,
      onRatingFailure,
      onRatingSuccess,
      queuedDropIdsRef,
      ratingMutation,
      ratingQueueRef,
      requestAuth,
      setPendingDropIds,
      setPendingRatingCount,
      setToast,
    });
  }, [
    chainVoteFor,
    isFlushingRef,
    locale,
    onRatingFailure,
    onRatingSuccess,
    queuedDropIdsRef,
    ratingMutation,
    ratingQueueRef,
    requestAuth,
    setPendingDropIds,
    setPendingRatingCount,
    setToast,
  ]);

  const queueRating = useCallback(
    ({
      amount,
      drop,
      type,
    }: {
      readonly amount: number;
      readonly drop: ExtendedDrop;
      readonly type: QueuedRating["type"];
    }): boolean => {
      return queueMemesQuickVoteRating({
        amount,
        drop,
        flushQueuedRatings,
        onRatingQueued,
        queuedDropIdsRef,
        ratingQueueRef,
        setAndPersistRecentAmounts,
        setPendingDropIds,
        setPendingRatingCount,
        type,
      });
    },
    [flushQueuedRatings, onRatingQueued, setAndPersistRecentAmounts]
  );

  const submitVote = useCallback(
    (drop: ExtendedDrop, amount: number | string) => {
      const normalizedAmount = normalizeQuickVoteAmount(
        amount,
        getQuickVoteRatingRange(drop)
      );

      if (normalizedAmount === null) {
        return Promise.resolve(false);
      }

      return Promise.resolve(
        queueRating({
          amount: normalizedAmount,
          drop,
          type: "vote",
        })
      );
    },
    [queueRating]
  );

  const submitSkip = useCallback(
    (drop: ExtendedDrop) =>
      Promise.resolve(
        queueRating({
          amount: 0,
          drop,
          type: "skip",
        })
      ),
    [queueRating]
  );

  return {
    isVoting: pendingRatingCount > 0 || ratingMutation.isPending,
    pendingDropIds,
    submitSkip,
    submitVote,
  };
};
