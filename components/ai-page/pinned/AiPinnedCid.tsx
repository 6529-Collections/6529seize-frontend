"use client";

import { CheckIcon, ClipboardDocumentIcon } from "@heroicons/react/20/solid";
import { useEffect, useState } from "react";

export type AiPinnedCopyText = {
  readonly copy: string;
  readonly copied: string;
  readonly failed: string;
};

/**
 * A CID's first 8 and last 6 characters, as a table cell has room for.
 * @api Exported for the page's tests.
 */
export function shortCid(cid: string): string {
  return cid.length > 18 ? `${cid.slice(0, 8)}…${cid.slice(-6)}` : cid;
}

/**
 * A CID in monospace with a button that copies the whole CID. `short`
 * prints it shortened, for a table; the button always copies all of it.
 */
export default function AiPinnedCid({
  cid,
  label,
  text,
  short = false,
}: {
  readonly cid: string;
  /** What the button copies, for screen readers. */
  readonly label: string;
  readonly text: AiPinnedCopyText;
  readonly short?: boolean | undefined;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") {
      return undefined;
    }
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cid);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <span className="tw-inline-flex tw-min-w-0 tw-max-w-full tw-items-center tw-gap-1">
      <code
        title={short ? cid : undefined}
        className={`tw-min-w-0 tw-bg-transparent tw-p-0 tw-font-mono tw-text-xs tw-text-iron-200 ${short ? "tw-whitespace-nowrap" : "tw-break-all"}`}
      >
        {short ? shortCid(cid) : cid}
      </code>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          void copy();
        }}
        aria-label={label}
        title={state === "idle" ? text.copy : undefined}
        className="tw-inline-flex tw-size-8 tw-flex-none tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-text-iron-400 tw-transition hover:tw-bg-white/[0.06] hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      >
        {state === "copied" ? (
          <CheckIcon aria-hidden="true" className="tw-size-4 tw-text-success" />
        ) : (
          <ClipboardDocumentIcon aria-hidden="true" className="tw-size-4" />
        )}
        <span aria-live="polite" className="tw-sr-only">
          {state === "copied" ? text.copied : ""}
          {state === "failed" ? text.failed : ""}
        </span>
      </button>
      {state === "failed" ? (
        <span aria-hidden="true" className="tw-text-xs tw-text-error">
          {text.failed}
        </span>
      ) : null}
    </span>
  );
}
