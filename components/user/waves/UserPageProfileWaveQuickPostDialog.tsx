"use client";

import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { getWalletAddress, getWalletRole } from "@/services/auth/auth.utils";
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
import "@/i18n/namespaces/profile-curation";
import { t } from "@/i18n/messages";
import { getStructuredApiErrorBody } from "@/services/api/common-api";
import {
  fetchDropByIdBatched,
  isDropFromCurrentBlockVersion,
} from "@/services/api/drop-api";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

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
  const { connectedProfile, activeProfileProxy, setToast } = useAuth();
  const { address } = useSeizeConnectContext();
  const { invalidateDrops } = useContext(ReactQueryWrapperContext);
  const { isCurationWave } = useWave(wave);
  const authorId = connectedProfile?.id;
  const unresolved = useRef(new Map<string, SavedPostSource>());
  const needsSource = useRef(false);
  const retrying = useRef(false);
  const awaitingQueueSuccess = useRef(false);
  const active = useRef(false);
  const closedByUser = useRef(false);
  const sessionExpired = useRef(false);
  const [owner] = useState(() => ({
    wallet: address?.toLowerCase(),
    authorId,
  }));
  const retryNotice = useRef<HTMLParagraphElement>(null);
  const [showRetryNotice, setShowRetryNotice] = useState(false);
  const composerFocusRef = useRef<HTMLElement | null>(null);
  const handleComposerRoot = useCallback((root: HTMLElement | null) => {
    composerFocusRef.current = root;
  }, []);
  const successfulCurationAddsRef = useRef(0);
  const [canRetry, setCanRetry] = useState(false);
  const [showSourceHint, setShowSourceHint] = useState(false);
  const [isRetryingAdd, setIsRetryingAdd] = useState(false);

  const manualRecovery = t(locale, "profileCuration.quickPost.savedWithoutId", {
    action: t(locale, "profileCuration.actions.manage"),
  });

  const sameSession = useCallback(
    () =>
      Boolean(owner.authorId && owner.wallet) &&
      getWalletAddress()?.toLowerCase() === owner.wallet &&
      !getWalletRole(),
    [owner]
  );

  const expireSession = useCallback(() => {
    if (sessionExpired.current) return;
    sessionExpired.current = true;
    active.current = false;
    // This notice may appear after a wallet switch. Never identify the post.
    setToast({
      type: "error",
      message: t(locale, "profileCuration.quickPost.sessionChanged"),
    });
    onClose();
  }, [locale, onClose, setToast]);

  const canAdd = useCallback(() => {
    if (!active.current || sessionExpired.current) return false;
    if (sameSession()) return true;
    expireSession();
    return false;
  }, [expireSession, sameSession]);

  const closeDialog = useCallback(() => {
    closedByUser.current = true;
    active.current = false;
    onClose();
  }, [onClose]);

  // Invalidate old callbacks before a new dialog or wallet can take over.
  useLayoutEffect(() => {
    if (
      activeProfileProxy ||
      authorId !== owner.authorId ||
      address?.toLowerCase() !== owner.wallet
    ) {
      expireSession();
      return;
    }
    active.current = isOpen && !closedByUser.current;
    return () => {
      active.current = false;
    };
  }, [activeProfileProxy, address, authorId, expireSession, isOpen, owner]);

  const handleMissingReadback = useCallback(() => {
    if (closedByUser.current && sameSession()) {
      setToast({ type: "error", message: manualRecovery });
    } else if (canAdd()) {
      needsSource.current = true;
      setShowSourceHint(true);
    }
  }, [canAdd, manualRecovery, sameSession, setToast]);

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
          post.wave.id !== wave.id ||
          post.author.id !== authorId ||
          !isDropFromCurrentBlockVersion(post)
        ) {
          throw new Error("Cannot verify saved post");
        }
      }
      if (!canAdd()) {
        throw new Error("Curation session changed");
      }
      await addDropToCuration({
        dropId,
        body: { curation_id: curation.id },
      });
    },
    [authorId, canAdd, curation.id, wave.id]
  );

  const finishPost = useCallback(
    async (dropId: string, source: SavedPostSource) => {
      if (!canAdd()) {
        handleMissingReadback();
        return;
      }
      try {
        await addSavedPost(dropId, source);
        successfulCurationAddsRef.current += 1;
      } catch {
        if (!canAdd()) {
          handleMissingReadback();
          return;
        }
        setShowRetryNotice(false);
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
    [addSavedPost, canAdd, handleMissingReadback, locale, setToast]
  );

  const handleServerDropCreated = useCallback(
    async (drop: ApiDrop | null | undefined) => {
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
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
          id
        )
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

  const finishQueue = useCallback(() => {
    awaitingQueueSuccess.current = false;
    const added = successfulCurationAddsRef.current;
    successfulCurationAddsRef.current = 0;
    if (added > 0) refreshDropCaches();
    return added > 0;
  }, [refreshDropCaches]);

  const handleAllDropsAdded = useCallback(() => {
    if (!finishQueue() || !canAdd()) return;
    if (unresolved.current.size > 0) return;
    setToast({
      type: "success",
      message: t(locale, "profileCuration.quickPost.added"),
    });
    if (!needsSource.current) closeDialog();
  }, [canAdd, closeDialog, finishQueue, locale, setToast]);

  const handleExitFixedDropMode = useCallback(() => undefined, []);

  const retryAddToCuration = useCallback(async () => {
    if (!unresolved.current.size || retrying.current || !canAdd()) return;

    retrying.current = true;
    setIsRetryingAdd(true);
    let added = false;
    try {
      for (const [dropId, source] of Array.from(unresolved.current)) {
        if (!canAdd()) return;
        try {
          await addSavedPost(dropId, source);
          unresolved.current.delete(dropId);
          added = true;
        } catch {
          // Keep this exact post for another attempt and continue the batch.
        }
      }
      if (!canAdd()) return;
      if (unresolved.current.size) {
        setToast({
          type: "error",
          message: t(locale, "profileCuration.quickPost.retryError"),
        });
        return;
      }
      setCanRetry(false);
      if (needsSource.current || awaitingQueueSuccess.current) {
        setShowRetryNotice(true);
        retryNotice.current?.focus();
        return;
      }
      setToast({
        type: "success",
        message: t(locale, "profileCuration.quickPost.added"),
      });
      closeDialog();
    } finally {
      if (added) refreshDropCaches();
      retrying.current = false;
      if (active.current) setIsRetryingAdd(false);
    }
  }, [addSavedPost, canAdd, closeDialog, locale, refreshDropCaches, setToast]);

  return (
    <MobileWrapperDialog
      title={
        isMobile
          ? t(locale, "profileCuration.quickPost.title")
          : t(locale, "profileCuration.quickPost.desktopTitle", {
              curationName: curation.name,
            })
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
      onClose={closeDialog}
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
            onCancel={closeDialog}
            onDropQueueFailed={finishQueue}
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
              {manualRecovery}
            </p>
          )}
          <p
            role="status"
            ref={retryNotice}
            tabIndex={-1}
            className="tw-mb-0 tw-text-sm tw-text-iron-100 focus:tw-outline-white"
          >
            {showRetryNotice && t(locale, "profileCuration.quickPost.added")}
          </p>
          {canRetry && (
            <div
              role="alert"
              className="tw-mt-4 tw-flex tw-flex-col tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/25 tw-bg-amber-400/10 tw-p-4 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between"
            >
              <p className="tw-mb-0 tw-text-md tw-font-normal tw-leading-6 tw-text-amber-100">
                {t(locale, "profileCuration.quickPost.partialInline", {
                  action: t(locale, "profileCuration.actions.manage"),
                })}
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
