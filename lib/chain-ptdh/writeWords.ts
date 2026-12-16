import {
  chainFailureText,
  chainRefusalName,
} from "@/components/chain-identity/chainErrorMessage";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/proxy-tdh";
import {
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import type { PtdhGrant, PtdhScope } from "./gateway";
import type { PtdhSignStop, PtdhWriteOp } from "./signRules";
import { dayText, listWords, scopeWords, shortOf, tdhText } from "./words";

/**
 * Proxy TDH's changes in words, as the validator's own screens say them
 * (node-ui `ptdh.js`: lendSentences, takeBackSentences, the end date's
 * sentence, PTDH_WORDS and lentTdhStop), with this site's names: the
 * identity that granted it, and the proxy.
 */

/** The chain's proxy TDH refusals this page words itself. */
const REFUSALS: ReadonlySet<string> = new Set([
  "PTDH_RATE_INVALID",
  "PTDH_RATE_CATEGORY",
  "PTDH_RATE_TARGET",
  "PTDH_RATE_VALUE",
  "PTDH_RATE_UNCHANGED",
  "PTDH_RATE_UNAVAILABLE",
  "PTDH_OUT_OF_SCOPE",
  "SELF_RATING",
  "PTDH_RATING_NOT_OURS",
  "PTDH_CHANGED",
  "PTDH_CAP",
  "PTDH_GRANT_ABSENT",
  "PTDH_NOT_GRANTEE",
  "PTDH_LAPSED",
  "PTDH_NOT_LIVE",
  "PTDH_NOT_PARTY",
  "PTDH_SCOPE_TARGET",
  "PTDH_SCOPE_OVERLAP",
  "PTDH_TOO_MANY",
  "PTDH_END_DAY",
  "PTDH_SELF_GRANT",
  "PTDH_GRANTEE_KIND",
  "PTDH_REDUCTION_UNDER_WAY",
  "PTDH_VOTES_NOT_OPEN",
  "PTDH_CAP_REP",
  "PTDH_CAP_NIC",
  "PTDH_CAP_WAVE_REP",
]);

/**
 * What the page says after a change didn't go through: the chain's proxy
 * TDH refusals in plain words, and whether the fee was still paid, as the
 * site says it for every change; any other failure as the site words it.
 */
export function ptdhFailureText(
  locale: SupportedLocale,
  error: unknown
): string {
  const name = chainRefusalName(error);
  if (name === null || !REFUSALS.has(name)) {
    return chainFailureText(locale, error);
  }
  const reason = t(locale, `proxyTdh.refused.${name}` as MessageKey);
  if (isRefusedNotFinal(error)) {
    return reason;
  }
  return error instanceof ChainOperationError && error.reason === "failed"
    ? t(locale, "chainIdentity.action.failedCharged", { reason })
    : t(locale, "chainIdentity.action.failed", { reason });
}

/** Why the connected wallet can't sign `op` alone, in words. */
export function signStopText(
  locale: SupportedLocale,
  op: PtdhWriteOp,
  stop: PtdhSignStop
): string {
  const what = t(locale, `proxyTdh.rules.what.${op}` as MessageKey);
  switch (stop.kind) {
    case "unread":
      return t(locale, "proxyTdh.rules.unread");
    case "identityNoRule":
      return t(locale, "proxyTdh.rules.identityNoRule", { what });
    case "identityRules":
      return stop.alone.length === 0
        ? t(locale, "proxyTdh.rules.identity", { what })
        : t(locale, "proxyTdh.rules.identityAlone", {
            what,
            wallets: listWords(locale, stop.alone.map(shortOf)),
          });
    case "walletRules":
      return t(locale, "proxyTdh.rules.wallet", { what });
  }
}

/** The rating families a scope counts in, in words: "REP and NIC". */
function ratingWords(
  locale: SupportedLocale,
  families: PtdhScope["families"]
): string[] {
  return [
    families.rep ? t(locale, "proxyTdh.words.rep") : null,
    families.nic ? t(locale, "proxyTdh.words.nic") : null,
    families.waveRep ? t(locale, "proxyTdh.words.waveRep") : null,
  ].filter((word): word is string => word !== null);
}

/**
 * What a grant does, said before the wallet signs: who can use how much of
 * the identity's TDH, for what and until when, and what it changes for
 * the identity that grants it.
 */
export function grantSentences(
  locale: SupportedLocale,
  input: {
    readonly name: string;
    readonly amount: bigint;
    readonly scope: PtdhScope;
    readonly endDay: number;
  }
): string[] {
  const amount = tdhText(locale, input.amount.toString());
  const out = [
    t(locale, "proxyTdh.grant.does", {
      name: input.name,
      amount,
      scope: scopeWords(locale, input.scope),
      date: dayText(locale, input.endDay),
    }),
  ];
  if (input.scope.families.decisions) {
    out.push(t(locale, "proxyTdh.grant.doesVotes", { amount }));
  }
  const rates = ratingWords(locale, input.scope.families);
  if (rates.length > 0) {
    out.push(
      t(
        locale,
        rates.length > 1
          ? "proxyTdh.grant.doesRatesMany"
          : "proxyTdh.grant.doesRatesOne",
        { matters: listWords(locale, rates), amount }
      )
    );
  }
  out.push(t(locale, "proxyTdh.grant.doesEnd"));
  return out;
}

/** What the proxy can no longer do with a grant: vote, rate, or both. */
function lostVerbs(locale: SupportedLocale, grant: PtdhGrant): string {
  const { families } = grant.scope;
  const vote = families.decisions;
  const rate = families.rep || families.nic || families.waveRep;
  if (vote && rate) {
    return t(locale, "proxyTdh.end.verb.voteOrRate");
  }
  return t(locale, vote ? "proxyTdh.end.verb.vote" : "proxyTdh.end.verb.rate");
}

/**
 * What ending a proxy does, from the side that ends it: what ends, who
 * loses it, and what comes back to the identity that granted it (P65 7:
 * the proxy loses it at once; votes count again after the next daily TDH
 * update, the room to rate at once; ratings made with it stay).
 */
export function endSentences(
  locale: SupportedLocale,
  input: {
    readonly side: "granted" | "held";
    readonly grant: PtdhGrant;
    /** The proxy on the granted side, the identity that granted it else. */
    readonly name: string;
  }
): string[] {
  const { grant, name } = input;
  const amount = tdhText(locale, grant.amount);
  const scope = scopeWords(locale, grant.scope);
  const verbs = lostVerbs(locale, grant);
  const { families } = grant.scope;
  const rates = ratingWords(locale, families);
  if (input.side === "held") {
    return [
      t(locale, "proxyTdh.end.held", { amount, name, scope }),
      t(locale, "proxyTdh.end.heldLoses", { verbs }),
      ...(rates.length > 0
        ? [t(locale, "proxyTdh.end.heldRatingsStay", { name })]
        : []),
    ];
  }
  const out = [
    t(locale, "proxyTdh.end.granted", { amount, name, scope }),
    t(locale, "proxyTdh.end.grantedLoses", { name, verbs }),
  ];
  if (families.decisions && !grant.votesEnded) {
    out.push(
      t(
        locale,
        grant.status === "pending"
          ? "proxyTdh.end.notStarted"
          : "proxyTdh.end.votesBack"
      )
    );
  }
  if (rates.length > 0) {
    out.push(
      t(
        locale,
        rates.length > 1
          ? "proxyTdh.end.ratesBackMany"
          : "proxyTdh.end.ratesBackOne",
        { matters: listWords(locale, rates) }
      )
    );
    out.push(t(locale, "proxyTdh.end.ratingsStay"));
  }
  return out;
}

/** A new end date, said before the wallet signs. */
export function endSetSentence(
  locale: SupportedLocale,
  input: {
    readonly side: "granted" | "held";
    readonly grant: PtdhGrant;
    readonly name: string;
    readonly endDay: number;
  }
): string {
  const { grant } = input;
  return t(
    locale,
    input.side === "granted"
      ? "proxyTdh.endSet.granted"
      : "proxyTdh.endSet.held",
    {
      amount: tdhText(locale, grant.amount),
      name: input.name,
      scope: scopeWords(locale, grant.scope),
      date: dayText(locale, input.endDay),
      was: dayText(locale, grant.endDay),
    }
  );
}
