"use client";

import { useAuth } from "@/components/auth/Auth";
import CreateDirectMessageModal from "@/components/waves/create-dm/CreateDirectMessageModal";
import { useWaveDropsScrollControlsVisible } from "@/components/waves/drops/WaveDropsScrollControlsVisibility";
import {
  isAnyDockInsideRightEdgeClearance,
  useWaveComposerDockElements,
} from "@/components/waves/WaveComposerDockVisibility";
import { SIDEBAR_MOBILE_BREAKPOINT } from "@/constants/sidebar";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { NEW_MESSAGE_ROUTE } from "@/helpers/navigation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { t } from "@/i18n/messages";
import {
  useDmUnreadConversation,
  useDmUnreadSummary,
} from "@/services/dm-unread/DmUnreadStateProvider";
import { ChatBubbleLeftRightIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import {
  Suspense,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useDebouncedCallback } from "use-debounce";
import { QuickDmChat } from "./QuickDmChat";
import { QuickDmListPanel } from "./QuickDmListPanel";
import { QuickDmLoadingRows } from "./QuickDmPanelPieces";
import {
  CLOSED_STATE,
  isQuickDmLauncherCoveringInteractiveElement,
  isQuickDmState,
  LIST_STATE,
  QUICK_DM_STORAGE_KEY,
  readStoredState,
  storeState,
} from "./QuickDirectMessagesUtils";
import type { QuickDmState } from "./QuickDirectMessagesUtils";

const QUICK_DM_BASE_POSITION_CLASS =
  "tailwind-scope tw-fixed tw-right-6 tw-z-[70]";
const QUICK_DM_PANEL_POSITION_CLASS = `${QUICK_DM_BASE_POSITION_CLASS} tw-bottom-24 xl:tw-bottom-6`;
// Inline wave sidebar width (22rem) plus the existing right inset (1.5rem).
const QUICK_DM_LAUNCHER_BASE_POSITION_CLASS = `${QUICK_DM_BASE_POSITION_CLASS} tw-transition-[bottom] tw-duration-200 tw-ease-out motion-reduce:tw-transition-none xl:[body:has([data-testid=brain-right-sidebar-slot][data-state=open])_&]:tw-right-[23.5rem]`;
const QUICK_DM_LAUNCHER_RESTING_POSITION_CLASS = "tw-bottom-24 xl:tw-bottom-6";
const QUICK_DM_LAUNCHER_LIFTED_POSITION_CLASS = "tw-bottom-32 xl:tw-bottom-32";
// Right inset (tw-right-6) + launcher diameter (tw-size-14) + breathing room.
// When a bottom-docked wave composer extends into that strip, any fixed
// bottom-right spot would cover its Post button or the newest drop's hover
// actions and swallow pointer clicks, so the launcher yields instead.
const QUICK_DM_LAUNCHER_CLEARANCE_PX = 88;
// Pointer-inert but still keyboard/screen-reader reachable: tabbing to the
// suppressed launcher reveals it (at the lifted offset, clear of the
// composer's Post button) so quick DMs never lose their entry point.
const QUICK_DM_LAUNCHER_SUPPRESSED_CLASS =
  "tw-pointer-events-none tw-opacity-0 focus-within:tw-pointer-events-auto focus-within:tw-opacity-100";

const getDesktopViewportSnapshot = (): boolean => {
  if (typeof window === "undefined") {
    return false;
  }

  return window.matchMedia(`(min-width: ${SIDEBAR_MOBILE_BREAKPOINT}px)`)
    .matches;
};

const subscribeDesktopViewport = (onStoreChange: () => void): (() => void) => {
  if (typeof globalThis.window === "undefined") {
    return () => undefined;
  }

  const mediaQuery = globalThis.window.matchMedia(
    `(min-width: ${SIDEBAR_MOBILE_BREAKPOINT}px)`
  );

  mediaQuery.addEventListener("change", onStoreChange);
  return () => mediaQuery.removeEventListener("change", onStoreChange);
};

const useIsQuickDmDesktop = (): boolean => {
  const { isApp, isMobileDevice } = useDeviceInfo();
  const isDesktopViewport = useSyncExternalStore(
    subscribeDesktopViewport,
    getDesktopViewportSnapshot,
    () => false
  );

  return !isApp && !isMobileDevice && isDesktopViewport;
};

const hasUnreadOutsideChat = (
  state: QuickDmState,
  totalUnreadCount: number,
  currentConversationUnreadCount: number
): boolean =>
  state.view === "chat" &&
  state.waveId !== null &&
  totalUnreadCount - currentConversationUnreadCount > 0;

const useIsQuickDmLauncherCoveringInteractive = ({
  isEnabled,
  launcherButtonRef,
}: {
  readonly isEnabled: boolean;
  readonly launcherButtonRef: RefObject<HTMLButtonElement | null>;
}): boolean => {
  const [isCoveringInteractive, setIsCoveringInteractive] = useState(false);
  const measureOverlap = useCallback(() => {
    const launcher = launcherButtonRef.current;
    setIsCoveringInteractive(
      launcher !== null && isQuickDmLauncherCoveringInteractiveElement(launcher)
    );
  }, [launcherButtonRef]);
  const debouncedMeasureOverlap = useDebouncedCallback(measureOverlap, 100);

  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    const frame = globalThis.window.requestAnimationFrame(measureOverlap);
    const observer = new MutationObserver(debouncedMeasureOverlap);
    observer.observe(globalThis.document.body, {
      childList: true,
      subtree: true,
    });
    globalThis.document.addEventListener(
      "scroll",
      debouncedMeasureOverlap,
      true
    );
    globalThis.window.addEventListener("resize", debouncedMeasureOverlap);

    return () => {
      globalThis.window.cancelAnimationFrame(frame);
      observer.disconnect();
      globalThis.document.removeEventListener(
        "scroll",
        debouncedMeasureOverlap,
        true
      );
      globalThis.window.removeEventListener("resize", debouncedMeasureOverlap);
      debouncedMeasureOverlap.cancel();
    };
  }, [debouncedMeasureOverlap, isEnabled, measureOverlap]);

  return isCoveringInteractive;
};

