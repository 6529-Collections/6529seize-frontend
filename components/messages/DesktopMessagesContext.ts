"use client";

import { createContext } from "react";
import { detectE2eePlatform } from "@/components/e2ee/e2eePlatform";
import { useHasHydrated } from "@/hooks/useHasHydrated";

export function useMessagesWebLayout() {
  const hydrated = useHasHydrated();
  return !hydrated || detectE2eePlatform() === "web";
}

/** Only the two-pane browser inbox provides this layout to its headers and rows. */
export const DesktopMessagesContext = createContext(false);

export const MESSAGE_HEADER_ACTION =
  "tw-inline-flex tw-size-9 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-400 tw-no-underline tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-iron-50 aria-expanded:tw-bg-iron-800 aria-expanded:tw-text-iron-50";
