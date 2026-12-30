"use client";

import {
  useSyncExternalStore,
  useTransition,
  type ComponentProps,
} from "react";
import { createPortal } from "react-dom";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

const subscribeToHydration = () => () => undefined;
const getPortalHost = () => document.body;
const getServerHost = () => null;

export default function TabButton({
  onClick,
  children,
  className,
  ...props
}: ComponentProps<"button">) {
  const [isPending, startTransition] = useTransition();
  const locale = useBrowserLocale();
  // A tablist can only own tabs. Mount the announcement outside it, before
  // its text changes, so it remains available during a pending transition.
  const host = useSyncExternalStore<HTMLElement | null>(
    subscribeToHydration,
    getPortalHost,
    getServerHost
  );
  const busy = isPending || props["aria-busy"];

  return (
    <>
      <button
        {...props}
        className={`tw-relative ${className ?? ""}`}
        aria-busy={busy}
        onClick={(event) => startTransition(() => onClick?.(event))}
      >
        {children}
      </button>
      {host &&
        createPortal(
          <span role="status" className="tw-sr-only">
            {busy === true || busy === "true"
              ? t(locale, "wave.navigation.loadingSection")
              : ""}
          </span>,
          host
        )}
    </>
  );
}
