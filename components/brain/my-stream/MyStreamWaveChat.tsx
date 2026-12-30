"use client";

import { PendingWaveChatEntries } from "@/components/chain-waves/PendingDecisionEntries";
import { Capacitor } from "@capacitor/core";
import { usePublicWaveFeedReady } from "@/components/waves/PublicWaveFeedReady";
import { ChatFileDropOverlay } from "@/components/composer/ChatFileDropOverlay";
import { useChatFileDrop } from "@/hooks/useChatFileDrop";
import { getNativeComposerStyle } from "@/components/waves/composerPresentation";

import { useAuth } from "@/components/auth/Auth";
import SpinnerLoader from "@/components/common/SpinnerLoader";
import { useNotificationsContext } from "@/components/notifications/NotificationsContext";
import { LegacyDmComposerGate } from "@/components/e2ee/legacy/LegacyDmBanner";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import { CreateDropWaveWrapper } from "@/components/waves/CreateDropWaveWrapper";
import type { PrivilegedDropCreatorProps } from "@/components/waves/PrivilegedDropCreator";
import { WaveDropsAllWithoutProvider } from "@/components/waves/drops/wave-drops-all";
import {
  useExpandedReplyThreadsStore,
  WaveReplyThreadsProvider,
} from "@/components/waves/drops/reply-threads/WaveReplyThreadsContext";
import { useCollapsedReplyThreadTarget } from "@/components/waves/drops/reply-threads/useCollapsedReplyThreadTarget";
import {
  getIndividuallyCollapsedThread,
  isWaveRepliesCollapsed,
} from "@/helpers/waves/collapsed-replies.helpers";
import { DropMode } from "@/components/waves/dropComposer.types";
import { UnreadDividerProvider } from "@/contexts/wave/UnreadDividerContext";
import { useWaveProfileReturn } from "@/contexts/NavigationHistoryContext";
import { captureWaveAuthorPosition } from "@/helpers/waves/wave-visible-serial.helpers";
import { useWaveChatReadRegistration } from "@/contexts/wave/WaveChatReadContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  getActiveWaveIdFromUrl,
  getHomeRoute,
} from "@/helpers/navigation.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { isWaveDirectMessage } from "@/helpers/waves/wave.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { WaveSubmissionExperience } from "@/helpers/waves/wave-submission-experience.helpers";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useMarkWaveNotificationsRead } from "@/hooks/useMarkWaveNotificationsRead";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import { useApprovalWaveStatus } from "@/hooks/waves/useApprovalWaveStatus";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import type { WaveViewMode } from "@/hooks/useWaveViewMode";
import { useEditingDrop } from "@/contexts/EditingDropContext";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import { ActiveDropAction } from "@/types/dropInteractionTypes";
import type { WsDropDeleteMessage } from "@/helpers/Types";
import { WsMessageType } from "@/helpers/Types";
import { REPLY_TARGET_UNAVAILABLE_TOAST_ID } from "@/components/waves/create-drop-content/reply-target-unavailable";
import {
  getAcceptedUploadFormats,
  getUnsupportedUploadToast,
  isSupportedUploadFile,
} from "@/services/uploads/mediaUploadMimeType";
import { useWebSocketMessage } from "@/services/websocket/useWebSocketMessage";
import { useDmUnreadConversation } from "@/services/dm-unread/DmUnreadStateProvider";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLayout } from "./layout/LayoutContext";
import { useWaveChatLeaveCleanup } from "./useWaveChatLeaveCleanup";
import type {
  ChatSubmitDropAction,
  ChatSubmitDropState,
} from "./chatSubmitDrop.types";

function parseWaveSerialNo(value: string | null): number | null {
  if (value === null || !/^\d+$/u.test(value)) return null;
  const serialNo = Number(value);
  return Number.isSafeInteger(serialNo) && serialNo > 0 ? serialNo : null;
}

interface MyStreamWaveChatProps {
  readonly wave: ApiWave;
  readonly firstUnreadSerialNo: number | null | undefined;
  readonly unreadMetadataPending?: boolean;
  readonly manageWaveRoute?: boolean;
  readonly viewMode: WaveViewMode;
  readonly onDropClick: (drop: ExtendedDrop) => void;
  readonly chatSubmitDrop?: ChatSubmitDropState | null | undefined;
  readonly chatSubmitDropAction?: ChatSubmitDropAction | null | undefined;
  readonly onCloseChatSubmitDrop?: (() => void) | undefined;
  readonly waveViewStyleOverride?: React.CSSProperties | undefined;
  readonly showLegacyDmBanner?: boolean;
}

