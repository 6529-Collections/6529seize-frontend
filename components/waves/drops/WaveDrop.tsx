"use client";

import { useCompactMode } from "@/contexts/CompactModeContext";
import { useAuth } from "@/components/auth/Auth";
import { useWaveEligibility } from "@/contexts/wave/WaveEligibilityContext";
import {
  canReplyFromSession,
  isDropReplyEligible,
} from "@/helpers/waves/drop-reply-eligibility";
import { useSwipeToReply } from "@/hooks/useSwipeToReply";
import { cancelHorizontalSwipe } from "@/hooks/useHorizontalSwipe";
import { useEditingDrop } from "@/contexts/EditingDropContext";
import type { ApiDropGroupMention } from "@/generated/models/ApiDropGroupMention";
import type { ApiDropMentionedUser } from "@/generated/models/ApiDropMentionedUser";
import type { ApiMentionedWave } from "@/generated/models/ApiMentionedWave";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { buildDropUpdateRequest } from "@/helpers/waves/drop-update.helpers";
import { useDropUpdateMutation } from "@/hooks/drops/useDropUpdateMutation";
import useDropActionInteractionMode from "@/hooks/useDropActionInteractionMode";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import useIsMdViewportOrUnknown from "@/hooks/useIsMdViewportOrUnknown";
import useLongPressClickSuppression from "@/hooks/useLongPressClickSuppression";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { DropLocation, hasDropFooter } from "./drop.types";
import type { BoostAnimationState } from "./DropBoostAnimation";
import DropBoostAnimation from "./DropBoostAnimation";
import WaveDropActions from "./WaveDropActions";
import { getWaveDropActionPresentation } from "./WaveDropActionPresentation";
import WaveDropMetadata from "./WaveDropMetadata";
import {
  useWaveDropMobileMenu,
  withWaveDropMobileMenuProvider,
} from "./WaveDropMobileMenuContext";
import { useWaveDropMobileMenuController } from "./useWaveDropMobileMenuController";
import WaveDropRatings from "./WaveDropRatings";
import WaveDropReactions from "./WaveDropReactions";
import {
  GROUPED_TIMESTAMP_SWIPE_ACTIVATION_PX,
  GROUPED_TIMESTAMP_SWIPE_AXIS_RATIO,
  type TimestampSwipeStart,
  clampGroupedTimestampSwipeOffset,
  clearLongPressTimeout,
  getAuthorHeader,
  getContentBlock,
  getGroupedTimestampActionStyle,
  getGroupedTimestampContentClass,
  getGroupedTimestampContentStyle,
  getGroupingClass,
  getContentOffsetClass,
  getDropClasses,
  getPointerId,
  getPointerType,
  getWaveDropOuterClass,
  handleTouchEndInternal,
  handleTouchMoveInternal,
  handleTouchStartInternal,
  isInteractiveSwipeTarget,
  isPrimaryPointerButton,
  releasePointerCapture,
  setPointerCapture,
  shouldDisplayReplyHeader,
  shouldGroupCurrentDrop,
  shouldOffsetFooterRow,
  shouldShowAuthorInfo,
  shouldShowGroupedDropTimestamp,
} from "./WaveDrop.helpers";
import type { WaveDropProps } from "./WaveDrop.types";
import { ModerationRejectedDeliveryStatus } from "./ModerationRejectedDeliveryStatus";
import { useWaveDropModerationPresentation } from "./useWaveDropModerationPresentation";
import { isDropAuthorSigned } from "./signature/dropAuthorSigned";
import GroupedDropTimestamp from "./GroupedDropTimestamp";
import ShareDropSelectOverlay from "./share-image/ShareDropSelectOverlay";
import { useShareDropsSelection } from "./share-image/ShareDropsSelectionContext";
import DropMenuFocusButton from "./DropMenuFocusButton";
import { SwipeReplyHint } from "./SwipeReplyHint";

