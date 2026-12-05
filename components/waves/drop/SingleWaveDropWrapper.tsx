"use client";
import useDialogKeyboard from "@/hooks/useDialogKeyboard";

import IconButton from "@/components/utils/button/IconButton";

import { CompactModeProvider } from "@/contexts/CompactModeContext";
import videoFrameStyles from "@/components/drops/view/item/content/media/SeizeVideoFrame.module.css";
import clsx from "clsx";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useHorizontalSwipe } from "@/hooks/useHorizontalSwipe";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { Capacitor } from "@capacitor/core";
import {
  Dialog,
  DialogPanel,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import { markDropOpenReady } from "@/utils/monitoring/dropOpenTiming";
import {
  ArrowLeftIcon,
  ChatBubbleLeftRightIcon,
} from "@heroicons/react/24/outline";
import React, {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import SingleWaveDropShare from "./SingleWaveDropShare";
import { SingleWaveDropChat } from "./SingleWaveDropChat";
import {
  SINGLE_DROP_CLOSE_BUTTON_CLASSES,
  SINGLE_DROP_CLOSE_ICON_CLASSES,
  SINGLE_DROP_CLOSE_LABEL_CLASSES,
} from "./singleWaveDropCloseStyles";

interface SingleWaveDropWrapperProps {
  readonly drop: ApiDrop;
  readonly wave: ApiWave;
  readonly children: React.ReactNode;
  readonly onClose: () => void;
  readonly winningThreshold?: number | null | undefined;
  readonly winningThresholdMinDurationMs?: number | null | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
}

const mobileChatPanelStyle: React.CSSProperties = {
  bottom: "var(--native-keyboard-inset-bottom, 0px)",
  transition:
    "bottom var(--native-keyboard-layout-transition-duration, 0ms) var(--native-keyboard-layout-transition-easing, ease-out)",
};
const CHAT_SWIPE_EDGE_WIDTH = 32;
const CHAT_SWIPE_OFFSET = "--drop-chat-swipe-x";
const CHAT_SWIPING_ATTRIBUTE = "data-swiping";

export const SingleWaveDropWrapper: React.FC<SingleWaveDropWrapperProps> = ({
  drop,
  wave,
  children,
  onClose,
  winningThreshold = null,
  winningThresholdMinDurationMs = null,
  isVotingClosed = false,
  isVotingControlsLocked = false,
}) => {
  const locale = useBrowserLocale();
  const [isChatOpen, setIsChatOpen] = useState(false);
  const isCompactLayout = useIsMobileLayoutViewport();
  const keyboardViewportRef = useDialogKeyboard(isChatOpen && isCompactLayout);
  const readyKeyRef = useRef<string | null>(null);
  const chatDialogRef = useRef<HTMLDivElement>(null);
  const chatPanelRef = useRef<HTMLDivElement>(null);
  const chatBackdropRef = useRef<HTMLDivElement>(null);
  const chatPanelWidth = useRef(0);
  const chatExit = useRef<Animation | null>(null);

  const toggleChat = useCallback(() => {
    chatPanelRef.current?.style.removeProperty(CHAT_SWIPE_OFFSET);
    chatBackdropRef.current?.style.removeProperty("opacity");
    setIsChatOpen((prev) => !prev);
  }, []);

  const dismissChat = useCallback((velocity: number) => {
    if (chatExit.current) return;
    const panel = chatPanelRef.current;
    if (
      !panel ||
      Capacitor.getPlatform() !== "ios" ||
      panel.hasAttribute("data-transition") ||
      typeof panel.animate !== "function" ||
      globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      panel?.removeAttribute(CHAT_SWIPING_ATTRIBUTE);
      setIsChatOpen(false);
      return;
    }

    const width = panel.clientWidth;
    const offset = Number.parseFloat(
      panel.style.getPropertyValue(CHAT_SWIPE_OFFSET)
    );
    const start = Math.min(width, Math.max(0, offset || 0));
    const duration = Math.min(
      180,
      Math.max(60, (width - start) / Math.max(1, velocity / 1000))
    );
    const options: KeyframeAnimationOptions = {
      duration,
      easing: "ease-out",
      fill: "both",
    };
    const backdrop = chatBackdropRef.current;

    // Keep the dialog mounted until the panel and its backdrop have finished moving.
    panel.setAttribute(CHAT_SWIPING_ATTRIBUTE, "");
    const exit = panel.animate(
      [
        { transform: `translate3d(${start}px, 0, 0)` },
        { transform: `translate3d(${width}px, 0, 0)` },
      ],
      options
    );
    const fade = backdrop?.animate([{ opacity: 1 }, { opacity: 0 }], options);
    panel.style.setProperty(CHAT_SWIPE_OFFSET, "100%");
    if (backdrop) backdrop.style.opacity = "0";
    chatExit.current = exit;

    const finish = () => {
      fade?.cancel();
      if (chatExit.current !== exit) return;
      chatExit.current = null;
      exit.cancel();
      panel.removeAttribute(CHAT_SWIPING_ATTRIBUTE);
      setIsChatOpen(false);
    };
    void exit.finished.then(finish, finish);
  }, []);

  const closeChat = useCallback(() => dismissChat(0), [dismissChat]);

  useLayoutEffect(
    () => () => {
      const exit = chatExit.current;
      if (!exit) return;
      chatExit.current = null;
      exit.cancel();
      const panel = chatPanelRef.current;
      panel?.style.removeProperty(CHAT_SWIPE_OFFSET);
      panel?.removeAttribute(CHAT_SWIPING_ATTRIBUTE);
      chatBackdropRef.current?.style.removeProperty("opacity");
    },
    [drop.id, isChatOpen, isCompactLayout]
  );

  const startChatSwipe = useHorizontalSwipe(
    {
      enabled: isChatOpen && isCompactLayout,
      direction: 1,
      threshold: () => chatPanelWidth.current / 2,
      intentRatio: 1.2,
      flick: true,
      velocityWindowMs: 120,
      allowReverse: true,
      priorityLeftEdgeWidth: CHAT_SWIPE_EDGE_WIDTH,
      onStart: () => {
        const panel = chatPanelRef.current;
        if (!panel) return;
        chatPanelWidth.current = panel.clientWidth;
        panel.setAttribute(CHAT_SWIPING_ATTRIBUTE, "");
      },
      onMove: (distance) => {
        if (chatExit.current) return;
        const offset = Math.min(chatPanelWidth.current, Math.max(0, distance));
        chatPanelRef.current?.style.setProperty(
          CHAT_SWIPE_OFFSET,
          `${offset}px`
        );
      },
      onEnd: (committed, _distance, velocity) => {
        const panel = chatPanelRef.current;
        if (!panel || chatExit.current) return;
        if (committed) {
          dismissChat(velocity);
          return;
        }
        panel.removeAttribute(CHAT_SWIPING_ATTRIBUTE);
        if (isChatOpen && isCompactLayout)
          panel.style.removeProperty(CHAT_SWIPE_OFFSET);
      },
    },
    drop.id
  );

  const handleChatTouchStart = (
    event: React.TouchEvent<HTMLDivElement>,
    zone: "edge" | "content"
  ) => {
    const startsAtEdge =
      (event.touches[0]?.clientX ?? Infinity) <= CHAT_SWIPE_EDGE_WIDTH;
    if (
      startsAtEdge === (zone === "edge") &&
      Capacitor.getPlatform() === "ios" &&
      !chatExit.current &&
      !event.currentTarget.hasAttribute("data-transition")
    ) {
      startChatSwipe(event);
    }
  };
  useAndroidBackLayer(isChatOpen && isCompactLayout, chatDialogRef, closeChat);

  useEffect(() => {
    globalThis.window.addEventListener("single-drop:close-chat", closeChat);
    return () =>
      globalThis.window.removeEventListener(
        "single-drop:close-chat",
        closeChat
      );
  }, [closeChat]);

  useEffect(() => {
    if (!isChatOpen || !isCompactLayout) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isChatOpen, isCompactLayout]);

  useEffect(() => {
    const readyKey = `${drop.id}:${wave.id}`;
    if (readyKeyRef.current === readyKey) return;
    readyKeyRef.current = readyKey;
    markDropOpenReady({ dropId: drop.id, waveId: wave.id });
  }, [drop.id, wave.id]);

  return (
    <div
      data-video-viewport
      className={clsx(
        videoFrameStyles["viewport"],
        "tw-flex tw-h-full tw-w-full tw-flex-col tw-overflow-hidden tw-overscroll-none tw-bg-iron-950 [--video-bottom-reserve:env(safe-area-inset-bottom,0px)] [--video-header-reserve:calc(env(safe-area-inset-top,0px)+4rem)] lg:tw-flex-row"
      )}
    >
      <div className="@container tw-relative tw-h-full tw-flex-1 tw-overflow-hidden">
        <header
          data-single-drop-header
          className="tw-absolute tw-inset-x-0 tw-top-0 tw-z-30 tw-bg-iron-950/55 tw-bg-gradient-to-b tw-from-iron-950/75 tw-via-iron-950/55 tw-to-iron-950/10 tw-px-4 tw-pb-2 tw-pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] tw-backdrop-blur-sm sm:tw-px-6 lg:tw-px-8"
        >
          <div className="tw-flex tw-w-full tw-items-center tw-justify-between">
            <div className="tw-flex tw-items-center tw-gap-6">
              <button
                type="button"
                aria-label={t(locale, "singleDrop.closeLabel")}
                onClick={onClose}
                className={SINGLE_DROP_CLOSE_BUTTON_CLASSES}
              >
                <ArrowLeftIcon className={SINGLE_DROP_CLOSE_ICON_CLASSES} />
                <span className={SINGLE_DROP_CLOSE_LABEL_CLASSES}>
                  {t(locale, "singleDrop.close")}
                </span>
              </button>
            </div>

            <div className="tw-flex tw-items-center tw-gap-2">
              <SingleWaveDropShare key={drop.id} drop={drop} wave={wave} />
              <button
                type="button"
                onClick={toggleChat}
                aria-label={t(
                  locale,
                  isChatOpen ? "singleDrop.hideChat" : "singleDrop.showChat"
                )}
                aria-expanded={isChatOpen}
                className={`tw-flex tw-h-11 tw-w-11 tw-flex-shrink-0 tw-items-center tw-justify-center tw-gap-2 tw-rounded-full tw-border tw-border-solid tw-px-3 tw-text-sm tw-font-medium tw-backdrop-blur-md tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 motion-reduce:tw-transition-none sm:tw-h-auto sm:tw-w-auto sm:tw-rounded-lg sm:tw-py-2 ${
                  isChatOpen
                    ? "tw-border-iron-700 tw-bg-iron-800 tw-text-iron-100 desktop-hover:hover:tw-bg-iron-700"
                    : "tw-border-iron-700 tw-bg-iron-950 tw-text-iron-300 desktop-hover:hover:tw-bg-iron-800 desktop-hover:hover:tw-text-iron-200"
                }`}
              >
                <ChatBubbleLeftRightIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 sm:tw-h-4 sm:tw-w-4" />
                <span className="tw-hidden sm:tw-inline">
                  {t(
                    locale,
                    isChatOpen ? "singleDrop.hideChat" : "singleDrop.showChat"
                  )}
                </span>
              </button>
            </div>
          </div>
        </header>

        <div
          data-single-drop-scroll
          className="tw-[scrollbar-gutter:stable] tw-h-full tw-overflow-y-auto tw-overscroll-contain tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 desktop-hover:hover:tw-scrollbar-thumb-iron-300"
        >
          <div
            className="tw-h-[var(--video-header-reserve)] tw-shrink-0"
            aria-hidden="true"
          />
          {children}
          <div
            className="tw-h-[env(safe-area-inset-bottom,0px)] tw-shrink-0"
            aria-hidden="true"
          />
        </div>
      </div>

      <CompactModeProvider compact={true}>
        <div
          className={`tw-hidden tw-h-full tw-flex-col tw-bg-black tw-transition-[width,border-color] tw-duration-300 tw-ease-in-out motion-reduce:tw-transition-none lg:tw-flex ${
            isChatOpen
              ? "tw-w-[400px] tw-border-y-0 tw-border-l tw-border-r-0 tw-border-solid tw-border-white/10"
              : "tw-w-0 tw-overflow-hidden tw-border-none"
          } `}
        >
          <div className="@container tw-relative tw-flex tw-flex-1 tw-flex-col tw-overflow-hidden">
            <div className="tw-pointer-events-none tw-absolute tw-left-0 tw-right-0 tw-top-0 tw-z-50 tw-h-12 tw-bg-gradient-to-b tw-from-black tw-to-transparent" />
            {isChatOpen && !isCompactLayout && (
              <SingleWaveDropChat
                key={drop.id}
                wave={wave}
                drop={drop}
                winningThreshold={winningThreshold}
                winningThresholdMinDurationMs={winningThresholdMinDurationMs}
                isVotingClosed={isVotingClosed}
                isVotingControlsLocked={isVotingControlsLocked}
              />
            )}
          </div>
        </div>
      </CompactModeProvider>

      <CompactModeProvider compact={true}>
        <Transition show={isChatOpen && isCompactLayout} as={Fragment}>
          <Dialog
            ref={chatDialogRef}
            as="div"
            className="tw-relative tw-z-[1020] lg:tw-hidden"
            onClose={closeChat}
            aria-label={t(locale, "singleDrop.chatLabel")}
          >
            <div
              ref={keyboardViewportRef}
              className="tw-fixed tw-left-[var(--left-rail,0px)] tw-right-0 tw-top-0 tw-max-h-[100dvh] tw-overflow-hidden tw-overscroll-none"
              style={mobileChatPanelStyle}
            >
              <TransitionChild
                as={Fragment}
                enter="tw-transition-opacity tw-duration-150 tw-ease-out motion-reduce:tw-transition-none"
                enterFrom="tw-opacity-0"
                enterTo="tw-opacity-100"
                leave="tw-transition-opacity tw-duration-[120ms] tw-ease-in motion-reduce:tw-transition-none"
                leaveFrom="tw-opacity-100"
                leaveTo="tw-opacity-0"
              >
                <div
                  ref={chatBackdropRef}
                  className="tw-absolute tw-inset-0 tw-bg-black/60"
                />
              </TransitionChild>
              <DialogPanel
                ref={chatPanelRef}
                transition
                data-testid="drop-chat-panel"
                onTouchStartCapture={(event) =>
                  handleChatTouchStart(event, "edge")
                }
                onTouchStart={(event) => handleChatTouchStart(event, "content")}
                className="@container tw-absolute tw-inset-0 tw-z-[100] tw-flex tw-h-full tw-min-h-0 tw-translate-x-[var(--drop-chat-swipe-x,0px)] tw-transform-gpu tw-flex-col tw-overflow-hidden tw-overscroll-none tw-bg-iron-950 tw-transition-transform tw-duration-[180ms] tw-ease-out tw-will-change-transform data-[closed]:tw-translate-x-full data-[swiping]:tw-transition-none data-[enter]:tw-duration-[220ms] data-[leave]:tw-ease-in motion-reduce:tw-transform-none motion-reduce:tw-transition-none lg:tw-hidden"
              >
                <div className="tw-relative tw-z-10 tw-flex tw-flex-none tw-items-center tw-px-4 tw-pb-2 tw-pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] sm:tw-px-6 lg:tw-px-8">
                  <IconButton
                    type="button"
                    onClick={closeChat}
                    aria-label={t(locale, "singleDrop.closeChat")}
                    size={44}
                    variant="contrast"
                    shape="circle"
                  >
                    <ArrowLeftIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0" />
                  </IconButton>
                </div>

                <div className="@container tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-overflow-hidden">
                  {isCompactLayout && (
                    <SingleWaveDropChat
                      key={drop.id}
                      wave={wave}
                      drop={drop}
                      winningThreshold={winningThreshold}
                      winningThresholdMinDurationMs={
                        winningThresholdMinDurationMs
                      }
                      isVotingClosed={isVotingClosed}
                      isVotingControlsLocked={isVotingControlsLocked}
                    />
                  )}
                </div>
              </DialogPanel>
            </div>
          </Dialog>
        </Transition>
      </CompactModeProvider>
    </div>
  );
};
