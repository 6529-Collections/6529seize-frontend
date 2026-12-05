"use client";

import { useSyncExternalStore } from "react";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import { historyUnavailableSeen, HistoryUnavailableError, onHistoryUnavailable } from "@/lib/stream/history";

/**
 * Shown on every Stream page once a read has failed because the RPC provider
 * pruned the history it needs: lists that depend on it are then left out or
 * marked, never shown as empty. Reloading asks again (the next node or
 * provider may keep it).
 */
export function HistoryNotice() {
  const locale = useBrowserLocale();
  const seen = useSyncExternalStore(onHistoryUnavailable, historyUnavailableSeen, () => false);
  if (!seen) return null;
  return (
    <p role="alert" className="tw-m-0 tw-mb-4 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/30 tw-bg-amber-400/[0.06] tw-px-4 tw-py-3 tw-text-sm tw-text-amber-200">
      {t(locale, "streamSepolia.historyUnavailable")}
    </p>
  );
}

/**
 * Shown where a list or a choice could not be read. It stands in for the
 * list, so an unread list is not shown as empty, and for the choice, so the
 * page offers nothing it could not check (such as deploying a contract the
 * wallet already has).
 */
export function LoadFailed({ error, onRetry }: { readonly error: unknown; readonly onRetry: () => void }) {
  const locale = useBrowserLocale();
  return (
    <div role="alert" className="tw-flex tw-flex-wrap tw-items-center tw-gap-3 tw-py-2 tw-text-sm tw-text-iron-300">
      <span>{t(locale, error instanceof HistoryUnavailableError ? "streamSepolia.historyUnavailableShort" : "streamSepolia.loadError")}</span>
      <button
        type="button"
        onClick={onRetry}
        className="tw-h-9 tw-rounded-lg tw-border-0 tw-bg-white/[0.08] tw-px-4 tw-text-sm tw-font-semibold tw-text-iron-100 hover:tw-bg-white/[0.12] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      >
        {t(locale, "streamSepolia.retry")}
      </button>
    </div>
  );
}