interface WaveChatLeaveHandlerProps {
  readonly enabled: boolean;
  readonly isDirectMessage: boolean;
  readonly readThroughSerialNo?: number | undefined;
  readonly waveId: string;
}

interface WaveGalleryProps {
  readonly wave: ApiWave;
  readonly onDropClick: (drop: ExtendedDrop) => void;
}

interface WaveChatSubmitDropModalProps {
  readonly isOpen: boolean;
  readonly wave: ApiWave;
  readonly title: string;
  readonly onClose: () => void;
  readonly initialCurationUrl?: string | null | undefined;
}

interface WaveDropCreateProps {
  readonly wave: ApiWave;
  readonly onCancel?: (() => void) | undefined;
  readonly onSuccess: () => void;
  readonly isModalContent?: boolean | undefined;
  readonly onExitFixedDropMode?: (() => void) | undefined;
}

interface WaveLeaderboardCurationDropModalProps {
  readonly isOpen: boolean;
  readonly wave: ApiWave;
  readonly onClose: () => void;
  readonly initialUrl?: string | null | undefined;
}

const noop = () => {};

const WaveGallery = dynamic<WaveGalleryProps>(
  () => import("@/components/waves/gallery").then((mod) => mod.WaveGallery),
  {
    loading: () => (
      <div className="tw-flex tw-h-full tw-items-center tw-justify-center">
        <SpinnerLoader />
      </div>
    ),
  }
);

const PrivilegedDropCreator = dynamic<PrivilegedDropCreatorProps>(
  () => import("@/components/waves/PrivilegedDropCreator"),
  { loading: () => null }
);

const WaveChatSubmitDropModal = dynamic<WaveChatSubmitDropModalProps>(
  () =>
    import("./WaveChatSubmitDropModal").then(
      (mod) => mod.WaveChatSubmitDropModal
    ),
  { loading: () => null }
);

const WaveDropCreate = dynamic<WaveDropCreateProps>(
  () =>
    import("@/components/waves/leaderboard/create/WaveDropCreate").then(
      (mod) => mod.WaveDropCreate
    ),
  { loading: () => null }
);

const WaveLeaderboardCurationDropModal =
  dynamic<WaveLeaderboardCurationDropModalProps>(
    () =>
      import("@/components/waves/leaderboard/create/WaveLeaderboardCurationDropModal").then(
        (mod) => mod.WaveLeaderboardCurationDropModal
      ),
    { loading: () => null }
  );

const WaveChatLeaveHandler: React.FC<WaveChatLeaveHandlerProps> = ({
  enabled,
  isDirectMessage,
  readThroughSerialNo,
  waveId,
}) => {
  const { removeWaveDeliveredNotifications } = useNotificationsContext();
  const markWaveNotificationsRead = useMarkWaveNotificationsRead();

  useWaveChatLeaveCleanup({
    enabled,
    isDirectMessage,
    readThroughSerialNo,
    waveId,
    removeWaveDeliveredNotifications,
    markWaveNotificationsRead,
  });

  return null;
};

