"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import { E2eeConversationListPage } from "@/components/e2ee/list/E2eeConversationListPage";
import { getEncryptedMessagesRoute } from "@/helpers/navigation.helpers";
import { SIDEBAR_MOBILE_BREAKPOINT } from "@/constants/sidebar";

interface Props {
  readonly activeGroup: string | null;
  readonly composing: boolean;
  readonly children: ReactNode;
}

function hasOpenOverlay() {
  const overlays = document.querySelectorAll<HTMLElement>(
    'dialog[open], [role="dialog"], [role="menu"], [role="listbox"], [data-pin-dragging], [data-messages-detail] [aria-expanded="true"]'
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
  useEffect(() => {
    if (!enabled) return;
    const close = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        event.isComposing ||
        globalThis.innerWidth < SIDEBAR_MOBILE_BREAKPOINT ||
        hasOpenOverlay()
      )
        return;
      router.replace(getEncryptedMessagesRoute(), { scroll: false });
    };
    globalThis.addEventListener("keydown", close);
    return () => globalThis.removeEventListener("keydown", close);
  }, [enabled, router]);
}

/** Keep the detail pane at its final width so text never reflows during the reveal. */
export default function MessagesWorkspace({
  activeGroup,
  composing,
  children,
}: Props) {
  const { contentContainerStyle } = useLayout();
  const open = activeGroup !== null || composing;
  useCloseChatOnEscape(activeGroup !== null);
  return (
    <div
      className="tw-relative tw-w-full tw-min-w-0 tw-overflow-hidden tw-border-y-0 tw-border-l-0 tw-border-r tw-border-solid tw-border-iron-800"
      style={contentContainerStyle}
      data-messages-workspace=""
    >
      <div
        data-messages-inbox=""
        className={`tw-relative tw-z-10 tw-h-full tw-min-w-0 tw-shrink-0 tw-bg-black motion-safe:lg:tw-transition-[width] motion-safe:lg:tw-duration-[230ms] motion-safe:lg:tw-ease-[cubic-bezier(.22,.74,.24,1)] ${open ? "tw-hidden lg:tw-block lg:tw-w-80" : "tw-w-full"}`}
      >
        <E2eeConversationListPage activeGroup={activeGroup} compact={open} />
      </div>
      <div
        data-messages-detail=""
        inert={!open}
        className={`tw-absolute tw-inset-0 tw-flex tw-min-w-0 tw-flex-col tw-border-y-0 tw-border-l tw-border-r-0 tw-border-solid tw-border-iron-800 lg:tw-left-80 motion-safe:lg:tw-transition-opacity motion-safe:lg:tw-duration-[230ms] ${open ? "tw-opacity-100" : "tw-invisible tw-opacity-0"}`}
      >
        {children}
      </div>
    </div>
  );
}
