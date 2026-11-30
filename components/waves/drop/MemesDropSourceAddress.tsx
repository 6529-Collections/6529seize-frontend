"use client";

import { INTERACTIVE_MEDIA_ALLOWED_CONTENT_TYPES } from "@/components/waves/memes/submission/constants/security";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { parseDecentralizedMediaRef } from "@/lib/media/decentralized-media";
import { CheckIcon, ClipboardDocumentIcon } from "@heroicons/react/24/outline";
import { useEffect, useId, useState } from "react";
import { useCopyToClipboard } from "react-use";
import type { MemesDropMedia } from "./memesDropPanelTypes";

const FEEDBACK_TIMEOUT_MS = 2000;
const PERMANENT_STORAGE_SCHEME_PATTERN = /^(?:ar|ipfs|https):\/\//i;

/**
 * Return the stored address of interactive artwork when it is a recognised
 * Arweave or IPFS address (`ar://`, `ipfs://` or an https gateway form).
 * Anything else, including other schemes, is never shown.
 */
function getPermanentStorageAddress(
  media: MemesDropMedia | null | undefined
): string | null {
  if (!media) {
    return null;
  }
  const mimeType = media.mime_type.trim().toLowerCase();
  if (!INTERACTIVE_MEDIA_ALLOWED_CONTENT_TYPES.includes(mimeType)) {
    return null;
  }
  const address = media.url.trim();
  if (!PERMANENT_STORAGE_SCHEME_PATTERN.test(address)) {
    return null;
  }
  const ref = parseDecentralizedMediaRef(address);
  if (ref?.protocol !== "arweave" && ref?.protocol !== "ipfs") {
    return null;
  }
  return address;
}

/**
 * Show the address an artist submitted for interactive artwork as plain text
 * with a copy button. It is never a link: opening the file directly would
 * leave the sandbox the artwork is shown in.
 */
export function MemesDropSourceAddress({
  media,
}: {
  readonly media: MemesDropMedia | null | undefined;
}) {
  const locale = useBrowserLocale();
  const headingId = useId();
  const [copyState, copyToClipboard] = useCopyToClipboard();
  const [feedbackRequest, setFeedbackRequest] = useState(0);
  const [showFeedback, setShowFeedback] = useState(false);

  useEffect(() => {
    if (feedbackRequest === 0) {
      return undefined;
    }
    const timer = window.setTimeout(
      () => setShowFeedback(false),
      FEEDBACK_TIMEOUT_MS
    );
    return () => window.clearTimeout(timer);
  }, [feedbackRequest]);

  const address = getPermanentStorageAddress(media);
  if (!address) {
    return null;
  }

  let feedback = "";
  if (showFeedback) {
    feedback = copyState.error
      ? t(locale, "drop.sourceAddress.copyFailed")
      : t(locale, "drop.sourceAddress.copied");
  }

  return (
    <section className="tw-space-y-2" aria-labelledby={headingId}>
      <h3
        id={headingId}
        className="tw-text-base tw-font-semibold tw-text-iron-100"
      >
        {t(locale, "drop.sourceAddress.heading")}
      </h3>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2">
        <code
          className="tw-min-w-0 tw-max-w-full tw-select-all tw-break-all tw-rounded-md tw-bg-iron-900 tw-px-2 tw-py-1 tw-font-mono tw-text-xs tw-text-iron-300"
          translate="no"
        >
          {address}
        </code>
        <button
          type="button"
          onClick={() => {
            copyToClipboard(address);
            setShowFeedback(true);
            // Restart the timer that clears the message on every copy.
            setFeedbackRequest((request) => request + 1);
          }}
          aria-label={t(locale, "drop.sourceAddress.copyLabel")}
          className="tw-inline-flex tw-min-h-8 tw-flex-none tw-items-center tw-gap-1.5 tw-rounded-md tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-px-2.5 tw-text-xs tw-font-medium tw-text-iron-300 tw-transition focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 desktop-hover:hover:tw-border-white/20 desktop-hover:hover:tw-text-iron-50"
        >
          {showFeedback && !copyState.error ? (
            <CheckIcon
              aria-hidden="true"
              className="tw-size-4 tw-text-success"
            />
          ) : (
            <ClipboardDocumentIcon aria-hidden="true" className="tw-size-4" />
          )}
          {t(locale, "drop.sourceAddress.copy")}
        </button>
        <span
          role="status"
          aria-live="polite"
          className="tw-text-xs tw-text-iron-400"
        >
          {feedback}
        </span>
      </div>
    </section>
  );
}