const MyStreamWaveChat: React.FC<MyStreamWaveChatProps> = ({
  wave,
  firstUnreadSerialNo,
  unreadMetadataPending = false,
  manageWaveRoute = true,
  viewMode,
  onDropClick,
  chatSubmitDrop = null,
  chatSubmitDropAction = null,
  onCloseChatSubmitDrop,
  waveViewStyleOverride,
  showLegacyDmBanner = true,
}) => {
  // Gallery replaces the chat that normally releases the public-feed loading cover.
  usePublicWaveFeedReady(viewMode === "gallery");
  const dmUnreadConversation = useDmUnreadConversation(wave.id);
  const isDirectMessage = isWaveDirectMessage(wave.id, wave);
  // A closed unencrypted DM is deleted: only the closed notice remains, with
  // no drops (not even the opening description) and nothing to mark read.
  const legacyDmClosed = useLegacyDmClosed(isDirectMessage);
  const { fetchAroundSerialNo } = useMyStreamActions();
  // react-doctor-disable-next-line react-doctor/nextjs-no-use-search-params-without-suspense covered by MyStreamWave Suspense wrapper
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const galleryContainerRef = useRef<HTMLDivElement>(null);
  const externalAttachmentDropTokenRef = useRef(0);
  const { activeProfileProxy, connectedProfile, fetchingProfile, setToast } =
    useAuth();
  const { editingDropId } = useEditingDrop();
  const { isApp } = useDeviceInfo();
  const isIosApp = isApp && Capacitor.getPlatform() === "ios";
  const locale = useBrowserLocale();
  const [externalAttachmentDrop, setExternalAttachmentDrop] = useState<{
    readonly token: number;
    readonly files: File[];
  } | null>(null);

  const [activeDropState, setActiveDropState] = useState<{
    readonly waveId: string;
    readonly activeDrop: ActiveDropState | null;
  }>({
    waveId: wave.id,
    activeDrop: null,
  });

  const activeDrop =
    activeDropState.waveId === wave.id ? activeDropState.activeDrop : null;

  // Let the keyboard move the chat while the preview slides within its own space.
  const stableReplyPreviewLayout =
    isIosApp &&
    !isDirectMessage &&
    activeDrop?.action === ActiveDropAction.REPLY;

  const setActiveDropForWave = useCallback(
    (nextActiveDrop: ActiveDropState | null) => {
      setActiveDropState({ waveId: wave.id, activeDrop: nextActiveDrop });
    },
    [wave.id]
  );
  const activeDropRef = useRef(activeDrop);

  useEffect(() => {
    activeDropRef.current = activeDrop;
  }, [activeDrop]);

  const ownsWaveRoute =
    manageWaveRoute &&
    getActiveWaveIdFromUrl({ pathname, searchParams }) === wave.id;
  const { position, remember } = useWaveProfileReturn(
    ownsWaveRoute && !isDirectMessage ? wave.id : null,
    !fetchingProfile && viewMode !== "gallery"
  );
  const returnPosition =
    position && (searchParams.has("serialNo") || searchParams.has("divider"))
      ? null
      : position;
  const requestedScrollTarget = ownsWaveRoute
    ? (returnPosition?.serialNo ??
      parseWaveSerialNo(searchParams.get("serialNo")))
    : null;
  const requestedDivider = ownsWaveRoute
    ? parseWaveSerialNo(searchParams.get("divider"))
    : null;
  const waveDetailDivider =
    isDirectMessage || unreadMetadataPending
      ? null
      : (wave.metrics.first_unread_drop_serial_no ?? null);
  const dividerSerialNo =
    requestedDivider ??
    (firstUnreadSerialNo === undefined
      ? waveDetailDivider
      : firstUnreadSerialNo);
  const unreadMetadataReady =
    isDirectMessage || dividerSerialNo !== null || !unreadMetadataPending;
  const canMarkRead =
    !fetchingProfile && unreadMetadataReady && !legacyDmClosed;
  useWaveChatReadRegistration(wave.id, ownsWaveRoute && canMarkRead);

  const viewerKey = connectedProfile?.id
    ? `${connectedProfile.id}:${activeProfileProxy?.id ?? ""}`
    : null;
  const dividerHistoryScope =
    ownsWaveRoute && viewerKey !== null
      ? {
          waveId: wave.id,
          viewerKey,
          entryUrl: `${pathname}?${searchParams.toString()}`,
        }
      : undefined;

  const collapseReplies = isWaveRepliesCollapsed(wave);
  const replyThreadsEnabled = collapseReplies || !isDirectMessage;
  const replyThreadsStore = useExpandedReplyThreadsStore();
  // Resolve the thread to load while retaining the linked reply to reveal.
  const replyThreadTarget = useCollapsedReplyThreadTarget({
    enabled: viewMode !== "gallery" && replyThreadsEnabled && !legacyDmClosed,
    collapseAll: collapseReplies,
    waveId: wave.id,
    serialNo: requestedScrollTarget,
  });
  useEffect(() => {
    if (!replyThreadTarget) {
      return;
    }
    fetchAroundSerialNo(wave.id, replyThreadTarget.parentSerialNo);
  }, [fetchAroundSerialNo, replyThreadTarget, wave.id]);

  useEffect(() => {
    if (
      requestedScrollTarget === null ||
      viewMode === "gallery" ||
      legacyDmClosed
    ) {
      return;
    }

    fetchAroundSerialNo(wave.id, requestedScrollTarget);
  }, [
    fetchAroundSerialNo,
    legacyDmClosed,
    requestedScrollTarget,
    viewMode,
    wave.id,
  ]);

  useEffect(() => {
    if (
      viewMode === "gallery" ||
      (requestedScrollTarget === null && requestedDivider === null) ||
      fetchingProfile
    ) {
      return;
    }

    const params = new URLSearchParams(searchParams.toString() || "");
    if (!params.has("serialNo") && !params.has("divider")) {
      return;
    }
    // Keep a message target authoritative when the link also names another
    // section. Removing it would reactivate that conflicting destination.
    const requestedTab = params.get("tab");
    if (
      requestedScrollTarget !== null &&
      requestedTab &&
      requestedTab !== "chat"
    ) {
      return;
    }
    params.delete("serialNo");
    params.delete("divider");
    const href = params.toString()
      ? `${pathname}?${params.toString()}`
      : pathname || getHomeRoute();
    // This is one-time URL cleanup, not navigation. A router replacement
    // removes the document-only feed wrappers and remounts the chat at latest.
    const previousState: unknown = globalThis.history.state;
    globalThis.history.replaceState(null, "", href + globalThis.location.hash);
    // The divider provider captures in a layout effect, before URL cleanup.
    // Preserve the visit's metadata alongside Next's updated state.
    const currentState: unknown = globalThis.history.state;
    globalThis.history.replaceState(
      {
        ...(typeof previousState === "object" && previousState !== null
          ? previousState
          : {}),
        ...(typeof currentState === "object" && currentState !== null
          ? currentState
          : {}),
      },
      ""
    );
  }, [
    fetchingProfile,
    pathname,
    requestedDivider,
    requestedScrollTarget,
    searchParams,
    viewMode,
  ]);

  const { waveViewStyle } = useLayout();
  const effectiveWaveViewStyle = waveViewStyleOverride ?? waveViewStyle;

  const containerClassName = useMemo(() => {
    const baseStyles =
      "tw-w-full tw-flex tw-flex-col tw-overflow-y-auto tw-overflow-x-hidden tw-overscroll-y-contain lg:tw-scrollbar-thin tw-scrollbar-thumb-iron-500 tw-scrollbar-track-iron-800 desktop-hover:hover:tw-scrollbar-thumb-iron-300 scroll-shadow";

    const heightClass = "tw-flex-grow";

    return `${baseStyles} ${heightClass}`;
  }, []);
  const composerContainerClassName = isApp
    ? "tw-mt-auto tw-bg-iron-950"
    : "tw-mt-auto tw-bg-iron-950 tw-pb-[env(safe-area-inset-bottom,0px)]";
  const composerContainerStyle = useMemo<React.CSSProperties | undefined>(
    () => getNativeComposerStyle(isApp),
    [isApp]
  );

  const onReply = useCallback(
    (drop: ApiDrop, partId: number) => {
      setActiveDropForWave({
        action: ActiveDropAction.REPLY,
        drop,
        partId,
      });
    },
    [setActiveDropForWave]
  );

  const handleReply = useCallback(
    ({ drop, partId }: { drop: ApiDrop; partId: number }) => {
      onReply(drop, partId);
    },
    [onReply]
  );

  const onCancelReplyQuote = useCallback(() => {
    setActiveDropForWave(null);
  }, [setActiveDropForWave]);

  const expandQueuedReply = useCallback(() => {
    // Show a new reply where it lands: in its parent's thread.
    const replyTarget = activeDropRef.current;
    if (replyTarget?.action === ActiveDropAction.REPLY) {
      const thread = getIndividuallyCollapsedThread(replyTarget.drop);
      if (thread) {
        replyThreadsStore.setExpanded(thread.id, true);
      } else if (collapseReplies && !replyTarget.drop.reply_to) {
        replyThreadsStore.setExpanded(replyTarget.drop.id, true);
      }
    }
  }, [collapseReplies, replyThreadsStore]);

  const onDropAddedToQueue = useCallback(() => {
    expandQueuedReply();
    setActiveDropForWave(null);
  }, [expandQueuedReply, setActiveDropForWave]);

  useWebSocketMessage<WsDropDeleteMessage["data"]>(
    WsMessageType.DROP_DELETE,
    useCallback(
      (messageData) => {
        if (messageData.wave_id !== wave.id) {
          return;
        }

        if (activeDropRef.current?.drop.id !== messageData.drop_id) {
          return;
        }

        setActiveDropForWave(null);
        setToast({
          type: "warning",
          title: t(locale, "waves.chat.replyTargetDeletedToast.title"),
          description: t(
            locale,
            "waves.chat.replyTargetDeletedToast.description"
          ),
          toastId: REPLY_TARGET_UNAVAILABLE_TOAST_ID,
        });
      },
      [locale, setActiveDropForWave, setToast, wave.id]
    )
  );
  const {
    winningThreshold,
    winningThresholdMinDurationMs,
    isVotingClosed,
    isVotingControlsLocked,
  } = useApprovalWaveStatus({
    wave,
  });
  const fixedDropMode = DropMode.CHAT;
  const activeChatSubmitDropExperience =
    chatSubmitDrop?.submissionExperience ?? null;
  const showFixedParticipationSubmit =
    activeChatSubmitDropExperience !== null &&
    activeChatSubmitDropExperience !==
      WaveSubmissionExperience.CURATION_LEGACY &&
    activeChatSubmitDropExperience !== WaveSubmissionExperience.MEMES_LEGACY &&
    activeChatSubmitDropExperience !== WaveSubmissionExperience.QUORUM_PROPOSAL;
  const showQuorumProposalSubmit =
    activeChatSubmitDropExperience === WaveSubmissionExperience.QUORUM_PROPOSAL;
  const showCurationSubmitModal =
    activeChatSubmitDropExperience === WaveSubmissionExperience.CURATION_LEGACY;
  const closeChatSubmitDrop = onCloseChatSubmitDrop ?? noop;
  const chatCurationUrlSubmitHandler =
    chatSubmitDropAction?.isVisible === true
      ? chatSubmitDropAction.onOpenWithCurationUrl
      : undefined;
  const canSubmitChatCurationUrl =
    chatSubmitDropAction?.isVisible === true && chatSubmitDropAction.canOpen;
  const chatCurationUrlSubmitRestrictionMessage =
    chatSubmitDropAction?.isVisible === true
      ? chatSubmitDropAction.restrictionMessage
      : null;
  const isChatSubmitFlowOpen = activeChatSubmitDropExperience !== null;

  const filterSupportedFiles = (files: File[]) => {
    const supported: File[] = [];
    const unsupported: File[] = [];

    files.forEach((file) => {
      if (isSupportedUploadFile(file)) {
        supported.push(file);
      } else {
        unsupported.push(file);
      }
    });

    return { supported, unsupported };
  };

  const handleExternalAttachmentFiles = (files: File[]) => {
    if (files.length === 0) {
      return;
    }

    const { supported, unsupported } = filterSupportedFiles(files);

    if (supported.length > 0) {
      externalAttachmentDropTokenRef.current += 1;
      setExternalAttachmentDrop({
        token: externalAttachmentDropTokenRef.current,
        files: supported,
      });
    }

    if (unsupported.length > 0) {
      setToast(getUnsupportedUploadToast(unsupported, locale));
    }
  };

  // A closed DM has no composer to take dropped files.
  const fileDrop = useChatFileDrop({
    onFiles: handleExternalAttachmentFiles,
    enabled: !legacyDmClosed,
  });

  // A closed unencrypted DM never shows its media, in any view.
  if (viewMode === "gallery" && !legacyDmClosed) {
    return (
      <div
        ref={galleryContainerRef}
        className="tw-flex tw-h-full tw-w-full tw-flex-col tw-overflow-hidden"
        style={effectiveWaveViewStyle}
      >
        <WaveGallery wave={wave} onDropClick={onDropClick} />
      </div>
    );
  }

  return (
    <UnreadDividerProvider
      initialSerialNo={dividerSerialNo}
      historyScope={dividerHistoryScope}
      key={`${wave.id}:${viewerKey ?? ""}`}
    >
      <WaveChatLeaveHandler
        enabled={Boolean(connectedProfile?.handle) && canMarkRead}
        isDirectMessage={isDirectMessage}
        readThroughSerialNo={
          isDirectMessage
            ? dmUnreadConversation?.latest_drop_serial_no
            : undefined
        }
        waveId={wave.id}
      />
      <section
        className={`${containerClassName} tw-relative`}
        style={effectiveWaveViewStyle}
        aria-label={t(locale, "waves.chat.fileUploadAreaAriaLabel")}
        onClickCapture={(event) => {
          if (
            !ownsWaveRoute ||
            isDirectMessage ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          const reading = captureWaveAuthorPosition(wave.id, event.target);
          if (reading) remember?.(reading);
        }}
        {...fileDrop.handlers}
      >
        {fileDrop.active && (
          <ChatFileDropOverlay description={getAcceptedUploadFormats(locale)} />
        )}
        {legacyDmClosed ? null : (
          <WaveReplyThreadsProvider
            enabled={replyThreadsEnabled}
            wave={wave}
            store={replyThreadsStore}
          >
            <WaveDropsAllWithoutProvider
              key={[wave.id, replyThreadTarget?.replySerialNo].join(":")}
              waveId={wave.id}
              wave={wave}
              onReply={handleReply}
              activeDrop={activeDrop}
              initialDrop={replyThreadTarget ? null : requestedScrollTarget}
              initialOffset={returnPosition?.offset}
              initialThreadReply={replyThreadTarget}
              markReadEnabled={canMarkRead}
              unreadCount={
                isDirectMessage
                  ? (dmUnreadConversation?.unread_count ?? 0)
                  : wave.metrics.your_unread_drops_count
              }
              dropId={null}
              onDropContentClick={onDropClick}
              isMuted={wave.metrics.muted}
              winningThreshold={winningThreshold}
              winningThresholdMinDurationMs={winningThresholdMinDurationMs}
              isVotingClosed={isVotingClosed}
              isVotingControlsLocked={isVotingControlsLocked}
            />
          </WaveReplyThreadsProvider>
        )}
        {!isDirectMessage && wave.chain_id && !replyThreadTarget && (
          <PendingWaveChatEntries waveId={wave.id} />
        )}
        {!(isApp && editingDropId) && (
          <div
            data-ios-chat-composer={isIosApp || undefined}
            className={composerContainerClassName}
            style={composerContainerStyle}
          >
            <LegacyDmComposerGate
              wave={wave}
              enabled={isDirectMessage}
              showBanner={showLegacyDmBanner || legacyDmClosed}
            >
              <CreateDropWaveWrapper
                iosMaxHeight={effectiveWaveViewStyle.height}
              >
                <PrivilegedDropCreator
                  activeDrop={activeDrop}
                  stableReplyPreviewLayout={stableReplyPreviewLayout}
                  onCancelReplyQuote={onCancelReplyQuote}
                  onReplyTargetUnavailable={onCancelReplyQuote}
                  onDropAddedToQueue={onDropAddedToQueue}
                  onReplyQueuedWithDraft={expandQueuedReply}
                  wave={wave}
                  dropId={null}
                  fixedDropMode={fixedDropMode}
                  externalAttachmentDrop={externalAttachmentDrop}
                  onExternalAttachmentDropConsumed={() =>
                    setExternalAttachmentDrop(null)
                  }
                  onSubmitCurationUrl={chatCurationUrlSubmitHandler}
                  canSubmitCurationUrl={canSubmitChatCurationUrl}
                  curationUrlSubmitRestrictionMessage={
                    chatCurationUrlSubmitRestrictionMessage
                  }
                  termsSignatureFlowEnabled={!isChatSubmitFlowOpen}
                />
              </CreateDropWaveWrapper>
            </LegacyDmComposerGate>
          </div>
        )}
        {showFixedParticipationSubmit && (
          <WaveChatSubmitDropModal
            isOpen
            wave={wave}
            title={
              chatSubmitDropAction?.label ??
              t(locale, "waves.submissionButtonLabel.defaultSubmitDrop")
            }
            initialCurationUrl={chatSubmitDrop?.initialCurationUrl ?? null}
            onClose={closeChatSubmitDrop}
          />
        )}
        {showQuorumProposalSubmit && (
          <WaveDropCreate
            wave={wave}
            onCancel={closeChatSubmitDrop}
            onSuccess={closeChatSubmitDrop}
            onExitFixedDropMode={closeChatSubmitDrop}
            isModalContent
          />
        )}
        {showCurationSubmitModal && (
          <WaveLeaderboardCurationDropModal
            isOpen
            wave={wave}
            initialUrl={chatSubmitDrop?.initialCurationUrl ?? null}
            onClose={closeChatSubmitDrop}
          />
        )}
      </section>
    </UnreadDividerProvider>
  );
};

export default MyStreamWaveChat;