const WaveDropInner = ({
  drop,
  previousDrop,
  nextDrop,
  showWaveInfo,
  activeDrop,
  location,
  dropViewDropId,
  onReply,
  onReplyClick,
  onQuoteClick,
  onDropContentClick,
  showReplyAndQuote,
  wrapContentOnly,
  footer,
  identityMode = "default",
  timestampLayout = "inline",
  showInteractions = true,
  showStandaloneActionsButton = false,
  standaloneQuickRemoveCuration = null,
  inlineAuthorOnDesktop = false,
  mediaImageScale,
  fullWidthMedia = false,
  fullWidthLinkPreviews = false,
  embedPath,
  quotePath,
  embedDepth,
  maxEmbedDepth,
  signatureGroup,
}: WaveDropProps) => {
  const [activePartIndex, setActivePartIndex] = useState<number>(0);
  const [isSlideUp, setIsSlideUp] = useState(false);
  const [longPressTriggered, setLongPressTriggered] = useState(false);
  const [activeLinkCardActionIds, setActiveLinkCardActionIds] = useState<
    string[]
  >([]);
  const [timestampSwipeOffset, setTimestampSwipeOffset] = useState(0);
  const [isTimestampSwipeDragging, setIsTimestampSwipeDragging] =
    useState(false);
  const [boostAnimation, setBoostAnimation] =
    useState<BoostAnimationState | null>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const { editingDropId, setEditingDropId, finishEditingDrop } =
    useEditingDrop();
  const auth = useAuth();
  const hasReplySession = Boolean(canReplyFromSession(auth));
  const isEditing = editingDropId === drop.id;
  const longPressTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartPosition = useRef<{ x: number; y: number } | null>(null);
  const timestampSwipeStartRef = useRef<TimestampSwipeStart | null>(null);
  const {
    markNextClickForSuppression,
    releaseSuppressionAfterTouchEnd,
    clearSuppression,
    handleClickCapture,
  } = useLongPressClickSuppression();
  const dropUpdateMutation = useDropUpdateMutation();
  const isActiveDrop = activeDrop?.drop.id === drop.id;
  const isStorm = drop.parts.length > 1;
  const isDrop = drop.drop_type === ApiDropType.Participatory;
  const { isModerationRejected, effectiveShowInteractions } =
    useWaveDropModerationPresentation(drop, showInteractions);

  const shouldGroupWithPreviousDrop = shouldGroupCurrentDrop({
    isDrop,
    drop,
    otherDrop: previousDrop,
  });

  const shouldGroupWithNextDrop = shouldGroupCurrentDrop({
    isDrop,
    drop,
    otherDrop: nextDrop,
  });

  const { canUseDesktopHoverActions, canUseTouchActionSheet } =
    useDropActionInteractionMode();
  const isMobileLayoutViewport = useIsMobileLayoutViewport();
  const isMdViewport = useIsMdViewportOrUnknown();
  const mobileMenu = useWaveDropMobileMenu();
  const allowLongPress = effectiveShowInteractions && canUseTouchActionSheet;
  // Pointer-driven row hover: some browsers (capability-lying convertibles)
  // never activate CSS :hover although mouse pointer events flow, leaving the
  // group-hover action reveal invisible. Track the cursor with pointer events
  // instead; CSS :hover stays as the no-JS fallback. pointerover/out (with a
  // containment check) rather than enter/leave so child crossings are cheap
  // no-op state writes and jsdom can exercise the path.
  const [isRowPointerHovered, setIsRowPointerHovered] = useState(false);
  const handleRowPointerOver = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (getPointerType(event) === "mouse" && canUseDesktopHoverActions) {
        setIsRowPointerHovered(true);
      }
    },
    [canUseDesktopHoverActions]
  );
  const handleRowPointerOut = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (
        getPointerType(event) === "mouse" &&
        !(
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        )
      ) {
        setIsRowPointerHovered(false);
      }
    },
    []
  );
  const compact = useCompactMode();
  const hasActiveLinkCardActions = activeLinkCardActionIds.length > 0;

  const isProfileView = location === DropLocation.PROFILE;
  const showAuthorInfo = shouldShowAuthorInfo({
    identityMode,
    shouldGroupWithPreviousDrop,
    isProfileView,
  });
  // Boolean() hands React Compiler a primitive. A plain helper result may
  // alias showAuthorInfo, which later helpers receive, and the touch/pointer
  // callbacks below depend on this value, so the compiler would otherwise
  // skip memoizing this whole component.
  const showGroupedTimestamp = Boolean(
    shouldShowGroupedDropTimestamp({
      shouldGroupWithPreviousDrop,
      showAuthorInfo,
      identityMode,
      isProfileView,
      location,
    })
  );
  const { getEligibility } = useWaveEligibility();
  const canSwipeReply =
    canUseTouchActionSheet &&
    location === DropLocation.WAVE &&
    effectiveShowInteractions &&
    showReplyAndQuote &&
    !isEditing &&
    !drop.id.startsWith("temp-") &&
    hasReplySession &&
    isDropReplyEligible(drop, getEligibility(drop.wave.id));
  const { contentRef: swipeContentRef, onTouchStart: startReplySwipe } =
    useSwipeToReply({
      rootRef: dropRef,
      scope: drop.id,
      enabled:
        canUseTouchActionSheet &&
        !isEditing &&
        (canSwipeReply || showGroupedTimestamp),
      canReply: canSwipeReply,
      onReply: () => handleOnReply(),
      onStart: () => {
        clearLongPressTimeout({ longPressTimeoutRef });
        setLongPressTriggered(false);
        setIsSlideUp(false);
      },
    });
  const {
    canUseMobileActionsSheet,
    showActionsButton,
    showActionsButtonOnMobile,
    desktopActions,
  } = getWaveDropActionPresentation({
    drop,
    showStandaloneActionsButton,
    standaloneQuickRemoveCuration,
    showInteractions: effectiveShowInteractions,
    showReplyAndQuote,
    isMobileLayoutViewport,
    canUseTouchActionSheet,
    isEditing,
    identityMode,
  });
  const groupingClass = getGroupingClass({
    isProfileView,
    shouldGroupWithPreviousDrop,
    shouldGroupWithNextDrop,
  });
  const replyTo = drop.reply_to;

  const shouldShowReplyHeader = shouldDisplayReplyHeader({
    replyTo,
    dropViewDropId,
    shouldGroupWithPreviousDrop,
    previousDrop,
  });

  const resetTimestampSwipe = useCallback(() => {
    timestampSwipeStartRef.current = null;
    setTimestampSwipeOffset(0);
    setIsTimestampSwipeDragging(false);
  }, []);

  const handleLongPress = useCallback(() => {
    if (!allowLongPress || isEditing) return;
    cancelHorizontalSwipe();
    markNextClickForSuppression();
    // Cancel any active edit mode first
    if (editingDropId) {
      setEditingDropId(null);
    }
    setLongPressTriggered(true);
    setIsSlideUp(true);
  }, [
    allowLongPress,
    isEditing,
    editingDropId,
    setEditingDropId,
    markNextClickForSuppression,
  ]);

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      handleTouchStartInternal({
        allowLongPress,
        isEditing,
        event: e,
        touchStartPosition,
        longPressTimeoutRef,
        onLongPress: handleLongPress,
      });

      startReplySwipe(e);
    },
    [allowLongPress, handleLongPress, isEditing, startReplySwipe]
  );

  const handleTouchEnd = useCallback(() => {
    handleTouchEndInternal({ longPressTimeoutRef, touchStartPosition });
    resetTimestampSwipe();
    releaseSuppressionAfterTouchEnd();
  }, [releaseSuppressionAfterTouchEnd, resetTimestampSwipe]);

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      handleTouchMoveInternal({
        allowLongPress,
        event: e,
        touchStartPosition,
        longPressTimeoutRef,
      });
    },
    [allowLongPress]
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const pointerType = getPointerType(event);
      if (
        // Pointer-driven timestamp swipe only belongs to touch-sheet mode
        // (e.g. pen on a touch-first device). On desktop it would hijack
        // drag-to-select — the timestamp reveals on hover there instead.
        !canUseTouchActionSheet ||
        pointerType === "touch" ||
        !isPrimaryPointerButton(event) ||
        !showGroupedTimestamp ||
        isEditing ||
        isInteractiveSwipeTarget(event.target)
      ) {
        return;
      }

      timestampSwipeStartRef.current = {
        x: event.clientX,
        y: event.clientY,
        pointerId: getPointerId(event),
      };
      setTimestampSwipeOffset(0);
      setIsTimestampSwipeDragging(false);
    },
    [canUseTouchActionSheet, isEditing, showGroupedTimestamp]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const swipeStart = timestampSwipeStartRef.current;
      const pointerId = getPointerId(event);
      if (
        swipeStart?.pointerId !== pointerId ||
        getPointerType(event) === "touch" ||
        !showGroupedTimestamp ||
        isEditing
      ) {
        return;
      }

      const swipeDeltaX = swipeStart.x - event.clientX;
      const deltaY = Math.abs(event.clientY - swipeStart.y);
      const isActivatedSwipe =
        swipeDeltaX > GROUPED_TIMESTAMP_SWIPE_ACTIVATION_PX &&
        swipeDeltaX > deltaY * GROUPED_TIMESTAMP_SWIPE_AXIS_RATIO;

      if (!isActivatedSwipe && !isTimestampSwipeDragging) {
        return;
      }

      if (swipeDeltaX <= 0 || deltaY > swipeDeltaX) {
        resetTimestampSwipe();
        releasePointerCapture(event, swipeStart.pointerId);
        return;
      }

      const nextOffset = clampGroupedTimestampSwipeOffset(swipeDeltaX);
      if (nextOffset <= 0) {
        return;
      }

      setPointerCapture(event, pointerId);

      markNextClickForSuppression();
      setIsTimestampSwipeDragging(true);
      setTimestampSwipeOffset(nextOffset);

      if (event.cancelable) {
        event.preventDefault();
      }
    },
    [
      isEditing,
      isTimestampSwipeDragging,
      markNextClickForSuppression,
      resetTimestampSwipe,
      showGroupedTimestamp,
    ]
  );

  const handlePointerEnd = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const swipeStart = timestampSwipeStartRef.current;
      releasePointerCapture(event, swipeStart?.pointerId);
      resetTimestampSwipe();
    },
    [resetTimestampSwipe]
  );

  const handleOnReply = useCallback(() => {
    if (!hasReplySession || !showReplyAndQuote || drop.id.startsWith("temp-")) {
      return;
    }
    // Cancel any active edit mode first
    if (editingDropId) {
      setEditingDropId(null);
    }
    mobileMenu?.close();
    setIsSlideUp(false);
    onReply({ drop, partId: drop.parts[activePartIndex]!.part_id });
  }, [
    onReply,
    drop,
    activePartIndex,
    hasReplySession,
    showReplyAndQuote,
    editingDropId,
    setEditingDropId,
    mobileMenu,
  ]);

  const handleOnAddReaction = useCallback(() => {
    // Cancel any active edit mode first
    if (editingDropId) {
      setEditingDropId(null);
    }
    mobileMenu?.close();
    setIsSlideUp(false);
  }, [editingDropId, setEditingDropId, mobileMenu]);

  const handleOpenTouchActions = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      setLongPressTriggered(false);
      setIsSlideUp(true);
    },
    []
  );

  const authorHeader = getAuthorHeader({
    showAuthorInfo,
    identityMode,
    drop,
    // Profile views show a header on every post; each keeps its own seal.
    signatureGroup: isProfileView ? undefined : signatureGroup,
    showWaveInfo,
    isStorm,
    activePartIndex,
    showActionsButton,
    showActionsButtonOnMobile,
    desktopActions,
    handleOpenTouchActions,
    timestampLayout,
  });

  const handleOnEdit = useCallback(() => {
    if (!hasReplySession) return;
    mobileMenu?.close();
    setIsSlideUp(false); // Close mobile menu when entering edit mode
    setEditingDropId(drop.id);
  }, [hasReplySession, setEditingDropId, drop.id, mobileMenu]);

  const handleEditSave = useCallback(
    (
      newContent: string,
      mentions?: ApiDropMentionedUser[],
      _mentionedGroups?: ApiDropGroupMention[],
      mentionedWaves?: ApiMentionedWave[]
    ) => {
      if (!hasReplySession) return;
      const updateRequest = buildDropUpdateRequest({
        drop,
        activePartIndex,
        newContent,
        mentions,
        mentionedWaves,
      });

      dropUpdateMutation.mutate({
        dropId: drop.id,
        request: updateRequest,
        currentDrop: drop,
        onSaved: finishEditingDrop,
      });
    },
    [
      hasReplySession,
      drop,
      activePartIndex,
      dropUpdateMutation,
      finishEditingDrop,
    ]
  );

  // A fast rejection can skip the pending render. Restore focus on the
  // actual failure, but leave it alone if the user moved to another control.
  useEffect(() => {
    if (!dropUpdateMutation.error || !isEditing) return;
    const edit =
      dropRef.current?.querySelector<HTMLElement>("[data-editor-mode]");
    const textbox = edit?.querySelector<HTMLElement>('[role="textbox"]');
    if (!edit || !textbox) return;

    const restoreFocus = () => {
      if (
        // WebKit can focus the containing scroller when Save is clicked.
        document.activeElement?.contains(edit) ||
        edit.contains(document.activeElement)
      ) {
        textbox.focus();
      }
    };
    if (textbox.isContentEditable) {
      restoreFocus();
      return;
    }

    // Lexical restores contentEditable in a separate render after a save.
    const observer = new MutationObserver(() => {
      if (!textbox.isContentEditable) return;
      observer.disconnect();
      restoreFocus();
    });
    observer.observe(textbox, { attributeFilter: ["contenteditable"] });
    return () => observer.disconnect();
  }, [dropUpdateMutation.error, isEditing]);

  const handleEditCancel = useCallback(() => {
    setEditingDropId(null);
  }, [setEditingDropId]);

  const handleBoostAnimationComplete = useCallback(() => {
    setBoostAnimation(null);
  }, []);

  const handleLinkCardActionsActiveChange = useCallback(
    (actionId: string, active: boolean) => {
      setActiveLinkCardActionIds((current) => {
        const hasActionId = current.includes(actionId);
        if (active) {
          return hasActionId ? current : [...current, actionId];
        }

        return hasActionId
          ? current.filter((item) => item !== actionId)
          : current;
      });
    },
    []
  );

  // Handler for mobile menu boost animation
  const handleMobileBoostAnimation = useCallback(() => {
    if (!dropRef.current) return;

    const rect = dropRef.current.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    const isBoosted = drop.context_profile_context?.boosted ?? false;

    setBoostAnimation({
      id: `${drop.id}-${Date.now()}`,
      x,
      y,
      type: isBoosted ? "unboost" : "boost",
    });
  }, [drop.id, drop.context_profile_context?.boosted]);

  useEffect(() => {
    return () => {
      clearLongPressTimeout({ longPressTimeoutRef });
    };
  }, []);

  useEffect(() => {
    if (canUseMobileActionsSheet && !isEditing) {
      return;
    }

    clearLongPressTimeout({ longPressTimeoutRef });
    touchStartPosition.current = null;
    resetTimestampSwipe();
    setIsSlideUp(false);
    setLongPressTriggered(false);
    mobileMenu?.close();
    clearSuppression();
  }, [
    canUseMobileActionsSheet,
    isEditing,
    clearSuppression,
    mobileMenu,
    resetTimestampSwipe,
  ]);

  useEffect(() => {
    if (showGroupedTimestamp) {
      return;
    }

    resetTimestampSwipe();
  }, [resetTimestampSwipe, showGroupedTimestamp]);

  // Derive effective menu state - menu can't be open while editing
  const effectiveIsSlideUp =
    isSlideUp && !isEditing && canUseMobileActionsSheet;

  useWaveDropMobileMenuController({
    drop,
    enabled: effectiveShowInteractions,
    isOpen: effectiveIsSlideUp,
    longPressTriggered,
    showReplyAndQuote,
    onOpenChange: setIsSlideUp,
    onReply: handleOnReply,
    onAddReaction: handleOnAddReaction,
    onEdit: handleOnEdit,
    onBoostAnimation: handleMobileBoostAnimation,
    showOnlyQuickRemove: showStandaloneActionsButton,
    standaloneQuickRemoveCuration,
  });

  const isChoosingSharePosts = useShareDropsSelection()?.isSelecting ?? false;
  const hasHeaderTrigger = showAuthorInfo && showActionsButton;
  const needsKeyboardMenu =
    allowLongPress &&
    !isChoosingSharePosts &&
    !isEditing &&
    !showStandaloneActionsButton &&
    !drop.id.startsWith("temp-") &&
    !(hasHeaderTrigger && (showActionsButtonOnMobile || isMdViewport));
  const dropClasses = `${getDropClasses(
    isActiveDrop,
    groupingClass,
    location,
    drop.rank,
    isDrop,
    isModerationRejected
  )}${isChoosingSharePosts ? " tw-relative" : ""}`;

  const contentBlock = getContentBlock({
    shouldShowReplyHeader,
    onReplyClick,
    replyTo,
    drop,
    showAuthorInfo,
    authorHeader,
    showStormPartIndicator:
      showAuthorInfo &&
      isStorm &&
      timestampLayout === "stacked-compact" &&
      identityMode === "default",
    shouldGroupWithPreviousDrop,
    isProfileView,
    activePartIndex,
    setActivePartIndex,
    handleLongPress,
    onDropContentClick,
    onQuoteClick,
    setLongPressTriggered,
    isEditing,
    isSaving: dropUpdateMutation.isPending,
    handleEditSave,
    handleEditCancel,
    allowLongPress,
    handleLinkCardActionsActiveChange,
    inlineAuthorOnDesktop,
    isMdViewport,
    mediaImageScale,
    fullWidthMedia,
    fullWidthLinkPreviews,
    embedPath,
    quotePath,
    embedDepth,
    maxEmbedDepth,
    isLocallyFailed: isModerationRejected,
  });

  const contentOffsetClass = inlineAuthorOnDesktop
    ? ""
    : getContentOffsetClass(compact);
  const moderationRejectedStatus = isModerationRejected && (
    <ModerationRejectedDeliveryStatus contentOffsetClass={contentOffsetClass} />
  );
  const reactionsRow = !isModerationRejected &&
    (drop.metadata.length > 0 || effectiveShowInteractions) && (
      <div
        className={`tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 md:tw-mx-2 ${contentOffsetClass}`}
      >
        {drop.metadata.length > 0 && (
          <WaveDropMetadata metadata={drop.metadata} />
        )}
        {effectiveShowInteractions && !!drop.raters_count && (
          <WaveDropRatings drop={drop} />
        )}
        {effectiveShowInteractions && <WaveDropReactions drop={drop} />}
      </div>
    );
  const shouldOffsetFooter = shouldOffsetFooterRow({
    inlineAuthorOnDesktop,
    showAuthorInfo,
    shouldGroupWithPreviousDrop,
    isProfileView,
  });
  const footerOffsetClass = shouldOffsetFooter ? contentOffsetClass : "";
  const footerRow = !isModerationRejected && hasDropFooter(footer) && (
    <div className={`tw-mt-2 md:tw-mx-2 ${footerOffsetClass}`}>{footer}</div>
  );
  const outerClass = getWaveDropOuterClass({
    isDrop,
    location,
    isProfileView,
  });
  const swipeableContentClass = getGroupedTimestampContentClass(
    showGroupedTimestamp,
    isTimestampSwipeDragging
  );
  const swipeableContentStyle = getGroupedTimestampContentStyle(
    timestampSwipeOffset,
    canUseTouchActionSheet
  );

  return (
    <div className={outerClass}>
      <div
        ref={dropRef}
        className={dropClasses}
        data-reply-enabled={canSwipeReply || undefined}
        data-wave-drop-id={drop.stableHash}
        data-serial-no={drop.serial_no}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onTouchMove={handleTouchMove}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerOver={handleRowPointerOver}
        onPointerOut={handleRowPointerOut}
        onClickCapture={handleClickCapture}
      >
        {isChoosingSharePosts && <ShareDropSelectOverlay drop={drop} />}
        {needsKeyboardMenu && (
          <DropMenuFocusButton
            hasTabletTrigger={hasHeaderTrigger}
            timestamp={showGroupedTimestamp ? drop.created_at : undefined}
            onOpen={handleOpenTouchActions}
          />
        )}
        {canSwipeReply && <SwipeReplyHint />}
        {showGroupedTimestamp && (
          <GroupedDropTimestamp
            swipeOffset={timestampSwipeOffset}
            timestamp={drop.created_at}
            variant={canUseTouchActionSheet ? "swipe" : "hover"}
            forceVisible={isRowPointerHovered}
            signedDrop={isDropAuthorSigned(drop) ? drop : undefined}
          />
        )}
        <div
          ref={swipeContentRef}
          className={swipeableContentClass}
          data-testid={
            showGroupedTimestamp ? "grouped-drop-swipeable-content" : undefined
          }
          style={swipeableContentStyle}
        >
          {wrapContentOnly ? wrapContentOnly(contentBlock) : contentBlock}
          {moderationRejectedStatus}
          {canUseDesktopHoverActions &&
            !isChoosingSharePosts &&
            effectiveShowInteractions &&
            showReplyAndQuote &&
            !showStandaloneActionsButton &&
            !isEditing && (
              <WaveDropActions
                drop={drop}
                activePartIndex={activePartIndex}
                onReply={handleOnReply}
                onEdit={handleOnEdit}
                suppressed={hasActiveLinkCardActions}
                forceVisible={isRowPointerHovered}
                style={getGroupedTimestampActionStyle(timestampSwipeOffset)}
              />
            )}
          {reactionsRow}
          {footerRow}
        </div>
        <DropBoostAnimation
          animation={boostAnimation}
          onComplete={handleBoostAnimationComplete}
        />
      </div>
    </div>
  );
};

const WaveDrop = withWaveDropMobileMenuProvider(WaveDropInner);

export default memo(WaveDrop);
