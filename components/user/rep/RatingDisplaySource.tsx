"use client";
import { useCallback, useSyncExternalStore } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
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
}: {
  readonly identity: string;
}) {
  const locale = useBrowserLocale();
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
  return (
    <p
      role="status"
      className={
        finalized
          ? "tw-m-0 tw-px-4 tw-pt-2 tw-text-sm tw-text-iron-300 md:tw-px-8"
          : "tw-sr-only"
      }
    >
      {finalized ? t(locale, "identityPage.ratings.finalized") : null}
    </p>
  );
}
