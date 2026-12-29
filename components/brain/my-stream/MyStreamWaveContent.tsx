"use client";
import dynamic from "next/dynamic";
import { useWaveRegistration } from "./useWaveRegistration";
import { usePublicProfileModerationStatus } from "@/hooks/content-moderation/usePublicProfileModerationStatus";
import "@/i18n/namespaces/wave-thread";
import { isChainId } from "@/helpers/chain-id.helpers";
import CompletedWaveNotice from "@/components/chain-waves/CompletedWaveNotice";
import { useCompetitionSubmissionWave } from "@/hooks/competitions/useCompetitionSubmissionWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { getWaveSubmissionButtonLabelOverrideFromMetadata } from "@/helpers/waves/wave-metadata.helpers";

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import {
  type HeaderWaveDropAction,
  useHeaderContext,
} from "@/contexts/HeaderContext";
import { useContentTab } from "../ContentTabContext";
import { useBrainMobileSubmissionRules } from "../mobile/BrainMobileSubmissionRulesContext";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { WaveChatTitle } from "./WaveChatTitle";
import { WaveChatWithUnread } from "./WaveChatWithUnread";
import WaveChatActivity from "./WaveChatActivity";
import MyStreamWavePending from "./MyStreamWavePending";
import MyStreamWaveCurationContent from "./curations/MyStreamWaveCurationContent";
import { useMyStreamWaveQuery } from "./MyStreamWaveQueryContext";
import { useDrop } from "@/hooks/useDrop";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { t } from "@/i18n/messages";
import { WaveLeaderboardLoading } from "@/components/waves/leaderboard/drops/WaveLeaderboardLoading";
import MyStreamWaveDesktopTabs from "./MyStreamWaveDesktopTabs";
import { useSearchParams, usePathname, useRouter } from "next/navigation";
import MemesArtSubmissionModal from "@/components/waves/memes/LazyMemesArtSubmissionModal";
import { MyStreamWaveTab } from "@/types/waves.types";
import BrainRightSidebarConfiguration from "@/components/brain/right-sidebar/BrainRightSidebarConfiguration";
import MyStreamWaveAbout from "./MyStreamWaveAbout";
import { useWaveContentTabRegistration } from "./useWaveContentTabRegistration";
import { MyStreamWaveTabs } from "./tabs/MyStreamWaveTabs";
import {
  useWaveOutcomeVisibility,
  useWaveSubmissionButtonLabelOverride,
} from "@/hooks/waves/useWaveMetadata";
import { getWavePathRoute } from "@/helpers/navigation.helpers";
import { useWaveViewMode } from "@/hooks/useWaveViewMode";
import { useWave } from "@/hooks/useWave";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { getDropQueryKey } from "@/services/api/drop-api";
import { getWaveDropEligibility } from "@/components/waves/leaderboard/dropEligibility";
import {
  resolveWaveSubmissionExperience,
  WaveSubmissionExperience,
} from "@/helpers/waves/wave-submission-experience.helpers";
import { useApprovalWaveStatus } from "@/hooks/waves/useApprovalWaveStatus";
import { useEditingDrop } from "@/contexts/EditingDropContext";
import { editDropLexicalLoader } from "@/components/waves/drops/editDropLexicalLoader";
import type {
  ChatSubmitDropAction,
  ChatSubmitDropState,
} from "./chatSubmitDrop.types";
import { getChatSubmitDropLabels } from "./chatSubmitDrop.types";
import { isCompetitionPathname } from "@/helpers/competition.helpers";
import { useMainStageTabPrefetch } from "@/hooks/competitions/useMainStageTabPrefetch";
import { useDefaultCompetitionNavigation } from "@/hooks/competitions/useDefaultCompetitionNavigation";
import { useCompetitionEvents } from "@/hooks/competitions/useCompetitionEvents";
import { DefaultCompetitionState } from "@/components/competitions/DefaultCompetitionState";
import { CompetitionLoading } from "@/components/competitions/CompetitionState";
import { waveCompetitionTabs } from "@/helpers/default-competition.helpers";
import { useCompetitionNavigation } from "@/contexts/CompetitionNavigationContext";
import {
  getChatSubmitDropRestrictionMessage,
  getMemesHeaderDropActionState,
} from "./waveDropAction.helpers";
import ChainCatchingUpNotice from "@/components/chain-waves/ChainCatchingUpNotice";
import WavesMoveNotice from "@/components/waves-move/WavesMoveNotice";
import ViewsBelowNotice from "./layout/ViewsBelowNotice";
import { useElementHeight } from "./layout/useElementHeight";
import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { editPostRefusal } from "./editPostRequest";

