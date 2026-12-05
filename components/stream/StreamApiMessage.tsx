"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";

import { StreamApiError } from "./useStreamApi";

/** Why a /stream page has nothing to show, in one plain line. */
export function StreamApiMessage({ error }: { readonly error: Error | null }) {
  const locale = useBrowserLocale();
  const missing = error instanceof StreamApiError && error.status === 404;
  return (
    <p role="alert" className="tw-m-0 tw-text-sm tw-text-iron-300">
      {t(locale, missing ? "stream.error.notFound" : "stream.error.unavailable")}
    </p>
  );
}
