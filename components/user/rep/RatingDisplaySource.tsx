"use client";
import { useCallback, useSyncExternalStore } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  profileDisplay,
  subscribeToDisplay,
} from "@/services/api/network-display";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/rating-display";

// Keep fallback notices scoped to the surface whose read supplied the data.
// Unmounting the dialog also removes its status subscription.
export default function RatingDisplaySource({
  identity,
  desktopLayout = false,
}: {
  readonly identity: string;
  readonly desktopLayout?: boolean;
}) {
  const locale = useBrowserLocale();
  const desktopViewport = useMediaQuery("(min-width: 1024px)");
  const desktopHeader = desktopLayout && desktopViewport;
  const subscribe = useCallback(
    (listener: () => void) => subscribeToDisplay(identity, listener),
    [identity]
  );
  const state = useSyncExternalStore(
    subscribe,
    () => profileDisplay(identity),
    () => undefined
  );
  const finalized = state === "finalized";
  const message = desktopHeader
    ? "identityPage.ratings.recentChanges"
    : "identityPage.ratings.finalized";
  const color = desktopLayout ? "tw-text-iron-500" : "tw-text-iron-300";
  return (
    <p
      role="status"
      className={
        finalized
          ? `tw-m-0 tw-px-4 tw-pt-2 tw-text-sm md:tw-px-8 ${color}`
          : "tw-sr-only"
      }
    >
      {finalized ? t(locale, message) : null}
    </p>
  );
}