export interface MyStreamWaveProps {
  readonly waveId: string;
  readonly competitionContent?: React.ReactNode;
  readonly competitionOnly?: boolean;
}

function WaveTabLoading() {
  const locale = useBrowserLocale();
  return (
    <div role="status" className="tw-p-4 tw-text-center tw-text-iron-400">
      {t(locale, "waves.loadingStatus")}
    </div>
  );
}

const MyStreamWaveFAQ = dynamic(() => import("./MyStreamWaveFAQ"), {
  loading: WaveTabLoading,
});
const MyStreamWavePolls = dynamic(() => import("./MyStreamWavePolls"), {
  loading: WaveTabLoading,
});
const MyStreamWaveSales = dynamic(() => import("./MyStreamWaveSales"), {
  loading: WaveTabLoading,
});
const MyStreamWaveSubmissions = dynamic(
  () => import("./MyStreamWaveSubmissions"),
  { loading: WaveTabLoading }
);
const MyStreamWaveOutcome = dynamic(() => import("./MyStreamWaveOutcome"), {
  loading: WaveTabLoading,
});
const MyStreamWaveMyVotes = dynamic(
  () => import("./votes/MyStreamWaveMyVotes"),
  { loading: WaveTabLoading }
);
const WaveWinners = dynamic(
  () =>
    import("@/components/waves/winners/WaveWinners").then(
      (mod) => mod.WaveWinners
    ),
  { loading: WaveTabLoading }
);

const CompetitionHub = dynamic(
  () => import("@/components/competitions/CompetitionHub")
);

const MyStreamWaveLeaderboard = dynamic(
  () => import("./MyStreamWaveLeaderboard"),
  { loading: () => <WaveLeaderboardLoading /> }
);

/** Give tabs and their panels the same stable accessibility identifier. */
const getContentTabPanelId = (tab: MyStreamWaveTab): string =>
  `my-stream-wave-tabpanel-${tab.toLowerCase()}`;

