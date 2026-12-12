"use client";

import type { ReactNode } from "react";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
import "@/i18n/namespaces/browser-wallet-network";
import { t } from "@/i18n/messages";
import type { DecisionAdminCheck } from "@/lib/desktop/wallet-network/decisionAdmin";
import type { DecisionAdminState } from "./useDecisionAdminCheck";

type Locale = ReturnType<typeof useBrowserLocale>;

const DATE_TIME: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

const ARCHIVE_KEYS = {
  draft: "browserConnector.network.decision.okArchive.draft",
  published: "browserConnector.network.decision.okArchive.published",
  ended: "browserConnector.network.decision.okArchive.ended",
} as const;

/** What the page read for a change it offers to sign. */
function okLine(
  locale: Locale,
  action: "pause" | "resume" | "archive",
  check: Extract<DecisionAdminCheck, { kind: "ok" }>
): string {
  if (action === "resume" && check.pause !== null) {
    return t(
      locale,
      check.pause.started
        ? "browserConnector.network.decision.okResumeRunning"
        : "browserConnector.network.decision.okResumeFuture",
      { date: formatDate(locale, check.pause.start, DATE_TIME) }
    );
  }
  if (action === "archive" && check.status !== "archived") {
    return t(locale, ARCHIVE_KEYS[check.status]);
  }
  return t(locale, "browserConnector.network.decision.okPause");
}

/**
 * For a decision's pause, resume or archive: once the page has checked it
 * against the decision on the 6529 Network, what it read; while it checks,
 * why it offers nothing to sign, or that no answer came, what it says
 * instead. Only "ok" offers to sign.
 */
export default function BrowserWalletDecisionAdmin({
  locale,
  action,
  state,
  check,
  alertClassName,
  retry,
}: {
  readonly locale: Locale;
  /** The change signed, or null for any other change. */
  readonly action: "pause" | "resume" | "archive" | null;
  readonly state: DecisionAdminState;
  readonly check: DecisionAdminCheck | null;
  /** The page's red alert box. */
  readonly alertClassName: string;
  /** The page's "Check again" button, shown after a failed check. */
  readonly retry: ReactNode;
}) {
  if (state === "none" || action === null) return null;
  if (state === "checking" || check === null) {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "browserConnector.network.decision.checking")}
      </p>
    );
  }
  if (check.kind === "ok") {
    return (
      <p className="tw-m-0 tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm tw-text-iron-100">
        {okLine(locale, action, check)}
      </p>
    );
  }
  const time =
    "resultAt" in check && check.resultAt !== null
      ? formatDate(locale, check.resultAt, { timeStyle: "short" })
      : "";
  return (
    <div role="alert" className={alertClassName}>
      <p className="tw-m-0">
        {t(locale, `browserConnector.network.decision.${check.kind}`, {
          time,
        })}
      </p>
      {check.kind === "unavailable" && retry}
    </div>
  );
}
