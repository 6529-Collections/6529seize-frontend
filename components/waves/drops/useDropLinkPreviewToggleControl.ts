"use client";

import "@/i18n/namespaces/controls-feedback";
import "@/i18n/namespaces/wave-drop-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getBrowserLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { useAuth } from "@/components/auth/Auth";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import type { LinkPreviewToggleControl } from "@/components/waves/LinkPreviewContext";
import { useMyStreamActionsOptional } from "@/contexts/wave/MyStreamContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiToggleHideLinkPreviewRequest } from "@/generated/models/ApiToggleHideLinkPreviewRequest";
import { DropSize } from "@/helpers/waves/drop.helpers";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { commonApiPost } from "@/services/api/common-api";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const URL_REGEX =
  /https?:\/\/(www\.)?[-a-z0-9@:%._+~#=]{1,256}\.[a-z0-9]{1,6}\b([-a-z0-9@:%_+.~#?&=/]*)/i;
const pendingPreviewToggleDropIds = new Set<string>();

function dropHasLinks(parts: ApiDrop["parts"] | undefined): boolean {
  const safeParts = Array.isArray(parts) ? parts : [];

  for (const dropPart of safeParts) {
    if (dropPart.content && URL_REGEX.test(dropPart.content)) {
      return true;
    }
  }

  return false;
}

export function useDropLinkPreviewToggleControl(
  drop?: ApiDrop
): LinkPreviewToggleControl | undefined {
  const locale = useBrowserLocale();
  const auth = useAuth();
  const { connectedProfile, setToast } = auth;
  const hasProfileSession = canReplyFromSession(auth);
  const myStream = useMyStreamActionsOptional();
  const applyOptimisticDropUpdate = myStream?.applyOptimisticDropUpdate;
  const [isLoading, setIsLoading] = useState(false);
  const mountedRef = useRef(true);
  const ownedPendingDropIdRef = useRef<string | null>(null);
  const dropId = drop?.id;
  const dropWaveId = drop?.wave?.id;
  const dropAuthorHandle = drop?.author?.handle;
  const previewsHidden = drop?.hide_link_preview ?? false;
  const isTemporaryDrop = dropId?.startsWith("temp-") ?? false;
  const isAuthor =
    hasProfileSession && connectedProfile?.handle === dropAuthorHandle;
  const hasLinks = useMemo(() => dropHasLinks(drop?.parts), [drop?.parts]);
  // An entry's link previews move with the entry: in a wave that moves,
  // 6529.io takes no change to them from the freeze.
  const wavesWritesPaused = useWavesWritesPaused();
  const isEntry =
    drop?.drop_type !== undefined && drop.drop_type !== ApiDropType.Chat;
  const canToggle = Boolean(
    hasProfileSession &&
    isAuthor &&
    dropId &&
    dropWaveId &&
    !isTemporaryDrop &&
    !(wavesWritesPaused && isEntry)
  );
  const toggleRuntimeRef = useRef({
    dropId,
    dropWaveId,
    canToggle,
    previewsHidden,
    applyOptimisticDropUpdate,
    setToast,
  });

  useEffect(() => {
    toggleRuntimeRef.current = {
      dropId,
      dropWaveId,
      canToggle,
      previewsHidden,
      applyOptimisticDropUpdate,
      setToast,
    };
  }, [
    dropId,
    dropWaveId,
    canToggle,
    previewsHidden,
    applyOptimisticDropUpdate,
    setToast,
  ]);

  useEffect(
    () => () => {
      mountedRef.current = false;
      const ownedPendingDropId = ownedPendingDropIdRef.current;
      if (ownedPendingDropId) {
        pendingPreviewToggleDropIds.delete(ownedPendingDropId);
        ownedPendingDropIdRef.current = null;
      }
    },
    []
  );

  const handleToggleLinkPreviews = useCallback(async (nextHidden?: boolean) => {
    const {
      dropId: currentDropId,
      dropWaveId: currentDropWaveId,
      canToggle: currentCanToggle,
      previewsHidden: currentPreviewsHidden,
      applyOptimisticDropUpdate: currentApplyOptimisticDropUpdate,
      setToast: currentSetToast,
    } = toggleRuntimeRef.current;

    if (
      !currentDropId ||
      !currentDropWaveId ||
      !currentCanToggle ||
      pendingPreviewToggleDropIds.has(currentDropId)
    ) {
      return;
    }

    const desiredHidden = nextHidden ?? !currentPreviewsHidden;
    if (desiredHidden === currentPreviewsHidden) {
      return;
    }

    pendingPreviewToggleDropIds.add(currentDropId);
    ownedPendingDropIdRef.current = currentDropId;
    setIsLoading(true);

    const rollbackHandle = currentApplyOptimisticDropUpdate?.({
      waveId: currentDropWaveId,
      dropId: currentDropId,
      update: (draft) => {
        if (draft.type !== DropSize.FULL) {
          return draft;
        }

        draft.hide_link_preview = desiredHidden;
        return draft;
      },
    });

    try {
      const updatedDrop = await commonApiPost<
        ApiToggleHideLinkPreviewRequest,
        ApiDrop
      >({
        endpoint: `drops/${currentDropId}/toggle-hide-link-preview`,
        body: { hide_link_preview: desiredHidden },
      });
      currentApplyOptimisticDropUpdate?.({
        waveId: currentDropWaveId,
        dropId: currentDropId,
        update: (draft) => {
          if (draft.type !== DropSize.FULL) {
            return draft;
          }

          draft.hide_link_preview = updatedDrop.hide_link_preview;
          return draft;
        },
      });
    } catch (error) {
      rollbackHandle?.rollback();
      currentSetToast({
        message:
          typeof error === "string"
            ? error
            : t(getBrowserLocale(), "controlsFeedback.wave.link"),
        type: "error",
      });
    } finally {
      pendingPreviewToggleDropIds.delete(currentDropId);
      if (ownedPendingDropIdRef.current === currentDropId) {
        ownedPendingDropIdRef.current = null;
      }
      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  return useMemo(() => {
    if (!isAuthor || !hasLinks || !dropId) {
      return undefined;
    }

    return {
      canToggle,
      isHidden: previewsHidden,
      isLoading,
      label: t(
        locale,
        previewsHidden
          ? "waves.dropControls.dropActions.showLinkPreviews"
          : "waves.dropControls.dropActions.hideLinkPreviews"
      ),
      onToggle: handleToggleLinkPreviews,
    };
  }, [
    isAuthor,
    hasLinks,
    dropId,
    canToggle,
    previewsHidden,
    isLoading,
    locale,
    handleToggleLinkPreviews,
  ]);
}
