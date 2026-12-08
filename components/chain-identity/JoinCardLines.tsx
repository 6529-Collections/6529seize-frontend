"use client";

import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  lapseReason,
  type LapseReason,
} from "@/lib/chain-identity/controlChanges";
import type {
  ChainControlChange,
  ChainLapsedControlChange,
} from "@/lib/chain-identity/gateway";
import { appliesOnText, utcDayText } from "./controlWords";
import type { IdentityNames } from "./joinRelayOutcome";

/**
 * Why a join lapsed, for the joining wallet: what it can do next, or that
 * there's nothing to do. `start`: the identity's name starts the sentence.
 * A join lapses with no other codes but wallet rules, which can be the
 * asking wallet's or this wallet's own: no one next step fits, so that
 * code, like one not known here, keeps the line with no reason.
 */
const JOIN_LAPSED_REASONS: Partial<
  Readonly<Record<LapseReason, { key: MessageKey; start: boolean }>>
> = {
  identity: {
    key: "chainIdentity.requests.lapsedReason.identity",
    start: true,
  },
  policy: { key: "chainIdentity.requests.lapsedReason.policy", start: true },
  proposer: {
    key: "chainIdentity.requests.lapsedReason.proposer",
    start: false,
  },
  walletBound: {
    key: "chainIdentity.requests.lapsedReason.walletBound",
    start: false,
  },
  rejoinWait: {
    key: "chainIdentity.requests.lapsedReason.rejoinWait",
    start: false,
  },
  identityFull: {
    key: "chainIdentity.requests.lapsedReason.identityFull",
    start: true,
  },
};

/** The joining wallet's reason for a lapsed join; null with none for it. */
function joinLapsedReasonText(
  locale: SupportedLocale,
  reasonCode: number,
  names: IdentityNames
): string | null {
  const reason = lapseReason(reasonCode);
  const words = reason === null ? undefined : JOIN_LAPSED_REASONS[reason];
  if (words === undefined) {
    return null;
  }
  return t(locale, words.key, {
    identity: words.start ? names.start : names.mid,
  });
}

/**
 * The joining wallet's card: where its signed join stands. Waiting for its
 * day, lapsed on it (with why, where this wallet has a next step or none
 * to take), gone without a record, and what Send again gave, until the
 * lapsed or gone line takes its place.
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
  const lapsedReason =
    lapsedJoin === null
      ? null
      : joinLapsedReasonText(locale, lapsedJoin.reasonCode, names);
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
          <span>
            {t(locale, "chainIdentity.requests.joinLapsed", {
              identity: names.mid,
              date: utcDayText(locale, lapsedJoin.lapsedMs),
            })}
          </span>
          {lapsedReason !== null && (
            <>
              {" "}
              <span>{lapsedReason}</span>
            </>
          )}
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
