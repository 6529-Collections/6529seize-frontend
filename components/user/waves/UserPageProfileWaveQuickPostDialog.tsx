"use client";

import { useAuth } from "@/components/auth/Auth";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { useLayoutViewportLock } from "@/components/brain/my-stream/layout/LayoutContext";
import {
  QueryKey,
  ReactQueryWrapperContext,
} from "@/components/react-query-wrapper/ReactQueryWrapper";
import { DropMode } from "@/components/waves/dropComposer.types";
import { WaveDropCreate } from "@/components/waves/leaderboard/create/WaveDropCreate";
import Button from "@/components/utils/button/Button";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import { addDropToCuration } from "@/hooks/drops/useDropCurationMembershipMutation";
import { COMMUNITY_CURATIONS_DROPS_QUERY_KEY } from "@/hooks/useCommunityCurationsDrops";
import { useWave } from "@/hooks/useWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { t } from "@/i18n/messages";
import { getStructuredApiErrorBody } from "@/services/api/common-api";
import {
  fetchDropByIdBatched,
  isDropFromCurrentBlockVersion,
} from "@/services/api/drop-api";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useContext, useEffect, useRef, useState } from "react";

type SavedPostSource = "created" | "receipt";

export default function UserPageProfileWaveQuickPostDialog({
  wave,
  curation,
  isOpen,
  onClose,
}: {
  readonly wave: ApiWave;
  readonly curation: ApiWaveCuration;
  readonly isOpen: boolean;
  readonly onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const locale = useBrowserLocale();
  const { isCapacitor, isIos } = useCapacitor();
  const isMobileViewport = useIsMobileLayoutViewport();
  const isMobile = isCapacitor || isMobileViewport;
  const followsIosKeyboard = isCapacitor && isIos;
  useLayoutViewportLock(isOpen && followsIosKeyboard);
  const { connectedProfile, setToast } = useAuth();
  const { invalidateDrops } = useContext(ReactQueryWrapperContext);
  const { isCurationWave } = useWave(wave);
  const authorId = connectedProfile?.id;
  const unresolved = useRef(new Map<string, SavedPostSource>());
  const needsSource = useRef(false);
  const retrying = useRef(false);
  const awaitingQueueSuccess = useRef(false);
  const active = useRef(isOpen);
  const composerFocusRef = useRef<HTMLElement | null>(null);
  const handleComposerRoot = useCallback((root: HTMLElement | null) => {
    composerFocusRef.current = root;
  }, []);
  const successfulCurationAddsRef = useRef(0);
  const [canRetry, setCanRetry] = useState(false);
  const [showSourceHint, setShowSourceHint] = useState(false);
  const [isRetryingAdd, setIsRetryingAdd] = useState(false);

  useEffect(() => {
    active.current = isOpen;
    return () => {
      active.current = false;
    };
  }, [isOpen]);

  const handleMissingReadback = useCallback(() => {
    if (!active.current) return;
    needsSource.current = true;
    setShowSourceHint(true);
  }, []);

  const refreshDropCaches = useCallback(() => {
    invalidateDrops();
    void queryClient
      .invalidateQueries({
        queryKey: [QueryKey.DROPS],
      })
      .catch(() => undefined);
    void queryClient
      .invalidateQueries({
        queryKey: [QueryKey.DROPS_LEADERBOARD],
      })
      .catch(() => undefined);
    void queryClient
      .invalidateQueries({
        queryKey: [COMMUNITY_CURATIONS_DROPS_QUERY_KEY],
      })
      .catch(() => undefined);
  }, [invalidateDrops, queryClient]);

  const addSavedPost = useCallback(
    async (dropId: string, source: SavedPostSource) => {
      if (source === "receipt") {
        const post = await fetchDropByIdBatched(dropId);
        if (
          !authorId ||
          post.id !== dropId ||
          post.wave?.id !== wave.id ||
          post.author?.id !== authorId ||
          !isDropFromCurrentBlockVersion(post)
        ) {
          throw new Error("Cannot verify saved post");
        }
      }
      if (!active.current) throw new Error("Curation dialog closed");
      await addDropToCuration({
        dropId,
        body: { curation_id: curation.id },
      });
    },
    [authorId, curation.id, wave.id]
  );

  const finishPost = useCallback(
    async (dropId: string, source: SavedPostSource) => {
      if (!active.current) return;
      try {
        await addSavedPost(dropId, source);
        successfulCurationAddsRef.current += 1;
      } catch {
        if (!active.current) return;
        if (unresolved.current.size === 0) {
          setToast({
            type: "error",
            message: t(locale, "profileCuration.quickPost.failedAdd"),
          });
        }
        unresolved.current.set(dropId, source);
        setCanRetry(true);
      }
    },
    [addSavedPost, locale, setToast]
  );

  const handleServerDropCreated = useCallback(
    async (drop: ApiDrop) => {
      if (!drop?.id) {
        handleMissingReadback();
        return;
      }
      await finishPost(drop.id, "created");
    },
    [finishPost, handleMissingReadback]
  );

  const handleSavedReceipt = useCallback(
    async (error: unknown) => {
      const receipt = getStructuredApiErrorBody(error);
      const id = receipt?.["drop_id"];
      // Only the API can identify a committed post. Never use a client ID.
      if (
        !authorId ||
        receipt?.["wave_id"] !== wave.id ||
        typeof id !== "string" ||
        !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
      ) {
        handleMissingReadback();
        return;
      }
      await finishPost(id, "receipt");
    },
    [authorId, finishPost, handleMissingReadback, wave.id]
  );

  const handleQueuedPost = useCallback(() => {
    awaitingQueueSuccess.current = true;
  }, []);

  const handleAllDropsAdded = useCallback(() => {
    awaitingQueueSuccess.current = false;
    const added = successfulCurationAddsRef.current;
    successfulCurationAddsRef.current = 0;
    if (added > 0) refreshDropCaches();
    if (
      !active.current ||
      added === 0 ||
      needsSource.current ||
      unresolved.current.size > 0
    ) {
      return;
    }
    setToast({
      type: "success",
      message: t(locale, "profileCuration.quickPost.added"),
    });
    onClose();
  }, [locale, onClose, refreshDropCaches, setToast]);

  const handleExitFixedDropMode = useCallback(() => undefined, []);

  const retryAddToCuration = useCallback(async () => {
    if (!unresolved.current.size || retrying.current) return;

    retrying.current = true;
    setIsRetryingAdd(true);
    let added = false;
    try {
      for (const [dropId, source] of Array.from(unresolved.current)) {
        if (!active.current) return;
        try {
          await addSavedPost(dropId, source);
          unresolved.current.delete(dropId);
          added = true;
        } catch {
          // Keep this exact post for another attempt and continue the batch.
        }
      }
      if (!active.current) return;
      if (unresolved.current.size) {
        setToast({
          type: "error",
          message: t(locale, "profileCuration.quickPost.retryError"),
        });
        return;
      }
      setCanRetry(false);
      // A retry must not close the composer over another send or a failed batch.
      if (needsSource.current || awaitingQueueSuccess.current) return;
      setToast({
        type: "success",
        message: t(locale, "profileCuration.quickPost.retrySuccess"),
      });
      onClose();
    } finally {
      if (added) refreshDropCaches();
      retrying.current = false;
      if (active.current) setIsRetryingAdd(false);
    }
  }, [addSavedPost, locale, onClose, refreshDropCaches, setToast]);

  return (
    <MobileWrapperDialog
      title={
        isMobile
          ? t(locale, "profileCuration.quickPost.title")
          : `Add post to ${curation.name}`
      }
      subtitle={
        isMobile
          ? t(locale, "profileCuration.quickPost.subtitle", {
              curationName: curation.name,
            })
          : undefined
      }
      titleClassName={
        isMobile
          ? "tw-text-lg tw-font-semibold tw-text-iron-50"
          : "!tw-text-lg tw-font-semibold !tw-text-iron-100 md:!tw-text-xl"
      }
      isOpen={isOpen}
      onClose={onClose}
      noPadding
      tabletModal={true}
      tall={true}
      maxWidthClass="md:tw-max-w-2xl"
      headerClassName={
        isMobile
          ? "tw-mb-0 first:tw-pt-4 md:tw-pt-4"
          : "tw-mb-0 tw-border-b tw-border-solid tw-border-x-0 tw-border-t-0 tw-border-white/[0.06] tw-py-4"
      }
      focusTitleOnOpen={false}
      initialFocusRef={isMobile ? composerFocusRef : undefined}
      keyboardTransitionEasing={
        followsIosKeyboard
          ? "var(--native-keyboard-layout-transition-easing, ease-out)"
          : undefined
      }
    >
      <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">
        <div
          className={
            isMobile
              ? "tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-px-4 tw-pb-4 tw-pt-4"
              : "tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-px-4 tw-py-5 sm:tw-px-6"
          }
        >
          <WaveDropCreate
            autoFocus={isMobile}
            onAutoFocusRoot={isMobile ? handleComposerRoot : undefined}
            wave={wave}
            onCancel={onClose}
            onDropAddedToQueue={handleQueuedPost}
            onSuccess={handleAllDropsAdded}
            onSavedDropWithoutReadback={handleSavedReceipt}
            onServerDropCreated={handleServerDropCreated}
            onExitFixedDropMode={handleExitFixedDropMode}
            title={t(locale, "profileCuration.quickPost.title")}
            isModalContent={true}
            identityPickerPlacement="inline"
            forceStandardDropComposer={isCurationWave}
            fixedDropMode={DropMode.CHAT}
          />
          {showSourceHint && (
            <p
              role="alert"
              className="tw-mb-0 tw-mt-4 tw-text-md tw-font-normal tw-leading-6 tw-text-amber-100"
            >
              {t(locale, "profileCuration.quickPost.savedWithoutId")}
            </p>
          )}
          {canRetry && (
            <div
              role="alert"
              className="tw-mt-4 tw-flex tw-flex-col tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/25 tw-bg-amber-400/10 tw-p-4 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between"
            >
              <p className="tw-mb-0 tw-text-md tw-font-normal tw-leading-6 tw-text-amber-100">
                {t(locale, "profileCuration.quickPost.partialInline")}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={isRetryingAdd}
                onClick={() => void retryAddToCuration()}
                className="tw-flex-shrink-0"
              >
                {t(locale, "profileCuration.quickPost.retry")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </MobileWrapperDialog>
  );
}
