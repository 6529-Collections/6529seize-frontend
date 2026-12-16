"use client";

import { getAddress } from "viem";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDate } from "@/i18n/format";
import "@/i18n/namespaces/browser-wallet-network";
import { t } from "@/i18n/messages";
import type { NetworkWaitingChange } from "@/lib/desktop/wallet-network/names";
import type {
  FeeCurrencyState,
  RecipientState,
  WaitingChangeState,
} from "./useNetworkNames";

/*
 * What the browser wallet page says about its 6529 Network checks: the fee
 * token, a transfer's recipient and the change a cancel names, with Check
 * again after a failed read.
 */

type Locale = ReturnType<typeof useBrowserLocale>;

const WAITING_CHANGE_KEYS = {
  join: "browserConnector.network.names.waitingJoin",
  remove: "browserConnector.network.names.waitingRemove",
  firstPolicy: "browserConnector.network.names.waitingFirstPolicy",
  other: "browserConnector.network.names.waitingOther",
} as const;

/** A day in UTC, as a waiting change applies from 00:00 UTC on it. */
const UTC_DAY: Intl.DateTimeFormatOptions = { dateStyle: "long" };

/**
 * The waiting change a cancel names, as the identity page lists it: what it
 * does and the day it applies.
 */
export function waitingChangeLine(
  locale: Locale,
  change: NetworkWaitingChange
): string {
  return t(locale, WAITING_CHANGE_KEYS[change.kind], {
    wallet: change.wallet === null ? "" : getAddress(change.wallet),
    date: formatUtcDate(locale, change.appliesFromMs, UTC_DAY),
  });
}

/** A red alert box: refusals, failures and a fee token that can't be used. */
export const ALERT_BOX_CLASS =
  "tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-red-500 tw-p-3 tw-text-sm tw-text-red-100";

/**
 * What the page says about the fee token, by state ("same" says nothing). A
 * settle can't continue on the website yet (it has no settle flow), so it
 * says to start again in 6529 Desktop.
 */
export function FeeCurrencyNotice({
  locale,
  state,
  onRetry,
  settle,
}: {
  readonly locale: Locale;
  readonly state: FeeCurrencyState;
  readonly onRetry: () => void;
  readonly settle: boolean;
}) {
  if (state === "checking") {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "browserConnector.network.feeCurrencyChecking")}
      </p>
    );
  }
  if (state === "same") return null;
  return (
    <div role="alert" className={ALERT_BOX_CLASS}>
      <p className="tw-m-0">
        {t(
          locale,
          state === "other"
            ? "browserConnector.network.feeCurrencyOther"
            : "browserConnector.network.feeCurrencyUnavailable"
        )}
      </p>
      {settle && (
        <p className="tw-m-0">
          {t(
            locale,
            // After a failed check the alert also offers Check again.
            state === "unavailable"
              ? "browserConnector.network.feeCurrencySettleAgainRetry"
              : "browserConnector.network.feeCurrencySettleAgain"
          )}
        </p>
      )}
      {state === "unavailable" && (
        <RetryButton locale={locale} onRetry={onRetry} />
      )}
    </div>
  );
}

/** "Check again", inside a red alert box. */
export function RetryButton({
  locale,
  onRetry,
}: {
  readonly locale: Locale;
  readonly onRetry: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onRetry}
      className="tw-border-red-400 tw-text-red-100 tw-min-h-11 tw-self-start tw-rounded-lg tw-border tw-border-solid tw-bg-transparent tw-px-4 tw-py-2 tw-text-sm tw-font-semibold focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
    >
      {t(locale, "browserConnector.network.feeCurrencyRetry")}
    </button>
  );
}

/**
 * What the page says while it checks that a transfer goes to the identity
 * this wallet belongs to, and when it is another identity or can't be
 * checked ("same" says nothing). Only "same" offers to sign.
 */
export function RecipientNotice({
  locale,
  state,
  onRetry,
}: {
  readonly locale: Locale;
  readonly state: RecipientState;
  readonly onRetry: () => void;
}) {
  if (state === "checking") {
    return (
      <output className="tw-m-0 tw-block tw-text-sm tw-text-iron-300">
        {t(locale, "browserConnector.network.recipientChecking")}
      </output>
    );
  }
  if (state === "same") return null;
  return (
    <div role="alert" className={ALERT_BOX_CLASS}>
      <p className="tw-m-0">
        {t(
          locale,
          state === "other"
            ? "browserConnector.network.recipientOther"
            : "browserConnector.network.recipientUnavailable"
        )}
      </p>
      {state === "unavailable" && (
        <RetryButton locale={locale} onRetry={onRetry} />
      )}
    </div>
  );
}

/**
 * What the page says while it reads the change a cancel names, and when the
 * cancel would be refused with its fee charged or can't be checked
 * ("waiting" says nothing here: the names box says what the change is).
 * Only "waiting" offers to sign.
 */
export function WaitingChangeNotice({
  locale,
  state,
  change,
  onRetry,
}: {
  readonly locale: Locale;
  readonly state: WaitingChangeState;
  readonly change: NetworkWaitingChange | null;
  readonly onRetry: () => void;
}) {
  if (state === "none" || state === "waiting") return null;
  if (state === "checking") {
    return (
      <output className="tw-m-0 tw-block tw-text-sm tw-text-iron-300">
        {t(locale, "browserConnector.network.cancelChecking")}
      </output>
    );
  }
  let line: string;
  if (state === "notWaiting") {
    line = t(locale, "browserConnector.network.cancelNotWaiting");
  } else if (state === "late" && change !== null) {
    line = t(locale, "browserConnector.network.cancelLate", {
      date: formatUtcDate(locale, change.appliesFromMs, UTC_DAY),
    });
  } else {
    line = t(locale, "browserConnector.network.cancelUnavailable");
  }
  return (
    <div role="alert" className={ALERT_BOX_CLASS}>
      <p className="tw-m-0">{line}</p>
      {state === "unavailable" && (
        <RetryButton locale={locale} onRetry={onRetry} />
      )}
    </div>
  );
}
