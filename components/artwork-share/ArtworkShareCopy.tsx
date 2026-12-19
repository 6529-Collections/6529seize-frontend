import {
  CheckIcon,
  ChevronDownIcon,
  ClipboardDocumentIcon,
} from "@heroicons/react/24/outline";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export default function ArtworkShareCopy({
  value,
  locale,
  caption = false,
}: {
  readonly value: string;
  readonly locale: MessageLocale;
  readonly caption?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<"idle" | "pending" | "copied" | "error">(
    "idle"
  );
  const pending = status === "pending";
  const copyInFlightRef = useRef(false);
  const fieldId = useId();
  const statusId = useId();
  const fieldRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const copyLabel = t(
    locale,
    caption ? "artworkShare.copyCaption" : "artworkShare.copyLink"
  );
  const errorMessage = t(locale, "artworkShare.copyError");

  async function copy() {
    if (pending || copyInFlightRef.current) return;
    copyInFlightRef.current = true;
    const previouslyFocused = document.activeElement;
    setStatus("pending");
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      flushSync(() => {
        setExpanded(true);
        setStatus("error");
      });
      if (previouslyFocused === document.activeElement) {
        fieldRef.current?.focus();
        fieldRef.current?.select();
      }
    } finally {
      copyInFlightRef.current = false;
    }
  }

  return (
    <div className="tw-min-w-0 [overflow-wrap:anywhere]">
      <div
        className={`tw-flex tw-min-w-0 tw-items-center tw-gap-x-2 ${caption ? "tw-flex-wrap tw-gap-y-1" : "tw-rounded-lg tw-border tw-border-solid tw-border-iron-500 tw-bg-black/20 tw-py-1 tw-pl-3"}`}
      >
        {caption ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={fieldId}
            onClick={() => setExpanded((open) => !open)}
            className="tw-flex tw-min-h-11 tw-min-w-0 tw-flex-auto tw-items-center tw-gap-2 tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-sm tw-text-iron-300 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
          >
            {t(locale, "artworkShare.captionLabel")}
            <ChevronDownIcon
              aria-hidden="true"
              className={`tw-size-3.5 tw-shrink-0 ${expanded ? "tw-rotate-180" : ""}`}
            />
          </button>
        ) : (
          <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-1">
            <label
              htmlFor={fieldId}
              className="tw-text-xs tw-font-medium tw-text-iron-400"
            >
              {t(locale, "artworkShare.artworkLink")}
            </label>
            <input
              id={fieldId}
              ref={(element) => {
                fieldRef.current = element;
              }}
              value={value}
              readOnly
              aria-describedby={status === "error" ? statusId : undefined}
              onFocus={(event) => event.currentTarget.select()}
              className="tw-min-h-6 tw-w-full tw-min-w-0 tw-truncate tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-text-iron-400 focus:tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
            />
          </div>
        )}
        <button
          type="button"
          onClick={() => void copy()}
          aria-label={caption ? undefined : copyLabel}
          title={copyLabel}
          aria-disabled={pending || undefined}
          aria-busy={pending || undefined}
          className="tw-inline-flex tw-min-h-11 tw-min-w-11 tw-max-w-full tw-items-center tw-justify-center tw-gap-1.5 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-xs tw-font-medium tw-text-iron-200 aria-disabled:tw-cursor-wait hover:tw-bg-white/5 hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
        >
          {status === "copied" ? (
            <CheckIcon className="tw-size-4 tw-shrink-0" aria-hidden="true" />
          ) : (
            <ClipboardDocumentIcon
              className="tw-size-4 tw-shrink-0"
              aria-hidden="true"
            />
          )}
          {caption && (
            <span className="tw-min-w-0 tw-break-words">{copyLabel}</span>
          )}
        </button>
      </div>
      {caption && (
        <div id={fieldId} hidden={!expanded} className="tw-min-w-0">
          <textarea
            ref={(element) => {
              fieldRef.current = element;
            }}
            aria-label={t(locale, "artworkShare.captionLabel")}
            aria-describedby={status === "error" ? statusId : undefined}
            value={value}
            readOnly
            rows={4}
            onFocus={(event) => event.currentTarget.select()}
            className="tw-mt-1 tw-w-full tw-min-w-0 tw-resize-y tw-rounded-lg tw-border tw-border-solid tw-border-iron-500 tw-bg-black/20 tw-p-3 tw-text-sm tw-leading-6 tw-text-iron-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
          />
        </div>
      )}
      <output
        id={statusId}
        className={
          status === "copied" || status === "error"
            ? "tw-mt-2 tw-block tw-text-xs tw-leading-5 tw-text-iron-300"
            : "tw-sr-only"
        }
      >
        {status === "copied" && t(locale, "artworkShare.copied")}
        {status === "error" && errorMessage}
      </output>
    </div>
  );
}
