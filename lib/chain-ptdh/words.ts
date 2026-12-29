import type { Hex } from "viem";
import { formatDecimalString, formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import type { PtdhGrant, PtdhParty, PtdhScope } from "./gateway";

/**
 * Proxy TDH in words, as the validator's own screens say it: ported from
 * 6529validator crates/node-ui/assets/ptdh.js at d46013b1 (tdhText,
 * listWords, scopeParts, statusWords, partyWords), with two changes. A grant
 * starts, and votes count again, "after the next daily TDH update", as the
 * validator's screens are taking too. Amounts and end dates follow the
 * reader's locale. End dates are UTC days, shown without the weekday.
 */

const DAY_MS = 86_400_000;

const lower = (value: string): string => value.toLowerCase();

/** Keep both names with the grant, even when a translation introduces them in a second sentence. */
export function profileGrantText(
  locale: SupportedLocale,
  sender: string,
  recipient: string
) {
  const parts = tRich<string>(locale, "proxyTdh.grant.fromProfile", {
    sender,
    recipient,
  });
  const tail = parts.pop() ?? "";
  // Thai starts the revoke instructions after a space with no punctuation.
  const split = tail.search(/\p{Sentence_Terminal}/u) + 1;
  return {
    grant: parts.join("") + tail.slice(0, split),
    revoke: tail.slice(split).trimStart(),
  };
}

/** An id cut short for a screen: 0x1234…abcd. */
export const shortOf = (id: string): string =>
  id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;

/**
 * A whole TDH amount in the reader's locale: 12,000 in US English, 12.000 in
 * German. "–" for one that isn't a whole number.
 */
export function tdhText(locale: SupportedLocale, amount: string): string {
  return /^\d+$/.test(amount) ? formatDecimalString(locale, amount) : "–";
}

/** "a", "a and b", "a, b and c". */
export function listWords(locale: SupportedLocale, items: readonly string[]) {
  if (items.length < 2) {
    return items.join("");
  }
  return t(locale, "proxyTdh.words.listTwo", {
    first: items.slice(0, -1).join(", "),
    last: items.at(-1) ?? "",
  });
}

/**
 * A TDH day as its UTC date in the reader's locale, with no weekday: Jan 9,
 * 2027 in US English, 9 Jan 2027 in UK English. "–" for a day past any date.
 */
export function dayText(locale: SupportedLocale, day: number): string {
  const time = day * DAY_MS;
  if (!Number.isFinite(new Date(time).getTime())) {
    return "–";
  }
  return formatUtcDate(locale, time);
}

/**
 * The numbers the node gave for waves and decisions, by lowercase id
 * (its waveName and decisionName answers).
 */
type PtdhObjectNames = Readonly<
  Record<string, { readonly number: number | null }>
>;

/** A wave or a decision: "wave 12", else "wave 0x1234…abcd". */
function objectWords(
  locale: SupportedLocale,
  kind: "wave" | "decision",
  id: Hex,
  names: PtdhObjectNames
): string {
  const number = names[lower(id)]?.number;
  return t(locale, `proxyTdh.words.${kind}`, {
    id: number ?? shortOf(id),
  });
}

/**
 * What a scope covers, as phrases: "votes in every wave decision", "REP in
 * Art", "NIC". All votes and ratings is one phrase of its own.
 */
export function scopeParts(
  locale: SupportedLocale,
  scope: PtdhScope,
  names: PtdhObjectNames = {}
): string[] {
  if (scope.unlimited) {
    return [t(locale, "proxyTdh.words.everything")];
  }
  const parts: string[] = [];
  if (scope.allDecisions) {
    parts.push(t(locale, "proxyTdh.words.allDecisions"));
  }
  const waves = scope.waves.map((wave) =>
    t(locale, "proxyTdh.words.waveDecisions", {
      wave: objectWords(locale, "wave", wave, names),
    })
  );
  if (waves.length > 0) {
    parts.push(
      t(locale, "proxyTdh.words.votesIn", {
        objects: listWords(locale, waves),
      })
    );
  }
  const decisions = scope.decisions.map((decision) =>
    objectWords(locale, "decision", decision, names)
  );
  if (decisions.length > 0) {
    parts.push(
      t(locale, "proxyTdh.words.votesIn", {
        objects: listWords(locale, decisions),
      })
    );
  }
  if (scope.repAnyCategory) {
    parts.push(t(locale, "proxyTdh.words.repAnyCategory"));
  }
  const categories = scope.repCategories.map(
    (category) => category.name ?? t(locale, "proxyTdh.words.aCategory")
  );
  if (categories.length > 0) {
    parts.push(
      t(locale, "proxyTdh.words.repIn", {
        categories: listWords(locale, categories),
      })
    );
  }
  if (scope.nic) {
    parts.push(t(locale, "proxyTdh.words.nic"));
  }
  if (scope.waveRepAnyWave) {
    parts.push(t(locale, "proxyTdh.words.waveRepAnyWave"));
  }
  const repWaves = scope.waveRepWaves.map((wave) =>
    objectWords(locale, "wave", wave, names)
  );
  if (repWaves.length > 0) {
    parts.push(
      t(locale, "proxyTdh.words.waveRepIn", {
        waves: listWords(locale, repWaves),
      })
    );
  }
  return parts;
}

export const scopeWords = (
  locale: SupportedLocale,
  scope: PtdhScope,
  names: PtdhObjectNames = {}
): string => listWords(locale, scopeParts(locale, scope, names));

/**
 * A grant's status. A grant that covers votes starts after the next daily
 * TDH update; one for ratings only is active at once (the chain never
 * makes it pending), so it never shows the pending words. For the grantor,
 * an ended grant that covered votes says when those votes count again.
 */
export function statusWords(
  locale: SupportedLocale,
  grant: Pick<PtdhGrant, "status" | "scope" | "votesEnded">,
  isGiver: boolean
): string {
  if (grant.status === "pending") {
    return grant.scope.families.decisions
      ? t(locale, "proxyTdh.status.pending")
      : t(locale, "proxyTdh.status.active");
  }
  if (grant.status === "ended") {
    return isGiver && grant.scope.families.decisions && !grant.votesEnded
      ? t(locale, "proxyTdh.status.endedVotes")
      : t(locale, "proxyTdh.status.ended");
  }
  return t(locale, "proxyTdh.status.active");
}

/**
 * Who made or holds a grant, as the node names them: the handle when the
 * page knows it, else "identity 0x1234…abcd" or "wallet 0x1234…abcd".
 */
export function partyWords(
  locale: SupportedLocale,
  party: PtdhParty | null,
  handleOf: (principalId: Hex) => string | null = () => null
): string {
  if (party === null) {
    return t(locale, "proxyTdh.words.someone");
  }
  if (party.kind === "wallet") {
    return t(locale, "proxyTdh.words.wallet", {
      wallet: shortOf(party.wallet ?? ""),
    });
  }
  const principalId = party.principalId;
  if (principalId === null) {
    return t(locale, "proxyTdh.words.someone");
  }
  return (
    handleOf(principalId) ??
    t(locale, "proxyTdh.words.identity", { id: shortOf(principalId) })
  );
}

/** The identity that made a grant. */
export const giverWords = (
  locale: SupportedLocale,
  grant: Pick<PtdhGrant, "grantor">,
  handleOf?: (principalId: Hex) => string | null
): string =>
  partyWords(
    locale,
    { kind: "identity", principalId: grant.grantor, wallet: null },
    handleOf
  );

/** Whether a grant can still be ended (PTDH_REVOKE refuses an ended one). */
export const isLive = (grant: Pick<PtdhGrant, "status">): boolean =>
  grant.status === "pending" || grant.status === "active";
