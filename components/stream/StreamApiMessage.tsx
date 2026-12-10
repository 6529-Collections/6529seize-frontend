"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import "@/i18n/namespaces/stream-sepolia";

import { StreamApiError } from "./useStreamApi";

/**
 * Why a /stream page has nothing to show, in one plain line. When Sepolia is
 * not answering, the page keeps asking by itself and offers a Retry button.
 */
export function StreamApiMessage({
  error,
  onRetry,
}: {
  readonly error: Error | null;
  readonly onRetry?: (() => void) | undefined;
}) {
  const locale = useBrowserLocale();
  const missing = error instanceof StreamApiError && error.status === 404;
  if (missing) {
    return (
      <p role="alert" className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "stream.error.notFound")}
      </p>
    );
  }
  return (
    <div role="alert" className="tw-flex tw-flex-wrap tw-items-center tw-gap-3 tw-py-2 tw-text-sm tw-text-iron-300">
      <span>{t(locale, "stream.error.unavailable")}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="tw-h-9 tw-rounded-lg tw-border-0 tw-bg-white/[0.08] tw-px-4 tw-text-sm tw-font-semibold tw-text-iron-100 hover:tw-bg-white/[0.12] focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          {t(locale, "streamSepolia.retry")}
        </button>
      )}
    </div>
  );
}
