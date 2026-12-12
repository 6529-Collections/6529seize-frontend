import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import { dayText, figureText } from "./format";
import { decimalOf, key, say, untilPart, words } from "./parts";
import {
  accountOfWord,
  type BodyReader,
  type OpWords,
  type RecordPart,
  type RecordSay,
  type SayContext,
} from "./types";

/**
 * Proxy TDH: the records of a grant, its revoke and a new end day. A
 * proxy's ratings (PTDH_RATE) are with the other ratings, in identity.ts.
 * Words in i18n/messages/transactions.records.identity.en-US.json.
 */

// ------------------------------------------------------------- proxy TDH

/** GrantScope.flags (chain codec GRANT_SCOPE_FLAG). */
const FLAG = { UNLIMITED: 1, NIC: 2, REP: 4, DECISIONS: 8, WAVE_REP: 16 };

const listLength = (
  scope: Readonly<Record<string, unknown>>,
  name: string
): number => {
  const list = scope[name];
  return Array.isArray(list) ? list.length : 0;
};

/**
 * What a proxy covers, in words: everything, or each part, counted
 * ("votes in the decisions of 2 waves", "REP in one category", "NIC").
 */
export function coversText(
  locale: SupportedLocale,
  scope: unknown
): string | null {
  if (typeof scope !== "object" || scope === null || Array.isArray(scope)) {
    return null;
  }
  const s = scope as Readonly<Record<string, unknown>>;
  const flags = Number(s["flags"]);
  if (!Number.isInteger(flags)) {
    return null;
  }
  const covers = (rest: string, count?: number): string =>
    t(
      locale,
      key("PTDH_GRANT", `covers.${rest}${count === 1 ? ".one" : ""}`),
      count === undefined ? {} : { count: figureText(locale, BigInt(count)) }
    );
  if ((flags & FLAG.UNLIMITED) !== 0) {
    return covers("everything");
  }
  const parts: string[] = [];
  if ((flags & FLAG.DECISIONS) !== 0) {
    parts.push(covers("decisionsAll"));
  }
  for (const name of ["waves", "decisions"] as const) {
    const n = listLength(s, name);
    if (n > 0) {
      parts.push(covers(name, n));
    }
  }
  if ((flags & FLAG.REP) !== 0) {
    parts.push(covers("repAll"));
  }
  const categories = listLength(s, "categories");
  if (categories > 0) {
    parts.push(covers("categories", categories));
  }
  if ((flags & FLAG.NIC) !== 0) {
    parts.push(covers("nic"));
  }
  if ((flags & FLAG.WAVE_REP) !== 0) {
    parts.push(covers("waveRepAll"));
  }
  const repWaves = listLength(s, "repWaves");
  if (repWaves > 0) {
    parts.push(covers("repWaves", repWaves));
  }
  return parts.length === 0
    ? null
    : new Intl.ListFormat(locale, { type: "conjunction" }).format(parts);
}

/**
 * A grant's recipients: the one by its account, or how many there are.
 */
function granteesPart(
  value: unknown,
  locale: SupportedLocale
): RecordPart | null {
  const list: unknown = value;
  if (!Array.isArray(list) || list.length === 0) {
    return null;
  }
  if (list.length > 1) {
    return words("transactions.records.words.recipients", {
      count: figureText(locale, BigInt(list.length)),
    });
  }
  const only: unknown = (list as readonly unknown[])[0];
  const id =
    typeof only === "object" && only !== null && "id" in only ? only.id : null;
  return typeof id === "string" && /^0x[0-9a-fA-F]{64}$/.test(id)
    ? { account: accountOfWord(id.toLowerCase()) }
    : null;
}

/** PtdhGrantee: an identity by its id, or a wallet as its address word. */
function granteesOf(body: BodyReader): RecordPart[] | null {
  const list = body.list("grantees");
  if (list === null || list.length === 0) {
    return null;
  }
  const out: RecordPart[] = [];
  for (const g of list) {
    const id =
      typeof g === "object" && g !== null
        ? (g as { readonly id?: unknown }).id
        : null;
    if (typeof id !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(id)) {
      return null;
    }
    out.push({ account: accountOfWord(id.toLowerCase()) });
  }
  return out;
}

function amountsOf(body: BodyReader): bigint[] | null {
  const out: bigint[] = [];
  for (const a of body.list("amounts") ?? []) {
    const n = decimalOf(a);
    if (n === null) {
      return null;
    }
    out.push(n);
  }
  return out.length === 0 ? null : out;
}

/**
 * PTDH_GRANT: how much, to whom, for what, until when. One amount for
 * every grantee, or one each.
 */
function ptdhGrantSays(body: BodyReader, ctx: SayContext): RecordSay | null {
  const grantees = granteesOf(body);
  const amounts = amountsOf(body);
  if (
    grantees === null ||
    amounts === null ||
    (amounts.length !== 1 && amounts.length !== grantees.length)
  ) {
    return null;
  }
  const end = body.int("endDay");
  const until = untilPart(
    end !== null && end > 0n ? dayText(ctx.locale, end) : null
  );
  const covers =
    coversText(ctx.locale, body.raw("scope")) ??
    t(ctx.locale, key("PTDH_GRANT", "covers.unknown"));
  const first = amounts[0] ?? 0n;
  if (grantees.length === 1) {
    return say("one", {
      amount: figureText(ctx.locale, first),
      grantee: grantees[0] as RecordPart,
      covers,
      until,
    });
  }
  const count = figureText(ctx.locale, BigInt(grantees.length));
  if (amounts.length === 1 || amounts.every((a) => a === first)) {
    return say("each", {
      amount: figureText(ctx.locale, first),
      count,
      covers,
      until,
    });
  }
  return say("many", {
    amount: figureText(
      ctx.locale,
      amounts.reduce((sum, a) => sum + a, 0n)
    ),
    count,
    covers,
    until,
  });
}

function ptdhRevokeSays(body: BodyReader, ctx: SayContext): RecordSay | null {
  const n = body.list("grantIds")?.length ?? 0;
  return n > 1
    ? say("many", { count: figureText(ctx.locale, BigInt(n)) })
    : null;
}

/** PTDH_END_SET: a new end day, or 0 for none. */
function ptdhEndSays(body: BodyReader, ctx: SayContext): RecordSay | null {
  const end = body.int("endDay");
  if (end === 0n) {
    return say("none", {});
  }
  return end !== null && end > 0n
    ? say("day", { day: dayText(ctx.locale, end) })
    : null;
}

export const PTDH_RECORDS: Readonly<Record<string, OpWords>> = {
  PTDH_GRANT: {
    group: "identity",
    variants: ["one", "each", "many"],
    says: ptdhGrantSays,
    fields: {
      scope: {
        show: "text",
        label: key("PTDH_GRANT", "fields.scope"),
        format: (value, ctx) => coversText(ctx.locale, value),
      },
      grantees: {
        show: "count",
        label: key("PTDH_GRANT", "fields.grantees"),
        format: (value, ctx) => granteesPart(value, ctx.locale),
      },
      amounts: { show: "hidden" },
    },
  },
  PTDH_REVOKE: {
    group: "identity",
    variants: ["many"],
    says: ptdhRevokeSays,
    fields: {
      grantIds: { show: "count", label: key("PTDH_REVOKE", "fields.grantIds") },
    },
  },
  PTDH_END_SET: {
    group: "identity",
    variants: ["day", "none"],
    says: ptdhEndSays,
  },
};