export default function QuickDirectMessages() {
  const router = useRouter();
  const { connectedProfile, showWaves } = useAuth();
  const isDesktop = useIsQuickDmDesktop();
  const locale = useBrowserLocale();
  const { directMessages, registerWave, requestDirectMessagesList } =
    useMyStream();
  const shouldLiftLauncher = useWaveDropsScrollControlsVisible();
  const dockedComposers = useWaveComposerDockElements();
  const [isLauncherZoneCovered, setIsLauncherZoneCovered] = useState(false);
  const [state, setState] = useState<QuickDmState>(() => readStoredState());
  const [isCreateDirectMessageOpen, setIsCreateDirectMessageOpen] =
    useState(false);
  const { totalUnreadMessages } = useDmUnreadSummary();
  const currentConversationUnread = useDmUnreadConversation(state.waveId ?? "");
  const launcherButtonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const restoreFocusElementRef = useRef<HTMLElement | null>(null);

  const waves = directMessages.list;
  const isVisible = Boolean(isDesktop && connectedProfile?.handle && showWaves);
  const isPanelOpen = isVisible && state.view !== "closed";
  const isLauncherCoveringInteractive = useIsQuickDmLauncherCoveringInteractive(
    {
      isEnabled: isVisible && state.view === "closed",
      launcherButtonRef,
    }
  );
  const selectedWave = useMemo(
    () => waves.find((wave) => wave.id === state.waveId) ?? null,
    [state.waveId, waves]
  );
  const shouldShowChat =
    state.view === "chat" &&
    state.waveId !== null &&
    (directMessages.isFetching || selectedWave !== null);
  const totalUnreadCount = totalUnreadMessages;
  const hasUnread = totalUnreadCount > 0;
  const displayUnreadCount =
    totalUnreadCount > 99 ? "99+" : `${totalUnreadCount}`;
  const hasUnreadOutsideCurrentChat = hasUnreadOutsideChat(
    state,
    totalUnreadCount,
    currentConversationUnread?.unread_count ?? 0
  );

  // The closed launcher's badge uses the DM unread summary, so the DM list
  // loads only while the panel is open. A layout effect enables it before the
  // panel paints, so the first frame shows loading rather than the empty state.
  useLayoutEffect(() => {
    if (!isPanelOpen) {
      return;
    }

    return requestDirectMessagesList();
  }, [isPanelOpen, requestDirectMessagesList]);

  const measureLauncherZone = useCallback(() => {
    if (typeof globalThis.window === "undefined") {
      return;
    }

    setIsLauncherZoneCovered(
      isAnyDockInsideRightEdgeClearance(
        dockedComposers,
        QUICK_DM_LAUNCHER_CLEARANCE_PX
      )
    );
  }, [dockedComposers]);
  const debouncedMeasureLauncherZone = useDebouncedCallback(
    measureLauncherZone,
    100
  );
  useEffect(() => {
    // Hidden instances (mobile, logged out, waves disabled) render nothing,
    // so they skip measuring and never attach observers.
    if (!isVisible) {
      return;
    }

    // Immediate measurement so dock changes take effect without a flash;
    // resize streams below go through the debounced path.
    measureLauncherZone();
    if (dockedComposers.length === 0) {
      return;
    }

    // Width changes (sidebar toggles, layout shifts) re-run the measurement;
    // viewport resizes are caught by the window listener.
    const observer = new ResizeObserver(debouncedMeasureLauncherZone);
    dockedComposers.forEach((composer) => observer.observe(composer));
    globalThis.window.addEventListener("resize", debouncedMeasureLauncherZone);

    return () => {
      observer.disconnect();
      globalThis.window.removeEventListener(
        "resize",
        debouncedMeasureLauncherZone
      );
      debouncedMeasureLauncherZone.cancel();
    };
  }, [
    dockedComposers,
    isVisible,
    measureLauncherZone,
    debouncedMeasureLauncherZone,
  ]);

  const setAndStoreState = useCallback((nextState: QuickDmState) => {
    setState(nextState);
    storeState(nextState);
  }, []);

  const restoreLauncherFocus = useCallback(() => {
    if (typeof globalThis.window === "undefined") {
      return;
    }

    globalThis.window.requestAnimationFrame(() => {
      const focusTarget =
        restoreFocusElementRef.current?.isConnected === true
          ? restoreFocusElementRef.current
          : launcherButtonRef.current;
      focusTarget?.focus();
    });
  }, []);

  const openList = useCallback(() => {
    if (state.view === "closed") {
      restoreFocusElementRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : launcherButtonRef.current;
    }
    setAndStoreState(LIST_STATE);
  }, [setAndStoreState, state.view]);

  const close = useCallback(() => {
    setAndStoreState(CLOSED_STATE);
    restoreLauncherFocus();
  }, [restoreLauncherFocus, setAndStoreState]);

  const openChat = useCallback(
    (waveId: string) => {
      registerWave(waveId, true);
      setAndStoreState({ view: "chat", waveId });
    },
    [registerWave, setAndStoreState]
  );

  const openAll = useCallback(() => {
    setAndStoreState(CLOSED_STATE);
  }, [setAndStoreState]);

  const openCreateDirectMessage = useCallback(() => {
    if (isE2eeEnabled()) {
      setAndStoreState(CLOSED_STATE);
      router.push(NEW_MESSAGE_ROUTE);
      return;
    }
    restoreFocusElementRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : panelRef.current;
    setIsCreateDirectMessageOpen(true);
  }, [router, setAndStoreState]);

  const closeCreateDirectMessage = useCallback(() => {
    setIsCreateDirectMessageOpen(false);
    restoreLauncherFocus();
  }, [restoreLauncherFocus]);

  const handleCreateDirectMessageSuccess = useCallback(() => {
    setIsCreateDirectMessageOpen(false);
    setAndStoreState(CLOSED_STATE);
    restoreLauncherFocus();
  }, [restoreLauncherFocus, setAndStoreState]);

  useEffect(() => {
    if (!isVisible || typeof globalThis.window === "undefined") {
      return;
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== QUICK_DM_STORAGE_KEY || !event.newValue) {
        return;
      }

      try {
        const parsed = JSON.parse(event.newValue) as unknown;
        if (isQuickDmState(parsed)) {
          setState(parsed);
        }
      } catch {
        setState(CLOSED_STATE);
      }
    };

    globalThis.window.addEventListener("storage", handleStorage);
    return () =>
      globalThis.window.removeEventListener("storage", handleStorage);
  }, [isVisible]);

  useEffect(() => {
    if (!isVisible || state.view === "closed") {
      return;
    }

    const frame = globalThis.window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) {
        return;
      }

      if (panel.contains(document.activeElement)) {
        return;
      }

      const focusTarget =
        panel.querySelector<HTMLElement>(
          'button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])'
        ) ?? panel;
      focusTarget.focus();
    });

    return () => globalThis.window.cancelAnimationFrame(frame);
  }, [isVisible, state.view, state.waveId]);

  if (!isVisible) {
    return null;
  }

  const createDirectMessageModal = connectedProfile ? (
    <CreateDirectMessageModal
      isOpen={isCreateDirectMessageOpen}
      onClose={closeCreateDirectMessage}
      onSuccess={handleCreateDirectMessageSuccess}
      profile={connectedProfile}
    />
  ) : null;
  const createDirectMessageAction = connectedProfile
    ? openCreateDirectMessage
    : undefined;

  if (state.view === "closed") {
    // While the launcher zone is covered it reveals at the lifted offset on
    // focus, clear of the docked composer's Post button.
    const launcherOffsetClassName =
      shouldLiftLauncher ||
      isLauncherZoneCovered ||
      isLauncherCoveringInteractive
        ? QUICK_DM_LAUNCHER_LIFTED_POSITION_CLASS
        : QUICK_DM_LAUNCHER_RESTING_POSITION_CLASS;
    const launcherSuppressionClassName = isLauncherZoneCovered
      ? QUICK_DM_LAUNCHER_SUPPRESSED_CLASS
      : "";
    const launcherPositionClassName = `${QUICK_DM_LAUNCHER_BASE_POSITION_CLASS} ${launcherOffsetClassName}${
      launcherSuppressionClassName ? ` ${launcherSuppressionClassName}` : ""
    }`;

    return (
      <>
        <div className={launcherPositionClassName}>
          <button
            ref={launcherButtonRef}
            type="button"
            onClick={openList}
            aria-label={
              hasUnread
                ? t(locale, "quickDm.openButtonUnreadAriaLabel", {
                    count: displayUnreadCount,
                  })
                : t(locale, "quickDm.openButtonAriaLabel")
            }
            title={t(locale, "quickDm.openButtonTitle")}
            className="tw-relative tw-flex tw-size-14 tw-appearance-none tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-iron-900 tw-p-0 tw-text-iron-200 tw-shadow-[0_18px_50px_rgba(0,0,0,0.48)] tw-ring-1 tw-ring-white/15 tw-transition tw-duration-200 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 active:tw-scale-95 desktop-hover:hover:tw-scale-105 desktop-hover:hover:tw-bg-iron-800 desktop-hover:hover:tw-text-white motion-reduce:tw-transform-none motion-reduce:tw-transition-none"
          >
            <ChatBubbleLeftRightIcon className="tw-size-6" aria-hidden="true" />
            {hasUnread && (
              <span className="tw-absolute tw-end-[-2px] tw-top-[-2px] tw-flex tw-h-5 tw-min-w-5 tw-items-center tw-justify-center tw-rounded-full tw-bg-red tw-px-1.5 tw-text-[11px] tw-font-semibold tw-text-white tw-ring-2 tw-ring-black">
                <bdi dir="ltr">{displayUnreadCount}</bdi>
              </span>
            )}
          </button>
        </div>
        {createDirectMessageModal}
      </>
    );
  }

  return (
    <>
      <aside
        ref={panelRef}
        role="dialog"
        tabIndex={-1}
        className={QUICK_DM_PANEL_POSITION_CLASS}
        aria-label={t(locale, "quickDm.regionAriaLabel")}
        onKeyDown={(event) => {
          if (event.key !== "Escape") {
            return;
          }

          event.stopPropagation();
          close();
        }}
      >
        {shouldShowChat && state.waveId ? (
          <Suspense fallback={<QuickDmLoadingRows locale={locale} />}>
            <QuickDmChat
              waveId={state.waveId}
              hasUnreadOutsideCurrentChat={hasUnreadOutsideCurrentChat}
              listWave={selectedWave}
              locale={locale}
              onBack={openList}
              onClose={close}
              onOpenAll={openAll}
            />
          </Suspense>
        ) : (
          <QuickDmListPanel
            waves={waves}
            isFetching={directMessages.isFetching}
            isFetchingNextPage={directMessages.isFetchingNextPage}
            hasNextPage={directMessages.hasNextPage}
            locale={locale}
            onClose={close}
            onCreateDirectMessage={createDirectMessageAction}
            onFetchNextPage={directMessages.fetchNextPage}
            onOpenChat={openChat}
            onRegisterWave={registerWave}
          />
        )}
      </aside>
      {createDirectMessageModal}
    </>
  );
}