/** Coordinate shared chat and competition views within the current wave. */
const MyStreamWaveContent: React.FC<MyStreamWaveProps> = ({
  waveId,
  competitionContent,
  competitionOnly = false,
}) => {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { flat } = useCompetitionNavigation();
  const { isApp } = useDeviceInfo();
  const viewMobileSubmissionRules = useBrainMobileSubmissionRules();
  const queryClient = useQueryClient();
  const locale = useBrowserLocale();
  const displayTimeZone = useDisplayTimeZone();
  const { connectedProfile, activeProfileProxy, setToast } = useAuth();
  const {
    setWaveDropAction,
    requestSubmissionRulesFocus,
    consumeSubmissionRulesFocus,
  } = useHeaderContext();
  const contentRef = useRef<HTMLDivElement>(null);
  // MyStreamWave runs the wave's query, above the wave's move scope.
  const {
    data: wave,
    isError,
    isFetching,
    isFetchedAfterMount,
    refetch,
  } = useMyStreamWaveQuery();
  const submissionTarget = useCompetitionSubmissionWave(wave, !competitionOnly);
  const submissionWave = submissionTarget.wave ?? wave;
  useMainStageTabPrefetch(
    submissionWave,
    !competitionOnly && !isCompetitionPathname(pathname)
  );
  useWaveContentTabRegistration(
    wave,
    competitionOnly,
    submissionTarget.wave?.competition
  );
  const defaultNavigation = useDefaultCompetitionNavigation(
    wave,
    !competitionOnly
  );
  useCompetitionEvents(waveId, !competitionOnly);

  useWaveRegistration(waveId, wave);

  // Create a stable key for proper remounting
  const stableWaveKey = `wave-${waveId}`;

  // Get the active tab and utilities from global context
  const {
    activeContentTab,
    pendingCompetitionTab,
    cancelPendingCompetitionTab,
    availableTabs,
    setActiveContentTab,
  } = useContentTab();
  const activeCurationId = competitionOnly
    ? null
    : searchParams.get("curation");
  // Start the composer's existing profile check alongside the chat fetch.
  // PrivilegedDropCreator still gates input on the same query result.
  usePublicProfileModerationStatus(
    !competitionOnly &&
      !activeCurationId &&
      activeContentTab === MyStreamWaveTab.CHAT
      ? connectedProfile?.id
      : undefined
  );
  const loadedWaveId = wave?.id ?? null;
  const { editingDropId, setEditingDropId } = useEditingDrop();

  // Warm the drop editor from the visitor's first interaction (or when idle),
  // so the first edit does not wait on the network. The chunk stays out of
  // first-load JS.
  editDropLexicalLoader.usePreloadEarly();
  const requestedEditPostId = searchParams.get("editPost") ?? "";
  const { drop: requestedEditPost } = useDrop({
    dropId: requestedEditPostId,
    enabled: requestedEditPostId.length > 0,
  });
  // A post with a poll can't be edited while its wave moves.
  const pollEditsPaused = useWavesWritesPaused();
  // The waves move notice sits above the views, which size themselves from
  // the viewport, so each view is shortened by the notice's height.
  const [noticeRef, noticeHeight] = useElementHeight();

  useEffect(() => {
    if (!requestedEditPostId || !requestedEditPost) {
      return;
    }

    const nextParams = new URLSearchParams(searchParams.toString() || "");
    nextParams.delete("editPost");
    const nextQuery = nextParams.toString();
    const clearEditRequest = () => {
      router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, {
        scroll: false,
      });
    };
    const refusal = editPostRefusal({
      post: requestedEditPost,
      waveId,
      isProxy: !!activeProfileProxy,
      connectedProfile,
      pollEditsPaused,
    });
    if (refusal !== null) {
      clearEditRequest();
      setToast({ type: "warning", message: t(locale, refusal) });
      return;
    }

    setEditingDropId(requestedEditPost.id);
    clearEditRequest();
  }, [
    activeProfileProxy,
    connectedProfile,
    locale,
    pathname,
    pollEditsPaused,
    requestedEditPost,
    requestedEditPostId,
    router,
    searchParams,
    setEditingDropId,
    setToast,
    waveId,
  ]);

  // View mode for chat/gallery toggle
  const { viewMode, setViewMode, toggleViewMode } = useWaveViewMode(waveId);

  // Get wave type info to determine if gallery toggle should be shown
  // Show for CHAT type waves (normal waves), hide for RANK, MEMES, and DMs
  const {
    isMemesWave,
    isCurationWave,
    isQuorumWave,
    isDm,
    isChatWave,
    participation,
  } = useWave(submissionWave);
  const {
    canSubmitNow: participationCanSubmitNow,
    endTime: participationEndTime,
    hasReachedLimit: participationHasReachedLimit,
    isEligible: participationIsEligible,
    maxSubmissions: participationMaxSubmissions,
    startTime: participationStartTime,
    status: participationStatus,
    isPausedForMove: participationIsPausedForMove,
  } = participation;
  const { isVotingControlsLocked: isApprovalVotingControlsLocked } =
    useApprovalWaveStatus({ wave: submissionWave });
  const showGalleryToggle =
    wave?.wave.type === ApiWaveType.Chat &&
    !isDm &&
    !isCompetitionPathname(pathname);
  const hasSerialTarget = searchParams.get("serialNo") !== null;
  const submissionExperience = useMemo(
    () =>
      resolveWaveSubmissionExperience({
        isMemesWave,
        isCurationWave,
        isQuorumWave,
        submissionStrategy:
          submissionWave?.participation.submission_strategy ?? null,
      }),
    [
      isCurationWave,
      isMemesWave,
      isQuorumWave,
      submissionWave?.participation.submission_strategy,
    ]
  );
  const isLoggedIn = Boolean(connectedProfile?.handle);
  const dropEligibility = useMemo(
    () =>
      getWaveDropEligibility({
        locale,
        isLoggedIn,
        isProxy: Boolean(activeProfileProxy),
        isCurationWave,
        participation,
      }),
    [activeProfileProxy, isCurationWave, isLoggedIn, locale, participation]
  );
  const chatSubmitDropRestrictionMessage = getChatSubmitDropRestrictionMessage({
    locale,
    dropEligibility,
    isApprovalVotingControlsLocked,
  });
  const canOpenChatSubmitDrop =
    dropEligibility.canCreateDrop && !isApprovalVotingControlsLocked;
  const showChatSubmitDropAction =
    Boolean(submissionTarget.wave) &&
    !isChatWave &&
    !isMemesWave &&
    submissionExperience !== WaveSubmissionExperience.MEMES_LEGACY;
  const waveSubmissionButtonLabel = useWaveSubmissionButtonLabelOverride({
    enabled: showChatSubmitDropAction,
    waveId: loadedWaveId,
  });
  const customSubmissionButtonLabel = submissionTarget.wave
    ? getWaveSubmissionButtonLabelOverrideFromMetadata(
        (submissionTarget.wave.competition.presentation ?? []).map(
          (item, id) => ({ ...item, id })
        )
      )
    : waveSubmissionButtonLabel;
  const chatSubmitDropLabels = getChatSubmitDropLabels(
    submissionExperience,
    customSubmissionButtonLabel,
    locale
  );
  const isMemesLegacySubmission =
    Boolean(submissionTarget.wave) &&
    submissionExperience === WaveSubmissionExperience.MEMES_LEGACY;
  const outcomesVisible = useWaveOutcomeVisibility(wave);
  const [chatSubmitDropState, setChatSubmitDropState] = useState<{
    readonly waveId: string;
    readonly submissionExperience: WaveSubmissionExperience;
    readonly initialCurationUrl: string | null;
    readonly isApprovalVotingControlsLocked: boolean;
  } | null>(null);
  const [appMemesSubmitWaveId, setAppMemesSubmitWaveId] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (
      !wave ||
      !hasSerialTarget ||
      !showGalleryToggle ||
      viewMode !== "gallery"
    ) {
      return;
    }

    setViewMode("chat");
  }, [hasSerialTarget, setViewMode, showGalleryToggle, viewMode, wave]);

  // For handling clicks on drops
  const onDropClick = (drop: ExtendedDrop) => {
    queryClient.setQueryData<ApiDrop>(
      getDropQueryKey(drop.id),
      drop as ApiDrop
    );
    const params = new URLSearchParams(searchParams.toString() || "");
    params.set("drop", drop.id);
    params.delete("default");
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const openChatSubmitDrop = useCallback(
    (initialCurationUrl: string | null = null) => {
      if (!wave || !showChatSubmitDropAction || !canOpenChatSubmitDrop) {
        return;
      }

      setChatSubmitDropState({
        waveId: wave.id,
        submissionExperience,
        initialCurationUrl,
        isApprovalVotingControlsLocked,
      });
    },
    [
      canOpenChatSubmitDrop,
      isApprovalVotingControlsLocked,
      showChatSubmitDropAction,
      submissionExperience,
      wave,
    ]
  );

  const closeChatSubmitDrop = useCallback(() => {
    setChatSubmitDropState(null);
  }, []);

  const memesHeaderDropActionState = useMemo(
    () =>
      getMemesHeaderDropActionState({
        participationState: {
          canSubmitNow: participationCanSubmitNow,
          endTime: participationEndTime,
          hasReachedLimit: participationHasReachedLimit,
          isEligible: participationIsEligible,
          maxSubmissions: participationMaxSubmissions,
          startTime: participationStartTime,
          status: participationStatus,
          isPausedForMove: participationIsPausedForMove,
        },
        isApprovalVotingControlsLocked,
        zone: displayTimeZone,
        locale,
      }),
    [
      displayTimeZone,
      locale,
      isApprovalVotingControlsLocked,
      participationCanSubmitNow,
      participationEndTime,
      participationHasReachedLimit,
      participationIsEligible,
      participationMaxSubmissions,
      participationStartTime,
      participationStatus,
      participationIsPausedForMove,
    ]
  );

  const canOpenAppMemesSubmit = memesHeaderDropActionState.canOpen;
  const openAppMemesSubmit = useCallback(() => {
    if (!loadedWaveId || !isMemesLegacySubmission || !canOpenAppMemesSubmit) {
      return;
    }

    setAppMemesSubmitWaveId(loadedWaveId);
  }, [canOpenAppMemesSubmit, isMemesLegacySubmission, loadedWaveId]);

  const closeAppMemesSubmit = useCallback(() => {
    setAppMemesSubmitWaveId(null);
  }, []);

  /** Open existing rules and move focus out of the disappearing details card. */
  const viewSubmissionRules = useCallback(() => {
    if (isApp && viewMobileSubmissionRules) {
      viewMobileSubmissionRules();
      return;
    }
    requestSubmissionRulesFocus(waveId);
    setActiveContentTab(MyStreamWaveTab.CONFIGURATION);
  }, [
    isApp,
    requestSubmissionRulesFocus,
    setActiveContentTab,
    viewMobileSubmissionRules,
    waveId,
  ]);

  useLayoutEffect(() => {
    if (isApp || activeContentTab !== MyStreamWaveTab.CONFIGURATION) {
      return;
    }
    const tabs = contentRef.current?.querySelectorAll<HTMLButtonElement>(
      `[role="tab"][aria-controls="${getContentTabPanelId(MyStreamWaveTab.CONFIGURATION)}"]`
    );
    const panel = contentRef.current?.querySelector<HTMLElement>(
      `#${getContentTabPanelId(MyStreamWaveTab.CONFIGURATION)}`
    );
    // Routed rules render their content before the tab strip finishes loading.
    const target = isCompetitionPathname(pathname)
      ? panel
      : (Array.from(tabs ?? []).find(
          (tab) => tab.getClientRects().length > 0
        ) ?? panel);
    if (target && consumeSubmissionRulesFocus(waveId)) {
      target.focus();
    }
  }, [
    activeContentTab,
    consumeSubmissionRulesFocus,
    isApp,
    loadedWaveId,
    pathname,
    waveId,
  ]);

  const chatSubmitDropAction = useMemo<ChatSubmitDropAction>(
    () => ({
      isVisible: showChatSubmitDropAction,
      canOpen: canOpenChatSubmitDrop,
      label: chatSubmitDropLabels.label,
      compactLabel: chatSubmitDropLabels.compactLabel,
      restrictionMessage: chatSubmitDropRestrictionMessage,
      accessWave: submissionWave ?? wave,
      onViewRules:
        isApp || availableTabs.includes(MyStreamWaveTab.CONFIGURATION)
          ? viewSubmissionRules
          : undefined,
      onOpen: () => openChatSubmitDrop(null),
      onOpenWithCurationUrl: openChatSubmitDrop,
    }),
    [
      availableTabs,
      canOpenChatSubmitDrop,
      chatSubmitDropLabels.compactLabel,
      chatSubmitDropLabels.label,
      chatSubmitDropRestrictionMessage,
      isApp,
      viewSubmissionRules,
      submissionWave,
      wave,
      openChatSubmitDrop,
      showChatSubmitDropAction,
    ]
  );

  const headerWaveDropAction = useMemo<HeaderWaveDropAction | null>(() => {
    if (
      !isApp ||
      !loadedWaveId ||
      editingDropId !== null ||
      (activeContentTab !== MyStreamWaveTab.CHAT && !isMemesLegacySubmission) ||
      activeCurationId !== null ||
      (!isMemesLegacySubmission && !chatSubmitDropAction.isVisible)
    ) {
      return null;
    }

    if (isMemesLegacySubmission) {
      return {
        waveId: loadedWaveId,
        canOpen: memesHeaderDropActionState.canOpen,
        label: memesHeaderDropActionState.label,
        compactLabel: memesHeaderDropActionState.compactLabel,
        submissionEndTime: participationEndTime,
        restrictionMessage: memesHeaderDropActionState.restrictionMessage,
        restrictionKind: memesHeaderDropActionState.restrictionKind,
        onOpen: openAppMemesSubmit,
      };
    }

    return {
      waveId: loadedWaveId,
      canOpen: chatSubmitDropAction.canOpen,
      label: chatSubmitDropAction.label,
      compactLabel: chatSubmitDropAction.compactLabel,
      restrictionMessage: chatSubmitDropAction.restrictionMessage,
      accessWave: chatSubmitDropAction.accessWave,
      onViewRules: chatSubmitDropAction.onViewRules,
      onOpen: chatSubmitDropAction.onOpen,
    };
  }, [
    activeContentTab,
    activeCurationId,
    chatSubmitDropAction,
    editingDropId,
    isApp,
    isMemesLegacySubmission,
    loadedWaveId,
    memesHeaderDropActionState,
    participationEndTime,
    openAppMemesSubmit,
  ]);

  useEffect(() => {
    setWaveDropAction(headerWaveDropAction);
    return () => setWaveDropAction(null);
  }, [headerWaveDropAction, setWaveDropAction]);

  const onSelectCuration = (curationId: string | null) => {
    const params = new URLSearchParams(searchParams.toString() || "");

    if (curationId) {
      cancelPendingCompetitionTab?.();
      params.set("curation", curationId);
    } else {
      params.delete("curation");
    }

    const nextQuery = params.toString();
    const basePath =
      isCompetitionPathname(pathname) && curationId
        ? getWavePathRoute(waveId)
        : pathname;
    const nextUrl = nextQuery ? `${basePath}?${nextQuery}` : basePath;
    const currentQuery = searchParams.toString();
    const currentUrl = currentQuery ? `${pathname}?${currentQuery}` : pathname;
    if (nextUrl === currentUrl) {
      return;
    }

    router.replace(nextUrl, { scroll: false });
  };

  // Early return if no wave data - all hooks must be called before this
  if (!wave) {
    const pending = (
      <MyStreamWavePending
        waveId={waveId}
        isError={isError && !isFetching}
        onRetry={() => void refetch()}
      >
        {isCompetitionPathname(pathname) ? competitionContent : undefined}
      </MyStreamWavePending>
    );
    return pathname.startsWith("/waves/") &&
      isChainId(waveId) &&
      !isCompetitionPathname(pathname) ? (
      <CompletedWaveNotice
        key={waveId}
        waveId={waveId.toLowerCase()}
        chainId={waveId.toLowerCase()}
        missing
        fallback={pending}
        refresh={refetch}
      />
    ) : (
      pending
    );
  }

  const activeChatSubmitDropState: ChatSubmitDropState | null =
    chatSubmitDropState?.waveId === wave.id &&
    chatSubmitDropState.submissionExperience === submissionExperience &&
    chatSubmitDropState.isApprovalVotingControlsLocked ===
      isApprovalVotingControlsLocked
      ? {
          submissionExperience: chatSubmitDropState.submissionExperience,
          initialCurationUrl: chatSubmitDropState.initialCurationUrl,
        }
      : null;
  const isAppMemesSubmitModalOpen =
    appMemesSubmitWaveId === wave.id &&
    isMemesLegacySubmission &&
    !isApprovalVotingControlsLocked;
  // Create component instances with wave-specific props and stable measurements
  const components: Record<MyStreamWaveTab, React.ReactNode> = {
    [MyStreamWaveTab.COMPETITIONS]: competitionContent ?? (
      <CompetitionHub waveId={wave.id} embedded />
    ),
    [MyStreamWaveTab.CHAT]: (
      <WaveChatWithUnread
        wave={submissionWave ?? wave}
        viewMode={showGalleryToggle ? viewMode : "chat"}
        unreadMetadataPending={isFetching && !isFetchedAfterMount}
        onDropClick={onDropClick}
        chatSubmitDrop={activeChatSubmitDropState}
        chatSubmitDropAction={chatSubmitDropAction}
        onCloseChatSubmitDrop={closeChatSubmitDrop}
      />
    ),
    [MyStreamWaveTab.LEADERBOARD]: (
      <MyStreamWaveLeaderboard
        key={wave.id}
        wave={wave}
        onDropClick={onDropClick}
      />
    ),
    [MyStreamWaveTab.SUBMISSIONS]: (
      <MyStreamWaveSubmissions wave={wave} onDropClick={onDropClick} />
    ),
    [MyStreamWaveTab.SALES]: <MyStreamWaveSales waveId={wave.id} />,
    [MyStreamWaveTab.WINNERS]: (
      <WaveWinners wave={wave} onDropClick={onDropClick} />
    ),
    [MyStreamWaveTab.OUTCOME]: outcomesVisible ? (
      <MyStreamWaveOutcome wave={wave} />
    ) : null,
    [MyStreamWaveTab.MY_VOTES]: (
      <MyStreamWaveMyVotes wave={wave} onDropClick={onDropClick} />
    ),
    [MyStreamWaveTab.POLLS]: (
      <MyStreamWavePolls wave={wave} onDropClick={onDropClick} />
    ),
    [MyStreamWaveTab.FAQ]: <MyStreamWaveFAQ wave={wave} />,
    [MyStreamWaveTab.CONFIGURATION]: (
      <div className="tw-h-full tw-min-h-0 tw-overflow-y-auto">
        <BrainRightSidebarConfiguration wave={wave} />
      </div>
    ),
    [MyStreamWaveTab.ABOUT]: <MyStreamWaveAbout wave={wave} />,
  };

  const isResolvingCompetitionTab =
    defaultNavigation.resolve &&
    waveCompetitionTabs[activeContentTab] !== undefined;
  const isFlatCompetitionView = flat && isCompetitionPathname(pathname);
  let activeTabContent = components[activeContentTab];
  if (pendingCompetitionTab !== undefined) {
    activeTabContent = <CompetitionLoading />;
  } else if (activeCurationId) {
    activeTabContent = (
      <MyStreamWaveCurationContent
        key={activeCurationId}
        wave={wave}
        curationId={activeCurationId}
        onDropClick={onDropClick}
      />
    );
  } else if (isFlatCompetitionView && competitionContent !== undefined) {
    activeTabContent = competitionContent;
  } else if (isResolvingCompetitionTab && !flat) {
    activeTabContent = (
      <DefaultCompetitionState selection={defaultNavigation.selection} />
    );
  }

  return (
    <WavesMoveScope wave={wave} waveId={wave.id}>
      <div
        ref={contentRef}
        className="tailwind-scope tw-relative tw-flex tw-h-full tw-min-h-0 tw-min-w-0 tw-flex-col"
        key={stableWaveKey}
        data-testid="wave-content"
      >
        <WaveChatTitle
          waveId={wave.id}
          waveName={wave.name}
          chatActive={activeTabContent === components[MyStreamWaveTab.CHAT]}
        />
        {competitionOnly ? (
          <div className="tw-shrink-0 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-bg-iron-950">
            <MyStreamWaveDesktopTabs
              wave={wave}
              activeTab={activeContentTab}
              setActiveTab={setActiveContentTab}
              activeCurationId={null}
              onSelectCuration={() => {}}
              showCreateActionsMenu={false}
              competitionOnly
            />
          </div>
        ) : (
          <MyStreamWaveTabs
            wave={submissionWave ?? wave}
            competitionSubmissionReady={Boolean(submissionTarget.wave)}
            viewMode={viewMode}
            onToggleViewMode={toggleViewMode}
            showGalleryToggle={showGalleryToggle}
            activeCurationId={activeCurationId}
            onSelectCuration={onSelectCuration}
            chatSubmitDropAction={chatSubmitDropAction}
          />
        )}

        {!isDm && (
          <div ref={noticeRef} className="tw-flow-root tw-shrink-0">
            {wave.chain_id && isChainId(wave.chain_id) && !isError && (
              <CompletedWaveNotice
                key={wave.id}
                waveId={wave.id}
                chainId={wave.chain_id.toLowerCase()}
                refresh={refetch}
              />
            )}
            <ChainCatchingUpNotice className="tw-mx-2 tw-my-2 tw-shrink-0 sm:tw-mx-4" />
            <WavesMoveNotice
              className="tw-mx-2 tw-my-2 tw-shrink-0 sm:tw-mx-4"
              wave={wave}
            />
          </div>
        )}

        {defaultNavigation.resolve &&
          !isResolvingCompetitionTab &&
          defaultNavigation.selection.isError && (
            <DefaultCompetitionState selection={defaultNavigation.selection} />
          )}

        <ViewsBelowNotice height={noticeHeight}>
          <div
            className="tw-relative tw-min-h-0 tw-min-w-0 tw-flex-grow tw-overflow-hidden focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-400"
            role={isApp && flat ? "region" : "tabpanel"}
            tabIndex={-1}
            aria-label={isApp && flat ? wave.name : undefined}
            id={
              activeCurationId && pendingCompetitionTab === undefined
                ? `my-stream-wave-tabpanel-curation-${activeCurationId}`
                : getContentTabPanelId(
                    pendingCompetitionTab ?? activeContentTab
                  )
            }
          >
            <WaveChatActivity
              active={activeTabContent === components[MyStreamWaveTab.CHAT]}
              chat={components[MyStreamWaveTab.CHAT]}
            >
              {activeTabContent}
            </WaveChatActivity>
          </div>
        </ViewsBelowNotice>
        <MemesArtSubmissionModal
          isOpen={isAppMemesSubmitModalOpen}
          wave={submissionWave ?? wave}
          onClose={closeAppMemesSubmit}
        />
      </div>
    </WavesMoveScope>
  );
};

export default MyStreamWaveContent;
