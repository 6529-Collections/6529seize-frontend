"use client";

import "@/i18n/namespaces/provenance-wizard";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useState, type ReactNode } from "react";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import {
  BUTTON,
  CARD,
  CAUTION,
  H2,
  HINT,
  MONO,
  NOTICE,
  STOP,
  SUCCESS,
} from "@/app/provenance/_components/ui";

export function tr(
  key: MessageKey,
  params?: Record<string, string | number>
): string {
  return t(DEFAULT_LOCALE, key, params);
}

/** A value that is loading, loaded or failed, for one check. */
export type Async<T> =
  | { readonly status: "idle" }
  | { readonly status: "busy" }
  | { readonly status: "done"; readonly value: T }
  | { readonly status: "error"; readonly message: string };

export const IDLE = { status: "idle" } as const;
export const BUSY = { status: "busy" } as const;

export type StepState = "done" | "todo" | "waiting" | "attention";

const STATE_CLASS: Record<StepState, string> = {
  done: "tw-border-green-500/40 tw-bg-green-500/10 tw-text-green-100",
  todo: "tw-border-primary-400/50 tw-bg-primary-500/10 tw-text-iron-50",
  waiting: "tw-border-iron-700 tw-bg-iron-900 tw-text-iron-400",
  attention: "tw-border-yellow-500/40 tw-bg-yellow-500/10 tw-text-yellow-100",
};

const STATE_LABEL: Record<StepState, MessageKey> = {
  done: "provenance.wizard.state.done",
  todo: "provenance.wizard.state.todo",
  waiting: "provenance.wizard.state.waiting",
  attention: "provenance.wizard.state.attention",
};

/**
 * One numbered step. A step whose earlier steps are not done is shown with its heading and state
 * only, and its controls are `inert`, so they cannot be reached before their turn.
 */
export function StepCard({
  id,
  number,
  heading,
  state,
  children,
}: Readonly<{
  id: string;
  number: number;
  heading: string;
  state: StepState;
  children: ReactNode;
}>) {
  const locale = useBrowserLocale();
  const headingId = `${id}-heading`;
  return (
    <li className="tw-list-none">
      <section
        aria-labelledby={headingId}
        className={`${CARD} tw-flex tw-flex-col tw-gap-4 ${state === "waiting" ? "tw-opacity-60" : ""}`}
      >
        <header className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
          <h2 id={headingId} className={H2}>
            <span className="tw-mr-2 tw-text-sm tw-font-medium tw-text-iron-400">
              {t(locale, "provenance.wizard.step", { number })}
            </span>
            {heading}
          </h2>
          <span
            className={`tw-rounded-full tw-border tw-border-solid tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-semibold ${STATE_CLASS[state]}`}
          >
            {t(locale, STATE_LABEL[state])}
          </span>
        </header>
        <div
          inert={state === "waiting"}
          className="tw-flex tw-flex-col tw-gap-4"
        >
          {children}
        </div>
      </section>
    </li>
  );
}

type Tone = "notice" | "caution" | "stop" | "success";

const TONE_CLASS: Record<Tone, string> = {
  notice: NOTICE,
  caution: CAUTION,
  stop: STOP,
  success: SUCCESS,
};

/** A status message. Stops are announced at once; the others politely. */
export function Message({
  tone,
  children,
}: Readonly<{ tone: Tone; children: ReactNode }>) {
  return (
    <p role={tone === "stop" ? "alert" : "status"} className={TONE_CLASS[tone]}>
      {children}
    </p>
  );
}

/** A label and a full value, such as a hash, with an optional verdict beside it. */
export function ValueRow({
  label,
  value,
  verdict,
  hint,
}: Readonly<{
  label: string;
  value: ReactNode;
  verdict?: { readonly ok: boolean; readonly text: string } | undefined;
  hint?: string | undefined;
}>) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-1 tw-border-0 tw-border-t tw-border-solid tw-border-white/5 tw-pt-2 first:tw-border-t-0 first:tw-pt-0">
      <dt className="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-text-sm tw-font-medium tw-text-iron-200">
        {label}
        {verdict === undefined ? null : (
          <span
            className={`tw-text-xs tw-font-semibold ${verdict.ok ? "tw-text-green-300" : "tw-text-red-300"}`}
          >
            {verdict.text}
          </span>
        )}
      </dt>
      <dd className={`tw-m-0 ${MONO}`}>{value}</dd>
      {hint === undefined ? null : <p className={HINT}>{hint}</p>}
    </div>
  );
}

function CopyButton({
  text,
  label,
}: Readonly<{ text: string; label?: string }>) {
  const locale = useBrowserLocale();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    // Browsers leave the clipboard out of pages served without https.
    const clipboard = navigator.clipboard as Clipboard | undefined;
    try {
      await clipboard?.writeText(text);
      setCopied(clipboard !== undefined);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button
      type="button"
      className={BUTTON}
      aria-label={label}
      onClick={() => void copy()}
    >
      {copied
        ? t(locale, "provenance.wizard.copied")
        : t(locale, "provenance.wizard.copy")}
    </button>
  );
}

/** Commands to copy, one per line, in a box that scrolls sideways on a narrow screen. */
export function CommandBlock({
  label,
  lines,
}: Readonly<{ label: string; lines: readonly string[] }>) {
  const locale = useBrowserLocale();
  const text = lines.join("\n");
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
        <span className="tw-text-sm tw-font-medium tw-text-iron-200">
          {label}
        </span>
        <CopyButton
          text={text}
          label={`${t(locale, "provenance.wizard.copy")}: ${label}`}
        />
      </div>
      <pre
        tabIndex={0}
        aria-label={label}
        className="tw-m-0 tw-max-w-full tw-overflow-x-auto tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-black tw-p-3 tw-font-mono tw-text-xs tw-leading-5 tw-text-iron-100"
      >
        {text}
      </pre>
    </div>
  );
}

function firstLine(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const short = (error as { shortMessage?: unknown }).shortMessage;
    if (typeof short === "string" && short !== "") return short;
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "")
      return message.split("\n")[0] ?? message;
  }
  return String(error);
}

/**
 * Text for an error: its short message when it has one, without viem's long details and without a
 * final full stop, since the messages that quote it end with their own.
 */
export function errorText(error: unknown): string {
  return firstLine(error)
    .trim()
    .replace(/[.\s]+$/u, "");
}
