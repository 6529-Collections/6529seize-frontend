"use client";

import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { getStructuredApiErrorCode } from "@/services/api/common-api";
import { postDropUpdate } from "@/services/api/signed-drop-writes";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/moderation-checks";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import type { ApiUpdateDropRequest } from "@/generated/models/ApiUpdateDropRequest";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useContext } from "react";
import { useAuth } from "@/components/auth/Auth";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import { ProcessIncomingDropType } from "@/contexts/wave/hooks/useWaveRealtimeUpdater";
import { getDropCurationsQueryKey } from "./useDropCurations";

interface DropUpdateMutationParams {
  dropId: string;
  request: ApiUpdateDropRequest;
  currentDrop: ApiDrop;
  readonly onSaved?: () => void;
}

export const useDropUpdateMutation = (rowDropId: string) => {
  const locale = useBrowserLocale();
  const { setToast } = useAuth();
  const { invalidateDrops } = useContext(ReactQueryWrapperContext);
  const myStreamContext = useMyStreamActions();
  const queryClient = useQueryClient();

  // The row can be virtualized away and remounted during an outstanding save.
  const mutationKey = ["update-drop", rowDropId];
  const isSaving = useIsMutating({ mutationKey }) > 0;
  const mutation = useMutation({
    mutationKey,
    mutationFn: async ({
      dropId,
      request,
      currentDrop,
    }: DropUpdateMutationParams) =>
      await postDropUpdate({ dropId, waveId: currentDrop.wave.id }, request, {
        errorMode: "structured",
      }),
    onSuccess: (updatedDrop, { dropId, onSaved }) => {
      // Unlike per-call callbacks this runs even after a virtualized row unmounts.
      onSaved?.();
      setToast({
        title: t(locale, "waves.dropControls.dropActions.updated"),
        type: "success",
      });

      // Update the drop in wave messages store using existing processIncomingDrop
      if (myStreamContext?.processIncomingDrop) {
        void myStreamContext.processIncomingDrop(
          updatedDrop,
          ProcessIncomingDropType.DROP_INSERT // This will merge/update the drop
        );
      }

      // Invalidate drops queries to ensure fresh data
      invalidateDrops();
      // An edit removes the drop from its curations (backend #2314); the
      // curation menus must not keep showing it as included.
      void queryClient.invalidateQueries({
        queryKey: getDropCurationsQueryKey(dropId),
      });
    },
    onError: (error) => {
      if (getStructuredApiErrorCode(error) === "MODERATION_PERMIT_CONSUMED") {
        setToast({
          message: t(locale, "contentModeration.approvalConsumed"),
          type: "error",
        });
        return;
      }
      console.error("Failed to update drop:", error);

      // Check if it's a time limit error
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (errorMessage.includes("can't be edited after")) {
        setToast({
          message: t(locale, "waveDropControls.update.expired"),
          type: "error",
        });
      } else {
        setToast({
          message: t(locale, "waveDropControls.update.failed"),
          type: "error",
        });
      }
    },
  });
  return { ...mutation, isSaving };
};
