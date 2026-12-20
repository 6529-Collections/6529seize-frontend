"use client";

import "@/i18n/namespaces/provenance-explorer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { CheckOutcome, CheckStatus } from "@/lib/provenance-site/explorer";
import { HINT } from "../../_components/ui";
import {
  REASON_KEYS,
  STATUS_KEYS,
  hostOf,
  integer,
  pluralKey,
} from "./explorerText";

export type CheckState =
  | { readonly phase: "idle" }
  | { readonly phase: "checking" }
  | { readonly phase: "done"; readonly outcome: CheckOutcome };

const TONE: Record<CheckStatus | "notChecked", string> = {
  matches: "tw-border-green-500/50 tw-bg-green-500/10 tw-text-green-100",
  mismatch: "tw-border-red-500/50 tw-bg-red-500/10 tw-text-red-100",
  unfetchable: "tw-border-yellow-500/40 tw-bg-yellow-500/10 tw-text-yellow-100",
  uncheckable: "tw-border-iron-600 tw-bg-iron-800/60 tw-text-iron-200",
  notChecked: "tw-border-iron-700 tw-bg-transparent tw-text-iron-300",
};

const BADGE =
  "tw-inline-flex tw-items-center tw-rounded-full tw-border tw-border-solid tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-semibold";

/** The status word for a check, from the page's fixed set. */
export function CheckBadge({ state }: Readonly<{ state: CheckState }>) {
  const locale = useBrowserLocale();
  if (state.phase === "checking") {
    return (
      <span className={`${BADGE} ${TONE.notChecked}`}>
        {t(locale, "provenance.explorer.check.checking")}
      </span>
    );
  }
  const key = state.phase === "done" ? state.outcome.status : "notChecked";
  return (
    <span className={`${BADGE} ${TONE[key]}`}>
      {t(locale, STATUS_KEYS[key])}
    </span>
  );
}

/** What a finished check found, with the gateway that answered and the start of the content. */
export function CheckDetail({ state }: Readonly<{ state: CheckState }>) {
  const locale = useBrowserLocale();
  if (state.phase !== "done") return null;
  const { outcome } = state;
  return (
    <div className="tw-flex tw-flex-col tw-gap-1">
      <p className={HINT}>{t(locale, REASON_KEYS[outcome.reason])}</p>
      {outcome.url === undefined || outcome.size === undefined ? null : (
        <p className={HINT}>
          {t(
            locale,
            pluralKey(locale, outcome.size, {
              one: "provenance.explorer.check.sourceOne",
              other: "provenance.explorer.check.source",
            }),
            { size: integer(locale, outcome.size), host: hostOf(outcome.url) }
          )}
        </p>
      )}
      {outcome.preview === undefined ? null : (
        <details className="tw-text-xs tw-text-iron-300">
          <summary className="tw-cursor-pointer tw-text-iron-200">
            {t(locale, "provenance.explorer.check.preview")}
          </summary>
          <pre className="tw-mt-2 tw-max-h-64 tw-overflow-auto tw-whitespace-pre-wrap tw-break-words tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-font-mono tw-text-xs tw-text-iron-200">
            {outcome.preview}
          </pre>
        </details>
      )}
    </div>
  );
}
