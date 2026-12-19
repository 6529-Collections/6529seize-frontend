"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { DesktopUpdateState } from "@/lib/desktop/updateState";
import {
  forgetDesktopUpdateStartedHere,
  noteDesktopUpdateStartedHere,
  restartDesktopToUpdate,
  startDesktopUpdate,
} from "@/services/desktop/desktopUpdateState";

type Locale = ReturnType<typeof useBrowserLocale>;

const UPDATE_PRIMARY_CLASS =
  "tw-min-h-11 tw-rounded-lg tw-border-0 tw-bg-white tw-px-4 tw-py-2 tw-font-semibold tw-text-black focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-opacity-50";
export const UPDATE_SECONDARY_CLASS =
  "tw-min-h-11 tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-transparent tw-px-4 tw-py-2 tw-font-semibold tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-opacity-50";

export const UPDATE_TONE_CLASS = {
  quiet: "tw-border-iron-700 tw-text-iron-100",
  warning: "tw-border-amber-400/60 tw-text-amber-100",
  // The theme defines red as one colour with no shades, so shade classes
  // such as red-400 produce nothing here.
  alert: "tw-border-red/70 tw-bg-red/10 tw-text-iron-50",
} as const;

/** Identifies a state for "until the state changes" (dismissal, problems). */
export const desktopUpdateStateKey = (state: DesktopUpdateState): string =>
  `${state.id}:${state.version ?? ""}:${state.mustUpdate === true ? "must" : ""}`;

/**
 * "Update now", "Try again" and "Restart to update", with what to say when
 * the app does not go ahead. The app's own reason is shown as it gives it
 * (for example "Please wait a moment and try again."), never as a failed
 * update, and nothing is retried by itself. A problem belongs to the state
 * it happened in and is gone once the state changes.
 */
export function useDesktopUpdateActions(locale: Locale, stateKey: string) {
  const [problem, setProblem] = useState<{
    readonly key: string;
    readonly text: string;
  } | null>(null);
  // What the app is doing after it took "Update now" / "Try again", until
  // its state says more.
  const [progress, setProgress] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  // Feedback belongs to one state: a new state clears it, and an answer to
  // an action taken before any state change is dropped, even if the same
  // state comes back (each change starts a new generation).
  const generation = useRef(0);
  const [seenKey, setSeenKey] = useState(stateKey);
  if (seenKey !== stateKey) {
    setSeenKey(stateKey);
    setProblem(null);
    setProgress(null);
    setRequesting(false);
  }
  useLayoutEffect(() => {
    generation.current += 1;
  }, [stateKey]);
  const still = (taken: number) => generation.current === taken;
  const show = (taken: number, key: string, text: string) => {
    if (still(taken)) setProblem({ key, text });
  };

  /**
   * `followVersion`: the notice follows this release's download as started
   * here; a refusal forgets that, but only this request's own record.
   */
  const update = (followVersion?: string | null) => {
    const key = stateKey;
    const taken = generation.current;
    const mark = followVersion
      ? noteDesktopUpdateStartedHere(followVersion)
      : null;
    const forget = () => {
      if (mark) forgetDesktopUpdateStartedHere(mark);
    };
    setProblem(null);
    setProgress(null);
    setRequesting(true);
    startDesktopUpdate()
      .then((reason) => {
        if (reason === null) {
          if (still(taken)) setProgress(key);
          return;
        }
        // Refused: no download started from here after all.
        forget();
        show(
          taken,
          key,
          reason || t(locale, "desktop.update.updateNotStarted")
        );
      })
      .catch(() => {
        forget();
        show(taken, key, t(locale, "desktop.update.updateNotStarted"));
      })
      .finally(() => {
        if (still(taken)) setRequesting(false);
      });
  };

  const restart = () => {
    const key = stateKey;
    const taken = generation.current;
    setProblem(null);
    restartDesktopToUpdate()
      .then((reason) => {
        if (reason === null) return;
        show(
          taken,
          key,
          reason
            ? t(locale, "desktop.update.restartFailedReason", { reason })
            : t(locale, "desktop.update.restartFailed")
        );
      })
      .catch(() => show(taken, key, t(locale, "desktop.update.restartFailed")));
  };

  return {
    updating: requesting,
    problem: problem?.key === stateKey ? problem.text : null,
    progress:
      progress === stateKey ? t(locale, "desktop.update.requested") : null,
    /**
     * Starts another action (a settings change): clears feedback and
     * returns how to report its problem, which is dropped if the state has
     * changed since.
     */
    beginAction: () => {
      setProblem(null);
      const key = stateKey;
      const taken = generation.current;
      return (text: string) => show(taken, key, text);
    },
    update,
    restart,
  };
}

export function desktopUpdatePrimaryAction(
  state: DesktopUpdateState,
  offerUpdate: boolean,
  onUpdate: () => void,
  onRestart: () => void
) {
  if (offerUpdate)
    return { label: "desktop.update.updateNow", run: onUpdate } as const;
  if (state.id === "U8")
    return { label: "desktop.update.restart", run: onRestart } as const;
  if (state.id === "U11" && state.state !== "went_back") {
    return { label: "desktop.update.tryAgain", run: onUpdate } as const;
  }
  return null;
}

/** The state's own action, by the names the release standard gives them. */
export function DesktopUpdatePrimaryButtons({
  state,
  offerUpdate,
  locale,
  onUpdate,
  onRestart,
}: {
  readonly state: DesktopUpdateState;
  readonly offerUpdate: boolean;
  readonly locale: Locale;
  readonly onUpdate: () => void;
  readonly onRestart: () => void;
}) {
  const action = desktopUpdatePrimaryAction(
    state,
    offerUpdate,
    onUpdate,
    onRestart
  );
  if (!action) return null;
  return (
    <button type="button" className={UPDATE_PRIMARY_CLASS} onClick={action.run}>
      {t(locale, action.label)}
    </button>
  );
}
