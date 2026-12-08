"use client";

import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  ChainControlChange,
  ChainLapsedControlChange,
} from "@/lib/chain-identity/gateway";
import { appliesOnText, utcDayText } from "./controlWords";
import type { IdentityNames } from "./joinRelayOutcome";

/**
 * The joining wallet's card: where its signed join stands. Waiting for its
 * day, lapsed on it, gone without a record, and what Send again gave, until
 * the lapsed or gone line takes its place.
 */
export default function JoinCardLines({
  locale,
  names,
  waitingChange,
  lapsedJoin,
  gone,
  resendText,
}: {
  readonly locale: SupportedLocale;
  readonly names: IdentityNames;
  readonly waitingChange: ChainControlChange | null;
  readonly lapsedJoin: ChainLapsedControlChange | null;
  readonly gone: boolean;
  readonly resendText: string | null;
}) {
  return (
    <>
      {waitingChange && (
        <p
          role="status"
          className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-200"
        >
          {t(locale, "chainIdentity.requests.joinWaiting", {
            identity: names.mid,
            date: appliesOnText(locale, waitingChange.dueMs),
          })}
        </p>
      )}
      {lapsedJoin && (
        <p
          role="status"
          className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-200"
        >
          {t(locale, "chainIdentity.requests.joinLapsed", {
            identity: names.mid,
            date: utcDayText(locale, lapsedJoin.lapsedMs),
          })}
        </p>
      )}
      {gone && (
        <p
          role="status"
          className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-200"
        >
          {t(locale, "chainIdentity.requests.joinGone", {
            identity: names.mid,
          })}
        </p>
      )}
      {resendText && !lapsedJoin && !gone && (
        <p
          role="status"
          className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-300"
        >
          {resendText}
        </p>
      )}
    </>
  );
}
