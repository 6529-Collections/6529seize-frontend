"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { QUIET_BUTTON } from "@/components/museum/catalogue/styles";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { LAST_TOKEN, parseTokenNumber, whole } from "./stepModel";

export interface StepToken {
  readonly id: number;
  readonly hash: string;
}

type Problem = "range" | "unavailable" | null;

/**
 * A token number to draw in place of the current one. `resolve` finds its
 * hash (reading the exhibition's index the first time) or answers null.
 */
export function AnotherToken({
  current,
  museum,
  pending,
  resolve,
  onToken,
}: Readonly<{
  current: StepToken;
  museum: StepToken;
  /** A token the address asked for that the server could not find. */
  pending: number | null;
  resolve: (id: number) => Promise<StepToken | null>;
  onToken: (token: StepToken) => void;
}>) {
  const locale = useBrowserLocale();

  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<Problem>(null);
  // Busy from the start while the address's token is looked up.
  const [busy, setBusy] = useState(pending !== null);
  const waiting = useRef<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const baseId = useId();
  const inputId = `${baseId}-number`;
  const hintId = `${baseId}-hint`;
  const problemId = `${baseId}-problem`;
  const headingId = `${baseId}-heading`;

  /** After a lookup: token `id` drawn, or the problem and a retry. */
  function settle(id: number, found: StepToken | null, refocus: boolean): void {
    setBusy(false);
    if (found === null) {
      waiting.current = id;
      setProblem("unavailable");
      return;
    }
    waiting.current = null;
    setProblem(null);
    onToken(found);
    if (refocus) input.current?.focus();
  }

  /** Draws token `id`; `refocus` puts focus back in the field after. */
  async function show(id: number, refocus = false): Promise<void> {
    setBusy(true);
    settle(id, await resolve(id), refocus);
  }

  // Once, for the address the page was opened at.
  const lookUp = useEffectEvent((id: number) => resolve(id));
  const settlePending = useEffectEvent(
    (id: number, found: StepToken | null) => {
      settle(id, found, false);
    }
  );
  useEffect(() => {
    if (pending === null) return;
    let active = true;
    void lookUp(pending).then((found) => {
      if (active) settlePending(pending, found);
    });
    return () => {
      active = false;
    };
  }, [pending]);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const id = parseTokenNumber(value);
    if (id === null) {
      setProblem("range");
      return;
    }
    void show(id);
  }

  const max = whole(LAST_TOKEN, locale);

  return (
    <section aria-labelledby={headingId} className="tw-min-w-0">
      <h2
        id={headingId}
        className="tw-m-0 tw-mb-4 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {t(locale, "museum.squiggle.steps.other.heading")}
      </h2>
      <form
        onSubmit={submit}
        noValidate
        aria-busy={busy}
        className="tw-flex tw-flex-wrap tw-items-end tw-gap-3"
      >
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5">
          <label
            htmlFor={inputId}
            className="tw-text-sm tw-font-semibold tw-text-iron-100"
          >
            {t(locale, "museum.squiggle.steps.other.label")}
          </label>
          <input
            ref={input}
            id={inputId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-describedby={
              problem === null ? hintId : `${hintId} ${problemId}`
            }
            aria-invalid={problem === "range" ? true : undefined}
            className="tw-min-h-11 tw-w-36 tw-max-w-full tw-rounded-md tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-950 tw-px-3 tw-text-base tw-tabular-nums tw-text-iron-50 focus-visible:tw-border-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
          />
        </div>
        <button type="submit" disabled={busy} className={QUIET_BUTTON}>
          {t(locale, "museum.squiggle.steps.other.submit")}
        </button>
        {current.id === museum.id ? null : (
          <button
            type="button"
            onClick={() => {
              setProblem(null);
              onToken(museum);
              input.current?.focus();
            }}
            className={QUIET_BUTTON}
          >
            {t(locale, "museum.squiggle.steps.other.museum", {
              id: museum.id,
            })}
          </button>
        )}
      </form>
      <p id={hintId} className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">
        {t(locale, "museum.squiggle.steps.other.hint", { max })}
      </p>
      <div id={problemId} role="alert">
        {problem === "range" ? (
          <p className="tw-m-0 tw-mt-3 tw-text-sm tw-text-iron-100">
            {t(locale, "museum.squiggle.steps.other.range", { max })}
          </p>
        ) : null}
        {problem === "unavailable" ? (
          <div className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
            <p className="tw-m-0 tw-text-sm tw-text-iron-100">
              {t(locale, "museum.squiggle.steps.other.unavailable")}
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (waiting.current !== null) void show(waiting.current, true);
              }}
              className={QUIET_BUTTON}
            >
              {t(locale, "museum.squiggle.steps.other.retry")}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
