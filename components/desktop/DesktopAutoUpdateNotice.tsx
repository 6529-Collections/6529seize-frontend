"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDateTime } from "@/i18n/format";
import { t } from "@/i18n/messages";
import {
  type DesktopUpdateState,
  desktopUpdateTone,
} from "@/lib/desktop/updateState";
import { getDesktopUpdateStartedHere } from "@/services/desktop/desktopUpdateState";
import {
  DesktopUpdatePrimaryButtons,
  desktopUpdateStateKey,
  UPDATE_SECONDARY_CLASS,
  UPDATE_TONE_CLASS,
  useDesktopUpdateActions,
} from "./desktopUpdateActions";

const NOTICE_CLASS =
  "tw-fixed tw-inset-x-4 tw-bottom-4 tw-z-[1000] tw-rounded-xl tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-950 tw-p-4 tw-text-white tw-shadow-xl sm:tw-inset-x-auto sm:tw-bottom-6 sm:tw-right-6 sm:tw-w-96";

/** States that ask something of the person, so the notice shows them. */
const NOTICE_STATES = new Set(["U4", "U5", "U8", "U11", "U12"]);
/** States with a release to download by hand ("Update now"). */
const OFFERS_UPDATE = new Set(["U4", "U5", "U12"]);

/** The app's sentence for a state, in the look the standard gives it. */
function DesktopUpdateHeadline({
  state,
  locale,
}: {
  readonly state: DesktopUpdateState;
  readonly locale: ReturnType<typeof useBrowserLocale>;
}) {
  const tone = desktopUpdateTone(state);
  const lastChecked =
    state.checkedAt !== null && state.id !== "U1"
      ? t(locale, "desktop.update.lastChecked", {
          time: formatUtcDateTime(locale, state.checkedAt * 1000),
        })
      : null;
  return (
    <div
      className={`tw-rounded-lg tw-border tw-border-solid tw-p-3 ${UPDATE_TONE_CLASS[tone]}`}
    >
      <p className="tw-m-0 tw-text-sm tw-font-semibold">{state.headline}</p>
      {state.note && (
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-300">
          {state.note}
        </p>
      )}
      {lastChecked && (
        <p
          className={`tw-m-0 tw-mt-1 tw-text-xs ${
            // The red tint lightens the box, so the dimmer grey would lose contrast.
            tone === "alert" ? "tw-text-iron-300" : "tw-text-iron-400"
          }`}
        >
          {lastChecked}
        </p>
      )}
    </div>
  );
}

/**
 * The update notice for 6529 Desktop builds that install their own updates,
 * driven by the state the app reports. It shows a newer release, an urgent
 * or unsafe one, a downloaded one ("Restart to update") and a failed one
 * ("Try again"), in the app's words, and follows a download started from
 * it. "Not now" hides it until the state changes; urgent and unsafe states
 * stay until they clear (release standard R54). Background checks and
 * downloads stay quiet.
 */
export default function DesktopAutoUpdateNotice({
  state,
}: {
  readonly state: DesktopUpdateState | null;
}) {
  const locale = useBrowserLocale();
  const messageId = useId();
  const key = state ? desktopUpdateStateKey(state) : "";
  const actions = useDesktopUpdateActions(locale, key);
  const sectionRef = useRef<HTMLElement>(null);
  const messageRef = useRef<HTMLOutputElement>(null);
  const focusMessageNext = useRef(false);
  // "Not now" lasts until the state changes, even if it later comes back.
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setDismissed(null);
  }

  // The buttons change with the state; keep keyboard focus in the notice by
  // moving it to the message when the focused button goes away.
  useEffect(() => {
    if (!focusMessageNext.current) return;
    focusMessageNext.current = false;
    // Only when focus went with the button (it is back on the page body):
    // never pull it from wherever the person moved it, in the notice or not.
    const active = document.activeElement;
    const lost = active === null || active === document.body;
    if (lost) messageRef.current?.focus();
  }, [key]);

  // A refused action keeps its button: nothing to move focus from later.
  useEffect(() => {
    if (actions.problem !== null) focusMessageNext.current = false;
  }, [actions.problem]);

  if (!state) return null;
  const followingDownload =
    state.id === "U7" &&
    state.version !== null &&
    getDesktopUpdateStartedHere() === state.version;
  if ((!NOTICE_STATES.has(state.id) && !followingDownload) || dismissed === key)
    return null;

  const red = desktopUpdateTone(state) === "alert";
  const offerUpdate = OFFERS_UPDATE.has(state.id) && state.version !== null;
  const rememberFocus = () => {
    focusMessageNext.current =
      sectionRef.current?.contains(document.activeElement) === true;
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby={messageId}
      className={`tailwind-scope ${NOTICE_CLASS}`}
    >
      <output
        ref={messageRef}
        id={messageId}
        aria-live="polite"
        aria-atomic="true"
        tabIndex={-1}
        className="tw-mb-3 tw-block"
      >
        <DesktopUpdateHeadline state={state} locale={locale} />
        {actions.progress && (
          <span className="tw-mt-2 tw-block tw-text-sm tw-text-iron-300">
            {actions.progress}
          </span>
        )}
      </output>
      <div role="alert" className="tw-mb-3 tw-text-sm empty:tw-hidden">
        {actions.problem}
      </div>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <DesktopUpdatePrimaryButtons
          state={state}
          offerUpdate={offerUpdate}
          locale={locale}
          onUpdate={() => {
            rememberFocus();
            actions.update(state.version);
          }}
          onRestart={() => {
            rememberFocus();
            actions.restart();
          }}
        />
        {!red && !followingDownload && (
          <button
            type="button"
            className={UPDATE_SECONDARY_CLASS}
            onClick={() => setDismissed(key)}
          >
            {t(locale, "desktop.update.notNow")}
          </button>
        )}
      </div>
    </section>
  );
}
