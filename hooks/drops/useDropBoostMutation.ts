"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import { useAuth } from "@/components/auth/Auth";
import { useMyStreamActionsOptional } from "@/contexts/wave/MyStreamContext";
import type { ApiDropContextProfileContext } from "@/generated/models/ApiDropContextProfileContext";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropSize } from "@/helpers/waves/drop.helpers";
import {
  commonApiDelete,
  commonApiPostWithoutBodyAndResponse,
} from "@/services/api/common-api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";

interface BoostMutationParams {
  readonly drop: ExtendedDrop;
  readonly action: "boost" | "unboost";
}

interface UseDropBoostMutationReturn {
  readonly boostDrop: (drop: ExtendedDrop) => void;
  readonly unboostDrop: (drop: ExtendedDrop) => void;
  readonly toggleBoost: (drop: ExtendedDrop) => void;
  readonly isPending: boolean;
}

export const useDropBoostMutation = (): UseDropBoostMutationReturn => {
  const locale = useBrowserLocale();
  const auth = useAuth();
  const { setToast, connectedProfile } = auth;
  const hasProfileSession = canReplyFromSession(auth);
  const myStreamContext = useMyStreamActionsOptional();
  const queryClient = useQueryClient();
  const rollbackRef = useRef<(() => void) | null>(null);
  const pendingDropIdRef = useRef<string | null>(null);

  const applyOptimisticBoost = useCallback(
    (drop: ExtendedDrop, action: "boost" | "unboost") => {
      if (!myStreamContext?.applyOptimisticDropUpdate) {
        return null;
      }

      const handle = myStreamContext.applyOptimisticDropUpdate({
        waveId: drop.wave.id,
        dropId: drop.id,
        update: (draft) => {
          if (draft.type !== DropSize.FULL) {
            return draft;
          }

          const isCurrentlyBoosted =
            draft.context_profile_context?.boosted ?? false;
          const currentBoosts = draft.boosts;

          if (action === "boost" && !isCurrentlyBoosted) {
            draft.boosts = currentBoosts + 1;
          } else if (action === "unboost" && isCurrentlyBoosted) {
            draft.boosts = Math.max(0, currentBoosts - 1);
          }

          const baseContext: ApiDropContextProfileContext =
            draft.context_profile_context ?? {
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
            boosted: action === "boost",
          };

          return draft;
        },
      });

      return handle?.rollback ?? null;
    },
    [myStreamContext]
  );

  const mutation = useMutation({
    mutationFn: async ({ drop, action }: BoostMutationParams) => {
      const endpoint = `drops/${drop.id}/boosts`;

      if (action === "boost") {
        await commonApiPostWithoutBodyAndResponse({ endpoint });
      } else {
        await commonApiDelete({ endpoint });
      }

      return { drop, action };
    },
    onMutate: ({ drop, action }) => {
      // Apply optimistic update
      rollbackRef.current?.();
      rollbackRef.current = applyOptimisticBoost(drop, action);
      pendingDropIdRef.current = drop.id;
    },
    onSuccess: async ({ drop }) => {
      rollbackRef.current = null;
      pendingDropIdRef.current = null;

      // Invalidate boosted drops query to refresh the data
      await queryClient.invalidateQueries({
        queryKey: [QueryKey.BOOSTED_DROPS, { waveId: drop.wave.id }],
      });
    },
    onError: (error, { action }) => {
      console.error(`Failed to ${action} drop:`, error);

      // Rollback optimistic update
      rollbackRef.current?.();
      rollbackRef.current = null;
      pendingDropIdRef.current = null;

      setToast({
        type: "error",
        title:
          action === "boost"
            ? t(locale, "waveDropControls.boost.failed")
            : t(locale, "waveDropControls.boost.removeFailed"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    },
  });

  const boostDrop = useCallback(
    (drop: ExtendedDrop) => {
      if (!connectedProfile) {
        setToast({
          message: t(locale, "waveDropControls.boost.connect"),
          type: "warning",
        });
        return;
      }

      if (!hasProfileSession) return;

      // Prevent boosting if already pending for this drop
      if (pendingDropIdRef.current === drop.id) {
        return;
      }

      // Prevent boosting temporary drops
      if (drop.id.startsWith("temp-")) {
        return;
      }

      mutation.mutate({ drop, action: "boost" });
    },
    [connectedProfile, hasProfileSession, locale, mutation, setToast]
  );

  const unboostDrop = useCallback(
    (drop: ExtendedDrop) => {
      if (!hasProfileSession) {
        return;
      }

      // Prevent unboosting if already pending for this drop
      if (pendingDropIdRef.current === drop.id) {
        return;
      }

      mutation.mutate({ drop, action: "unboost" });
    },
    [hasProfileSession, mutation]
  );

  const toggleBoost = useCallback(
    (drop: ExtendedDrop) => {
      const isBoosted = drop.context_profile_context?.boosted ?? false;

      if (isBoosted) {
        unboostDrop(drop);
      } else {
        boostDrop(drop);
      }
    },
    [boostDrop, unboostDrop]
  );

  return {
    boostDrop,
    unboostDrop,
    toggleBoost,
    isPending: mutation.isPending,
  };
};
