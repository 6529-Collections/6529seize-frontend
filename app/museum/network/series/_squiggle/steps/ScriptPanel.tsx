"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { FOCUS_RING, SCROLL_AREA } from "@/components/museum/catalogue/styles";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { inRanges, type LineRange } from "./stepModel";
import { linesList } from "./stepText";

export type ScriptState =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly lines: readonly string[] }
  | { readonly status: "unavailable" };

/** Nothing to watch: the panel reads the width once, after hydration. */
function subscribeToNothing(): () => void {
  return () => {};
}

function isWideScreen(): boolean {
  return window.matchMedia("(min-width: 1024px)").matches;
}

/**
 * The whole script, every line numbered, in a box that scrolls on its own.
 * The step's lines are lit, and the box scrolls to the first of them; the
 * lines that read the chosen byte are marked at the edge. Open from the
 * start on a wide screen, folded on a phone.
 */
export function ScriptPanel({
  script,
  stepLines,
  byteLines,
  byteNumber,
}: Readonly<{
  script: ScriptState;
  stepLines: readonly LineRange[];
  byteLines: readonly LineRange[];
  byteNumber: number;
}>) {
  const locale = useBrowserLocale();

  // Null until the page has hydrated; then the screen's width, read once,
  // until the visitor opens or folds the panel.
  const hydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
  const [chosen, setChosen] = useState<boolean | null>(null);
  if (hydrated && chosen === null) setChosen(isWideScreen());
  const open = chosen ?? false;
  const box = useRef<HTMLPreElement>(null);
  const firstLine = stepLines[0]?.[0] ?? 1;

  useLayoutEffect(() => {
    const container = box.current;
    if (container === null || !open) return;
    const line = container.querySelector<HTMLElement>(
      `[data-line="${firstLine}"]`
    );
    if (line === null) return;
    container.scrollTop = Math.max(0, line.offsetTop - 16);
  }, [firstLine, open, script.status]);

  if (script.status === "unavailable") {
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "museum.squiggle.steps.code.unavailable")}
      </p>
    );
  }

  return (
    <details
      open={open}
      onToggle={(event) => setChosen(event.currentTarget.open)}
      className="tw-min-w-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800"
    >
      <summary
        className={`tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-px-4 tw-text-lg tw-font-semibold tw-tracking-tight tw-text-iron-50 ${FOCUS_RING}`}
      >
        {t(locale, "museum.squiggle.steps.code.heading")}
      </summary>
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-p-4">
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(locale, "museum.squiggle.steps.code.source")}
        </p>
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200">
          <span
            aria-hidden="true"
            className="tw-mr-2 tw-inline-block tw-h-2.5 tw-w-4 tw-rounded-sm tw-bg-primary-500/40 tw-align-middle"
          />
          {t(locale, "museum.squiggle.steps.code.step", {
            lines: linesList(stepLines, locale),
          })}
          {byteLines.length === 0 ? null : (
            <>
              <br />
              <span
                aria-hidden="true"
                className="tw-mr-2 tw-inline-block tw-h-2.5 tw-w-1 tw-rounded-sm tw-bg-amber-300 tw-align-middle"
              />
              {t(locale, "museum.squiggle.steps.code.byte", {
                number: byteNumber,
                lines: linesList(byteLines, locale),
              })}
            </>
          )}
        </p>
        {script.status === "ready" ? (
          <pre
            ref={box}
            tabIndex={0}
            role="region"
            aria-label={t(locale, "museum.squiggle.steps.code.region", {
              count: script.lines.length,
            })}
            className={`tw-relative tw-m-0 tw-max-h-[28rem] tw-max-w-full tw-overflow-auto tw-rounded-md tw-bg-iron-950 tw-py-2 tw-font-mono tw-text-[0.8125rem] tw-leading-6 tw-text-iron-300 ${SCROLL_AREA} ${FOCUS_RING}`}
          >
            <code className="tw-block tw-min-w-max tw-bg-transparent tw-p-0 tw-text-[length:inherit] tw-text-inherit">
              {script.lines.map((text, at) => {
                const number = at + 1;
                const lit = inRanges(number, stepLines);
                const read = inRanges(number, byteLines);
                return (
                  <span
                    key={number}
                    data-line={number}
                    className={`tw-flex tw-border-0 tw-border-l-[3px] tw-border-solid ${
                      read ? "tw-border-l-amber-300" : "tw-border-l-transparent"
                    } ${lit ? "tw-bg-primary-500/20 tw-text-iron-50" : ""}`}
                  >
                    <span className="tw-w-12 tw-shrink-0 tw-select-none tw-pr-4 tw-text-right tw-tabular-nums tw-text-iron-400">
                      {number}
                    </span>
                    <span className="tw-whitespace-pre tw-pr-4">
                      {text === "" ? " " : text}
                    </span>
                  </span>
                );
              })}
            </code>
          </pre>
        ) : null}
      </div>
    </details>
  );
}
