"use client";

import "@/i18n/namespaces/wave-drop-controls";
import { useAuth } from "@/components/auth/Auth";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import type { useEmoji } from "@/contexts/EmojiContext";
import { useMyStreamActions } from "@/contexts/wave/MyStreamContext";
import { useWaveEligibility } from "@/contexts/wave/WaveEligibilityContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropContextProfileContext } from "@/generated/models/ApiDropContextProfileContext";
import { ChatRestriction } from "@/hooks/useDropPriviledges";
import type { ApiDropReaction } from "@/generated/models/ApiDropReaction";
import { waveCountKey } from "@/components/waves/utils/waveCountKey";
import { recordReaction } from "@/helpers/reactions/reactionHistory";
import {
  beginDropReactionWrite,
  enqueueDropReactionRequest,
} from "@/helpers/reactions/dropReactionRequestQueue";
import { buildTooltipId } from "@/helpers/tooltip.helpers";
import { DropSize } from "@/helpers/waves/drop.helpers";
import {
  useCanonicalNotificationDropUpdate,
  useOptimisticNotificationDropReaction,
} from "@/hooks/drops/useOptimisticNotificationDropReaction";
import {
  getDropReactionAuthStateFingerprint,
  isDropReactionAuthRecoveryPending,
  useDropReactionAuthRecovery,
} from "@/hooks/drops/useDropReactionAuthRecovery";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useLongPressInteraction from "@/hooks/useLongPressInteraction";
import { sendDropReaction } from "@/services/api/signed-drop-writes";
import { isSignedWriteCancelled } from "@/lib/device-signing/signing-decision";
import { useDropReactionRecovery } from "@/hooks/drops/useDropReactionRecovery";
import { formatInteger, formatNumber } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import { useWebsocketStatus } from "@/services/websocket/useWebSocketMessage";
import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import Image from "next/image";
import Link from "next/link";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { Tooltip } from "react-tooltip";
import {
  cloneReactionEntries,
  applyProfileReactionToEntries,
  getReactionErrorMessage,
  getReactionCount,
  removeUserFromReactions,
  toProfileMin,
} from "./reaction-utils";
import {
  beginReactionMutation,
  deriveReactionAction,
  recordReactionOptimisticApplied,
  recordReactionRequestFailed,
  recordReactionRequestSent,
  recordReactionRequestSucceeded,
  recordReactionRollbackApplied,
} from "@/utils/monitoring/dropReactionMonitoring";
import {
  isExpectedWaveReactionDisabledError,
  isReactionRequestOutcomeUncertain,
} from "@/utils/monitoring/dropReactionErrorClassification";
import { getReactionClassNames } from "./WaveDropReactionStyles";

type OptimisticRollback = (() => void) | null;
type OwnedOptimisticRollback = {
  readonly mutationId: string;
  readonly rollback: () => void;
} | null;

const REACTION_TOOLTIP_Z_INDEX = 999;

const combineRollbacks = (
  rollbacks: readonly OptimisticRollback[]
): OptimisticRollback => {
  const activeRollbacks = rollbacks.filter(
    (rollback): rollback is () => void => rollback !== null
  );

  if (activeRollbacks.length === 0) {
    return null;
  }

  return () => {
    for (const rollback of activeRollbacks) {
      rollback();
    }
  };
};

const toOwnedRollback = (
  mutationId: string,
  rollback: OptimisticRollback
): OwnedOptimisticRollback =>
  rollback === null ? null : { mutationId, rollback };

const clearRollbackForMutation = (
  rollbackRef: React.RefObject<OwnedOptimisticRollback>,
  mutationId: string
): void => {
  if (rollbackRef.current?.mutationId === mutationId) {
    rollbackRef.current = null;
  }
};

const runRollbackForMutation = (
  rollbackRef: React.RefObject<OwnedOptimisticRollback>,
  mutationId: string
): boolean => {
  if (rollbackRef.current?.mutationId !== mutationId) {
    return false;
  }

  rollbackRef.current.rollback();
  rollbackRef.current = null;
  return true;
};

