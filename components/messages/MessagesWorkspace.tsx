"use client";

import clsx from "clsx";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";
import { isEditableElement } from "@/hooks/nativeKeyboardFocus";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  DesktopMessagesContext,
  useMessagesWebLayout,
} from "./DesktopMessagesContext";
import { E2eeConversationListPage } from "@/components/e2ee/list/E2eeConversationListPage";
import { returnToMessagesInbox } from "@/helpers/messages-chat-history";
import { SIDEBAR_MOBILE_BREAKPOINT } from "@/constants/sidebar";

interface Props {
  readonly activeGroup: string | null;
  readonly composing: boolean;
  readonly children: ReactNode;
}

function hasOpenOverlay() {
  const overlays = document.querySelectorAll<HTMLElement>(
    'dialog[open], [role="dialog"], [role="menu"], [role="listbox"], [data-pin-dragging], [data-wave-drop-overlay], [data-messages-detail] [aria-expanded="true"]'
  );
  return Array.from(overlays).some(
    (element) =>
      !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
      (!("checkVisibility" in element) ||
        element.checkVisibility({ visibilityProperty: true }))
  );
}

function useCloseChatOnEscape(enabled: boolean) {
  const router = useRouter();
  const close = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.key !== "Escape" ||
      event.repeat ||
      event.defaultPrevented ||
      event.isComposing ||
      globalThis.innerWidth < SIDEBAR_MOBILE_BREAKPOINT ||
      isEditableElement(document.activeElement) ||
      hasOpenOverlay()
    )
      return;
    returnToMessagesInbox(router);
  });
  useEffect(() => {
    if (!enabled) return;
    globalThis.addEventListener("keydown", close);
    return () => globalThis.removeEventListener("keydown", close);
  }, [enabled]);
}

export default function MessagesWorkspace({
  activeGroup,
  composing,
  children,
}: Props) {
  const open = activeGroup !== null || composing;
  const locale = useBrowserLocale();
  const wide = useMediaQuery(`(min-width: ${SIDEBAR_MOBILE_BREAKPOINT}px)`);
  const web = useMessagesWebLayout();
  const desktopWeb = wide && web;
  const detail = useRef<HTMLElement>(null);
  useCloseChatOnEscape(activeGroup !== null);
  useLayoutEffect(() => {
    const pane = detail.current;
    if (!open || !pane || globalThis.innerWidth >= SIDEBAR_MOBILE_BREAKPOINT)
      return;
    if (!pane.contains(document.activeElement) && !hasOpenOverlay()) {
      pane.focus({ preventScroll: true });
    }
  }, [open]);
  return (
    <DesktopMessagesContext value={desktopWeb}>
      <div
        className="tw-relative tw-flex tw-h-full tw-w-full tw-min-w-0 tw-overflow-hidden"
        data-messages-workspace=""
      >
        <div
          className={clsx(
            "tw-relative tw-z-10 tw-h-full tw-min-w-0 tw-shrink-0 tw-bg-black",
            !web &&
              "motion-safe:lg:tw-transition-[width] motion-safe:lg:tw-duration-[230ms] motion-safe:lg:tw-ease-[cubic-bezier(.22,.74,.24,1)]",
            open ? "tw-hidden lg:tw-block lg:tw-w-80" : "tw-w-full"
          )}
        >
          <E2eeConversationListPage activeGroup={activeGroup} compact={open} />
        </div>
        <section
          ref={detail}
          aria-label={t(
            locale,
            composing ? "quickDm.createModalTitle" : "e2ee.title"
          )}
          tabIndex={open ? -1 : undefined}
          data-messages-detail=""
          inert={!open}
          className={clsx(
            "tw-absolute tw-flex tw-min-w-0 tw-flex-col tw-border-y-0 tw-border-solid tw-border-iron-800",
            desktopWeb
              ? "tw-inset-y-0 tw-end-0 tw-start-80 tw-border-e-0 tw-border-s"
              : "tw-inset-0 tw-border-l tw-border-r-0 lg:tw-left-80",
            !web &&
              "motion-safe:lg:tw-transition-opacity motion-safe:lg:tw-duration-[230ms]",
            desktopWeb &&
              open &&
              "motion-safe:tw-transition-opacity motion-safe:tw-duration-[160ms] motion-safe:tw-ease-[cubic-bezier(.2,0,0,1)]",
            !open && "tw-invisible tw-opacity-0"
          )}
        >
          {children}
        </section>
      </div>
    </DesktopMessagesContext>
  );
}