function ReactionProfiles({
  profiles,
  locale,
  hasMore,
}: {
  readonly profiles: ApiDropReaction["profiles"];
  readonly locale: MessageLocale;
  readonly hasMore: boolean;
}) {
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));
  const parts = new Intl.ListFormat(locale, {
    type: hasMore ? "unit" : "conjunction",
  }).formatToParts(byId.keys());

  return parts.map(({ type, value }) => {
    if (type === "literal") return value;
    const handle = byId.get(value)?.handle;
    if (!handle) return <span key={value}>{value}</span>;

    return (
      <Link
        key={value}
        href={`/${handle}`}
        className="tw-text-primary-300 tw-underline hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
        onClick={(e) => e.stopPropagation()}
      >
        {handle}
      </Link>
    );
  });
}

function ReactionTooltipContent({
  locale,
  displayProfiles,
  isDetailsLoading,
  moreCount,
  onMoreClick,
  total,
  formattedTotal,
}: {
  readonly locale: MessageLocale;
  readonly displayProfiles: ApiDropReaction["profiles"];
  readonly isDetailsLoading: boolean;
  readonly moreCount: number;
  readonly onMoreClick: (e: React.MouseEvent) => void;
  readonly total: number;
  readonly formattedTotal: string;
}) {
  if (displayProfiles.length === 0) {
    const key = isDetailsLoading
      ? "waves.dropControls.dropReactions.loadingReactionsStatus"
      : waveCountKey(locale, "waveDropControls.reactions.total", total);
    return (
      <span lang={getMessageLocale(locale, key)}>
        {t(locale, key, { count: formattedTotal })}
      </span>
    );
  }

  const key =
    moreCount > 0
      ? "waveDropControls.reactions.profilesWithMore"
      : "waveDropControls.reactions.profiles";
  const moreKey = waveCountKey(
    locale,
    "waveDropControls.reactions.more",
    moreCount
  );
  return (
    <span lang={getMessageLocale(locale, key)}>
      {tRich(locale, key, {
        profiles: (
          <ReactionProfiles
            key="profiles"
            locale={locale}
            profiles={displayProfiles}
            hasMore={moreCount > 0}
          />
        ),
        more: (
          <button
            key="more"
            type="button"
            lang={getMessageLocale(locale, moreKey)}
            aria-haspopup="dialog"
            onClick={onMoreClick}
            className="tw-min-h-6 tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0 tw-text-primary-300 tw-underline hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
          >
            {t(locale, moreKey, { count: formatInteger(locale, moreCount) })}
          </button>
        ),
      })}
    </span>
  );
}

function WaveDropReaction({
  drop,
  emojiMap,
  findNativeEmoji,
  reaction,
  onOpenDetailDialog,
  onTooltipOpenChange,
  isDetailsLoading,
  isTouchDevice,
}: {
  readonly drop: ApiDrop;
  readonly emojiMap: ReturnType<typeof useEmoji>["emojiMap"];
  readonly findNativeEmoji: ReturnType<typeof useEmoji>["findNativeEmoji"];
  readonly reaction: ApiDropReaction;
  readonly onOpenDetailDialog: (reactionKey: string) => void;
  readonly onTooltipOpenChange: (reactionKey: string, isOpen: boolean) => void;
  readonly isDetailsLoading: boolean;
  readonly isTouchDevice: boolean;
}) {
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const auth = useAuth();
  const { setToast, connectedProfile, activeProfileProxy } = auth;
  const { applyOptimisticDropUpdate } = useMyStreamActions();
  const { getEligibility, updateEligibility } = useWaveEligibility();
  const queryClient = useQueryClient();
  const websocketStatus = useWebsocketStatus();
  const locale = useBrowserLocale();
  const { isRecoveryPending, recoverFromUnauthorized } =
    useDropReactionAuthRecovery();
  const rollbackRef = useRef<OwnedOptimisticRollback>(null);
  const waveEligibility = getEligibility(drop.wave.id);
  const isEligibleToChat =
    waveEligibility?.authenticated_user_eligible_to_chat ??
    drop.wave.authenticated_user_eligible_to_chat;
  const isChatOnlyRestriction =
    isEligibleToChat === false &&
    (waveEligibility?.authenticated_user_chat_restriction ===
      ChatRestriction.SLOW_MODE ||
      waveEligibility?.authenticated_user_chat_restriction ===
        ChatRestriction.NO_PERMISSION);
  const canReact =
    !isRecoveryPending &&
    canReplyFromSession(auth) &&
    (isEligibleToChat !== false || isChatOnlyRestriction);
  const updateEligibilityAfterExpectedDisabledReaction = useCallback(
    (error: unknown, method: "DELETE" | "POST") => {
      if (
        !isExpectedWaveReactionDisabledError({
          dropId: drop.id,
          endpoint: `drops/${drop.id}/reaction`,
          error,
          method,
        })
      ) {
        return;
      }

      updateEligibility(drop.wave.id, {
        authenticated_user_eligible_to_chat: false,
        authenticated_user_chat_restriction: ChatRestriction.DISABLED,
      });
    },
    [drop.id, drop.wave.id, updateEligibility]
  );
  const applyOptimisticReactionToNotificationQueries =
    useOptimisticNotificationDropReaction({
      connectedProfile,
      contextProfileContext: drop.context_profile_context,
      dropId: drop.id,
    });
  const updateNotificationQueriesWithCanonicalDrop =
    useCanonicalNotificationDropUpdate({
      connectedProfile,
      dropId: drop.id,
    });

  const handleLongPressStart = useCallback(() => {
    onOpenDetailDialog(reaction.reaction);
  }, [onOpenDetailDialog, reaction.reaction]);

  const { longPressTriggered, touchHandlers } = useLongPressInteraction({
    hasTouchScreen: isTouchDevice,
    onInteractionStart: handleLongPressStart,
    longPressDuration: 400,
    // Allow the native click to fire on tap; we only need preventDefault when the long press actually triggers
    preventDefault: false,
  });

  const wrappedTouchHandlers = useMemo(
    () => ({
      onTouchStart: (e: React.TouchEvent) => {
        e.stopPropagation();
        touchHandlers.onTouchStart(e);
      },
      onTouchMove: (e: React.TouchEvent) => {
        e.stopPropagation();
        touchHandlers.onTouchMove(e);
      },
      onTouchEnd: (e: React.TouchEvent) => {
        e.stopPropagation();
        touchHandlers.onTouchEnd();
      },
      onTouchCancel: (e: React.TouchEvent) => {
        e.stopPropagation();
        touchHandlers.onTouchCancel();
      },
    }),
    [touchHandlers]
  );

  const [total, setTotal] = useState(() => getReactionCount(reaction));
  const [selected, setSelected] = useState(
    reaction.reaction === drop.context_profile_context?.reaction
  );
  const [animate, setAnimate] = useState(false);

  // Refs to track previous values for change detection
  const prevTotalRef = useRef(total);
  const prevContextReactionRef = useRef(drop.context_profile_context?.reaction);
  const prevProfilesRef = useRef(reaction.profiles);

  // Sync selected when context reaction changes from server
  useEffect(() => {
    if (
      drop.context_profile_context?.reaction === prevContextReactionRef.current
    ) {
      return;
    }

    prevContextReactionRef.current = drop.context_profile_context?.reaction;
    const isSelected =
      reaction.reaction === drop.context_profile_context?.reaction;
    const timeoutId = setTimeout(() => {
      setSelected((current) => (current === isSelected ? current : isSelected));
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [drop.context_profile_context?.reaction, reaction.reaction]);

  useEffect(() => {
    const nextTotal = getReactionCount(reaction);
    if (nextTotal === prevTotalRef.current) {
      return;
    }

    if (reaction.profiles !== prevProfilesRef.current) {
      prevProfilesRef.current = reaction.profiles;
    }

    const timeoutId = setTimeout(() => {
      setTotal((current) => (current === nextTotal ? current : nextTotal));
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [reaction]);

  // Trigger animation when total changes
  useEffect(() => {
    if (total === prevTotalRef.current) {
      return;
    }
    prevTotalRef.current = total;
    // Defer to avoid synchronous setState in effect
    const timeoutId = setTimeout(() => setAnimate(true), 0);
    return () => clearTimeout(timeoutId);
  }, [total]);

  useEffect(() => {
    if (!animate) return;
    const timeout = setTimeout(() => setAnimate(false), 100);
    return () => clearTimeout(timeout);
  }, [animate]);

  const emojiId = useMemo(
    () => reaction.reaction.replaceAll(":", ""),
    [reaction.reaction]
  );
  const tooltipId = buildTooltipId("reaction", drop.id, emojiId);

  const waveId = drop.wave.id;

  const { emojiNode, emojiNodeTooltip } = useMemo(() => {
    const custom = emojiMap
      .flatMap((cat) => cat.emojis)
      .find((e) => e.id === emojiId);

    const customSrc = custom?.skins[0]?.src;
    if (customSrc) {
      return {
        emojiNode: (
          <div className="tw-relative tw-size-4">
            <Image
              src={customSrc}
              alt={emojiId.replaceAll("_", " ")}
              fill
              sizes="16px"
              unoptimized
              className="tw-object-contain"
            />
          </div>
        ),
        emojiNodeTooltip: (
          <div className="tw-relative tw-size-8">
            <Image
              src={customSrc}
              alt={emojiId.replaceAll("_", " ")}
              fill
              sizes="32px"
              unoptimized
              className="tw-rounded-sm tw-object-contain"
            />
          </div>
        ),
      };
    }

    const native = findNativeEmoji(emojiId);
    if (native) {
      return {
        emojiNode: (
          <span className="tw-inline-flex tw-size-5 tw-items-center tw-justify-center tw-text-base tw-leading-none">
            {native.skins[0]?.native}
          </span>
        ),
        emojiNodeTooltip: (
          <span className="tw-inline-flex tw-size-8 tw-items-center tw-justify-center tw-text-2xl tw-leading-none">
            {native.skins[0]?.native}
          </span>
        ),
      };
    }

    return { emojiNode: null, emojiNodeTooltip: null };
  }, [emojiId, emojiMap, findNativeEmoji]);

  const applyOptimisticReactionChange = useCallback(
    (willSelect: boolean): OptimisticRollback => {
      if (!waveId) {
        return null;
      }

      const intendedReaction = willSelect ? reaction.reaction : null;
      const userProfileMin = toProfileMin(connectedProfile);

      const streamRollback =
        applyOptimisticDropUpdate({
          waveId,
          dropId: drop.id,
          update: (draft) => {
            if (draft.type !== DropSize.FULL) {
              return draft;
            }

            const reactions = cloneReactionEntries(draft.reactions);
            const userId = connectedProfile?.id ?? null;
            draft.reactions = userProfileMin
              ? applyProfileReactionToEntries({
                  entries: reactions,
                  nextReaction: intendedReaction,
                  previousReaction:
                    draft.context_profile_context?.reaction ??
                    drop.context_profile_context?.reaction ??
                    null,
                  profileMin: userProfileMin,
                })
              : removeUserFromReactions(reactions, userId);
            const existingContext: ApiDropContextProfileContext =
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
              ...existingContext,
              reaction: intendedReaction,
            };

            return draft;
          },
        })?.rollback ?? null;
      const notificationRollback =
        applyOptimisticReactionToNotificationQueries(intendedReaction);

      return combineRollbacks([streamRollback, notificationRollback]);
    },
    [
      applyOptimisticDropUpdate,
      applyOptimisticReactionToNotificationQueries,
      connectedProfile,
      drop.id,
      waveId,
      drop.context_profile_context,
      reaction.reaction,
    ]
  );

  const {
    captureOwner,
    isCurrentMutation,
    refreshAfterFailure,
    reconcileRequestFailure,
  } = useDropReactionRecovery({
    activeProfileProxy,
    applyOptimisticDropUpdate,
    connectedProfile,
    dropId: drop.id,
    queryClient,
    updateNotificationQueriesWithCanonicalDrop,
    waveId,
  });

  const handleClick = useCallback(async () => {
    if (
      !canReact ||
      longPressTriggered ||
      isDropReactionAuthRecoveryPending()
    ) {
      return;
    }

    const authStateFingerprint = getDropReactionAuthStateFingerprint();
    const owner = captureOwner(authStateFingerprint);
    const previousSelection = selected;
    const intendedReaction = selected ? null : reaction.reaction;
    const endpoint = `drops/${drop.id}/reaction`;
    const method = selected ? "DELETE" : "POST";

    const mutation = beginReactionMutation({
      isCurrentOwner: owner.isCurrent,
      dropId: drop.id,
      waveId,
      source: "chip",
      action: deriveReactionAction(
        drop.context_profile_context?.reaction ?? null,
        intendedReaction
      ),
      previousReaction: drop.context_profile_context?.reaction ?? null,
      intendedReaction,
      optimisticReaction: intendedReaction,
      profileId: connectedProfile?.id ?? null,
      websocketStatus,
    });
    const isCurrent = () => isCurrentMutation(mutation, owner.isCurrent);

    setSelected((s) => !s);
    setTotal((n) => Math.max(0, n + (selected ? -1 : 1)));

    rollbackRef.current = toOwnedRollback(
      mutation.mutationId,
      applyOptimisticReactionChange(!selected)
    );
    recordReactionOptimisticApplied(mutation);

    if (!selected) {
      void recordReaction(reaction.reaction);
    }

    const handleUncertainOutcome = async () => {
      const reconciliation = await reconcileRequestFailure(
        mutation,
        intendedReaction,
        isCurrent
      );
      if (!isCurrent()) return;
      clearRollbackForMutation(rollbackRef, mutation.mutationId);
      if (owner.isMounted() && reconciliation.drop) {
        setSelected(
          reconciliation.drop.context_profile_context?.reaction ===
            reaction.reaction
        );
        const canonicalReaction = reconciliation.drop.reactions.find(
          (entry) => entry.reaction === reaction.reaction
        );
        setTotal(canonicalReaction ? getReactionCount(canonicalReaction) : 0);
      }
      if (reconciliation.outcome === "unconfirmed" && owner.isVisible()) {
        setToast({
          title: t(locale, "drops.reactions.unconfirmed"),
          type: "warning",
          autoClose: 8_000,
        });
      }
    };

    const handleFailure = async (error: unknown) => {
      const result = recordReactionRequestFailed(mutation, error);
      if (!result.isLatestMutation || !isCurrent()) {
        clearRollbackForMutation(rollbackRef, mutation.mutationId);
        return;
      }

      if (isReactionRequestOutcomeUncertain(error)) {
        await handleUncertainOutcome();
        return;
      }

      const authRecovery = recoverFromUnauthorized(error, authStateFingerprint);

      updateEligibilityAfterExpectedDisabledReaction(error, method);

      const msg = getReactionErrorMessage(
        error,
        selected ? "Error removing reaction" : "Error adding reaction",
        locale
      );
      // A reaction cancelled at the signing prompt was never sent: roll back
      // without reporting a failure.
      if (owner.isVisible() && !isSignedWriteCancelled(error)) {
        setToast({ message: msg, type: "error" });
      }
      if (owner.isMounted()) {
        setSelected(previousSelection);
        setTotal((n) => Math.max(0, n + (selected ? 1 : -1)));
      }
      if (runRollbackForMutation(rollbackRef, mutation.mutationId)) {
        recordReactionRollbackApplied(mutation);
      }
      await refreshAfterFailure(isCurrent);
      await authRecovery;
    };

    const finishWrite = beginDropReactionWrite(drop.id);
    try {
      await enqueueDropReactionRequest(drop.id, async (signal) => {
        if (!owner.isCurrent()) return;
        recordReactionRequestSent(mutation, { endpoint, method });
        await sendDropReaction(
          { dropId: drop.id, waveId, reaction: intendedReaction },
          { errorMode: "structured", signal }
        );
      });
      const result = recordReactionRequestSucceeded(mutation);
      if (result.isLatestMutation && isCurrent()) {
        clearRollbackForMutation(rollbackRef, mutation.mutationId);
      }
    } catch (error) {
      await handleFailure(error);
    } finally {
      finishWrite();
    }
  }, [
    applyOptimisticReactionChange,
    canReact,
    connectedProfile?.id,
    drop.id,
    drop.context_profile_context?.reaction,
    longPressTriggered,
    locale,
    reaction.reaction,
    recoverFromUnauthorized,
    captureOwner,
    isCurrentMutation,
    refreshAfterFailure,
    reconcileRequestFailure,
    selected,
    setToast,
    updateEligibilityAfterExpectedDisabledReaction,
    waveId,
    websocketStatus,
  ]);

  const tooltipProfiles = useMemo(() => {
    const displayProfiles = reaction.profiles.slice(0, 3);
    const moreCount = total > 3 ? total - 3 : 0;
    return { displayProfiles, moreCount };
  }, [reaction.profiles, total]);

  const handleTooltipOpenChange = useCallback(
    (isOpen: boolean) => onTooltipOpenChange(reaction.reaction, isOpen),
    [onTooltipOpenChange, reaction.reaction]
  );

  const showTooltip =
    Boolean(emojiNode) && total !== 0 && !isTouchDevice && hydrated;

  // Hiding or unmounting a chip can remove its tooltip without a close event.
  useEffect(
    () => () => handleTooltipOpenChange(false),
    [handleTooltipOpenChange, showTooltip]
  );

  const handleMoreClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onOpenDetailDialog(reaction.reaction);
    },
    [onOpenDetailDialog, reaction.reaction]
  );

  const { animationStyle, bgStyle, borderStyle, hoverStyle } =
    getReactionClassNames({ animate, canReact, selected });
  if (!emojiNode || total === 0) return null;
  const formattedTotal = formatNumber(locale, total, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
  const tooltipContent = (
    <ReactionTooltipContent
      locale={locale}
      formattedTotal={formattedTotal}
      displayProfiles={tooltipProfiles.displayProfiles}
      isDetailsLoading={isDetailsLoading}
      moreCount={tooltipProfiles.moreCount}
      onMoreClick={handleMoreClick}
      total={total}
    />
  );

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={!canReact}
        aria-disabled={!canReact}
        aria-pressed={selected}
        aria-keyshortcuts={canReact ? "ArrowDown" : undefined}
        onKeyDown={(event) => {
          if (
            event.key !== "ArrowDown" ||
            !canReact ||
            event.ctrlKey ||
            event.altKey ||
            event.metaKey ||
            event.shiftKey
          )
            return;
          event.stopPropagation();
          event.preventDefault();
          onOpenDetailDialog(reaction.reaction);
        }}
        {...(!isTouchDevice && { "data-tooltip-id": tooltipId })}
        data-text-selection-exclude="true"
        className={clsx(
          "tw-mt-1 tw-inline-flex tw-items-center tw-gap-x-2 tw-rounded-lg tw-border tw-border-solid tw-px-2 tw-py-1 tw-shadow-sm focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300",
          canReact ? "hover:tw-text-iron-100" : "tw-cursor-default",
          borderStyle,
          bgStyle,
          hoverStyle
        )}
        {...wrappedTouchHandlers}
      >
        <div className="tw-flex tw-h-full tw-items-center tw-gap-x-1">
          <div className="tw-flex tw-size-5 tw-flex-shrink-0 tw-items-center tw-justify-center">
            {emojiNode}
          </div>
          <span
            className={clsx(
              "tw-min-w-[2ch] tw-text-xs tw-font-normal tw-leading-none",
              selected && "tw-underline tw-underline-offset-2",
              animationStyle
            )}
          >
            {formattedTotal}
          </span>
        </div>
      </button>
      {showTooltip &&
        createPortal(
          <Tooltip
            id={tooltipId}
            setIsOpen={handleTooltipOpenChange}
            delayShow={250}
            place="bottom"
            positionStrategy="fixed"
            opacity={1}
            clickable
            globalCloseEvents={{ escape: true }}
            style={{
              maxWidth: "calc(100vw - 2rem)",
              backgroundColor: "#37373E",
              color: "white",
              zIndex: REACTION_TOOLTIP_Z_INDEX,
            }}
          >
            <div
              lang={locale}
              className="tw-[overflow-wrap:anywhere] tw-flex tw-items-center tw-gap-2 tw-whitespace-normal"
            >
              {emojiNodeTooltip}
              {tooltipContent}
            </div>
          </Tooltip>,
          document.body
        )}
    </>
  );
}

export default WaveDropReaction;
