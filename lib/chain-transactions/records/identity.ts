import {
  ALL_USE_CASES,
  SUPPORTED_COLLECTIONS,
} from "@/components/delegation/delegation-constants";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import {
  amountText,
  dayText,
  endsAt,
  figureText,
  isMs,
  msText,
  secondsText,
} from "./format";
import {
  accountOfWord,
  bodyReader,
  type BodyReader,
  type FieldSpec,
  type OpWords,
  type RecordPart,
  type RecordSay,
  type SayContext,
} from "./types";

/**
 * Identity and proxy TDH: the records of the operations that make and
 * change an identity, its handle and details, its wallets, its NFT
 * delegations, its ratings, proxy TDH and the permissions it gives.
 * Words in i18n/messages/transactions.records.identity.en-US.json.
 */

const key = (op: string, rest: string): MessageKey =>
  `transactions.records.${op}.${rest}` as MessageKey;

const say = (
  variant: string,
  values: Readonly<Record<string, RecordPart>>
): RecordSay => ({ variant, values });

const words = (
  k: MessageKey,
  values?: Readonly<Record<string, RecordPart>>
): RecordPart => (values === undefined ? { words: k } : { words: k, values });

const account = (body: BodyReader, name: string): RecordPart | null => {
  const id = body.account(name);
  return id === null ? null : { account: id };
};

/** "with no end date", or "until {time}". */
const untilPart = (time: string | null): RecordPart =>
  time === null
    ? words("transactions.records.words.noEndDate")
    : words("transactions.records.words.until", { time });

// ------------------------------------------------------------- ratings

/** RATING_SET's matter: 1 REP, 2 NIC (identityOps RATING_MATTER). */
const MATTER: Readonly<Record<string, string>> = { "1": "REP", "2": "NIC" };
/** RATING_SET's target kind: 1 an identity, 2 a wave. */
const TARGET_IDENTITY = 1n;
const TARGET_WAVE = 2n;

/**
 * A rating, of an identity or a wave: the value given in its matter, a
 * REP category by its name; 0 takes back what was given before.
 */
function ratingSays(body: BodyReader, ctx: SayContext): RecordSay | null {
  const matter = MATTER[String(body.int("matter"))];
  const value = body.int("value");
  const kind = body.int("targetKind");
  if (matter === undefined || value === null) {
    return null;
  }
  const category = body.text("categoryName") ?? "";
  const what =
    matter === "REP" && category !== ""
      ? words("transactions.records.words.repFor", { category })
      : matter;
  const shown = figureText(ctx.locale, value);
  if (kind === TARGET_WAVE) {
    return value === 0n
      ? say("wave.back", { what })
      : say("wave", { value: shown, what });
  }
  const target = kind === TARGET_IDENTITY ? account(body, "target") : null;
  if (target === null) {
    return null;
  }
  return value === 0n
    ? say("back", { what, target })
    : say("rate", { value: shown, what, target });
}

const RATING_FIELDS: Readonly<Record<string, FieldSpec>> = {
  matter: {
    show: "enum",
    words: {
      "1": "transactions.records.words.rep",
      "2": "transactions.records.words.nic",
    },
  },
  // One "Rated" row: the identity, or "A wave".
  targetKind: {
    show: "enum",
    words: { "2": "transactions.records.words.wave" },
    when: (body) => body.int("targetKind") === TARGET_WAVE,
  },
  target: {
    show: "account",
    when: (body) => body.int("targetKind") === TARGET_IDENTITY,
  },
  category: { show: "hidden" },
  categoryName: {
    show: "text",
    when: (body) => (body.text("categoryName") ?? "") !== "",
  },
  value: { show: "signed" },
};

// ------------------------------------------------------------- delegations

/** NFT delegations' use cases with words of their own. */
const MANAGER_USE_CASE = 998n;
const CONSOLIDATION_USE_CASE = 999n;

const nameOfUseCase = (value: unknown): string | null => {
  const n = Number(value);
  return ALL_USE_CASES.find((u) => u.use_case === n)?.display ?? null;
};

const collectionName = (value: unknown): string | null =>
  typeof value === "string"
    ? (SUPPORTED_COLLECTIONS.find(
        (c) => c.contract.toLowerCase() === value.toLowerCase()
      )?.title ?? null)
    : null;

const decimalOf = (value: unknown): bigint | null => {
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  return typeof value === "string" && /^\d{1,20}$/.test(value)
    ? BigInt(value)
    : null;
};

const DELEGATION_FIELDS: Readonly<Record<string, FieldSpec>> = {
  scope: {
    show: "enum",
    words: {
      "1": "transactions.records.words.scopeIdentity",
      "2": "transactions.records.words.scopeWallet",
    },
  },
  holder: { show: "account" },
  collection: { show: "account", format: (value) => collectionName(value) },
  delegate: { show: "account" },
  useCase: { show: "number", format: (value) => nameOfUseCase(value) },
  allTokens: { show: "yesNo" },
  tokenId: {
    show: "number",
    format: (value) =>
      typeof value === "string" && /^0x[0-9a-fA-F]{1,64}$/.test(value)
        ? BigInt(value).toString()
        : null,
    when: (body) => body.int("allTokens") === 0n,
  },
  expiry: {
    show: "timeS",
    format: (value) => {
      const s = decimalOf(value);
      return s === null || endsAt(s)
        ? null
        : words("transactions.records.words.noEnd");
    },
  },
};

const delegationKind = (body: BodyReader): string => {
  const useCase = body.int("useCase");
  if (useCase === MANAGER_USE_CASE) {
    return "manager";
  }
  return useCase === CONSOLIDATION_USE_CASE ? "consolidation" : "to";
};

/** A delegation given: to whom, of what kind, and until when. */
function delegationSetSays(
  body: BodyReader,
  ctx: SayContext
): RecordSay | null {
  const delegate = account(body, "delegate");
  if (delegate === null) {
    return null;
  }
  const expiry = body.int("expiry");
  const until = untilPart(
    expiry !== null && endsAt(expiry) ? secondsText(ctx.locale, expiry) : null
  );
  return say(delegationKind(body), { delegate, until });
}

function delegationRevokeSays(body: BodyReader): RecordSay | null {
  const delegate = account(body, "delegate");
  return delegate === null ? null : say(delegationKind(body), { delegate });
}

const holderSays = (body: BodyReader): RecordSay | null => {
  const holder = account(body, "holder");
  return holder === null ? null : say("holder", { holder });
};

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

// ------------------------------------------------------------- permissions

/** CAPABILITY_GRANT's grantee kind: 1 a key, 2 an identity. */
const GRANTEE_KEY = 1n;
const GRANTEE_IDENTITY = 2n;

/**
 * CAPABILITY_GRANT: who may sign which kinds of transaction until when.
 * The chain takes a grant only with at least one kind and an end, so a
 * body without them has the plain sentence.
 */
function capabilityGrantSays(
  body: BodyReader,
  ctx: SayContext
): RecordSay | null {
  const kind = body.int("granteeKind");
  const ops = body.list("ops")?.length ?? 0;
  const ends = body.int("expiresAt");
  if (ops === 0 || ends === null || !isMs(ends)) {
    return null;
  }
  const what = words(
    ops === 1
      ? "transactions.records.words.kinds.one"
      : "transactions.records.words.kinds",
    { count: figureText(ctx.locale, BigInt(ops)) }
  );
  const until = untilPart(msText(ctx.locale, ends));
  if (kind === GRANTEE_KEY) {
    return say("key", { what, until });
  }
  const grantee = kind === GRANTEE_IDENTITY ? account(body, "grantee") : null;
  return grantee === null ? null : say("identity", { grantee, what, until });
}

/** CAPABILITY_GRANT's budget kinds (identityOps): REP, NIC, fees. */
const BUDGET_REP = 1n;
const BUDGET_NIC = 2n;
const BUDGET_FEE = 4n;
/** RATING_SET's own bound on a rater's budget: a REP or NIC limit at it is none. */
const RATING_BOUND = 1n << 59n;

/**
 * A grant's spending limits in words: "Up to 0.50 $fake6529 in fees and
 * 100 REP". Fees in the currency, REP and NIC below RATING_SET's own
 * bound; null where none of its limits is one of those.
 */
function budgetsPart(value: unknown, ctx: SayContext): RecordPart | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const currency = ctx.currency?.toLowerCase() ?? null;
  const out: string[] = [];
  for (const item of value as readonly unknown[]) {
    const b = bodyReader(item);
    const kind = b.int("kind");
    const limit = b.int("limit");
    if (kind === null || limit === null) {
      continue;
    }
    if (
      kind === BUDGET_FEE &&
      currency !== null &&
      b.word("assetId") === currency
    ) {
      out.push(
        t(ctx.locale, "transactions.records.words.feeBudget", {
          amount: amountText(ctx.locale, limit),
        })
      );
    } else if (
      (kind === BUDGET_REP || kind === BUDGET_NIC) &&
      limit < RATING_BOUND
    ) {
      out.push(
        `${figureText(ctx.locale, limit)} ${MATTER[kind.toString()] ?? ""}`
      );
    }
  }
  return out.length === 0
    ? null
    : words("transactions.records.words.upTo", {
        limits: new Intl.ListFormat(ctx.locale, { type: "conjunction" }).format(
          out
        ),
      });
}

/** NONCE_SKIP's key: a wallet by its address, else a key by its short ID. */
function skippedKey(value: unknown): RecordPart | null {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(value)) {
    return null;
  }
  const word = value.toLowerCase();
  const id = accountOfWord(word);
  if (id.length === 42) {
    return { account: id };
  }
  return words("transactions.records.words.key", {
    id: `${word.slice(0, 8)}…${word.slice(-6)}`,
  });
}

// ------------------------------------------------------------- statements

/**
 * The details an identity can carry, by their type numbers (the client
 * convention the validator app and 6529.io's statements share): each
 * type's words are `transactions.records.PROFILE_STATEMENT_SET.type.{n}`.
 */
export const STATEMENT_TYPES: readonly number[] = [
  0x0001, 0x0101, 0x0102, 0x0103, 0x0104, 0x0105, 0x0106, 0x0107, 0x0108,
  0x0109, 0x010a, 0x010b, 0x010c, 0x010d, 0x0201, 0x0202, 0x0203, 0x0204,
  0x0205, 0x0206, 0x0301, 0x0302, 0x0303, 0x0304, 0x0305, 0x0306, 0x0307,
  0x0308, 0x0309, 0x030a, 0x030b, 0x030c, 0x030d, 0x030e,
];

const STATEMENT_WORDS: Readonly<Record<string, MessageKey>> =
  Object.fromEntries(
    STATEMENT_TYPES.map((n) => [
      String(n),
      key("PROFILE_STATEMENT_SET", `type.${n}`),
    ])
  );

function statementSays(body: BodyReader): RecordSay | null {
  const type = body.int("type");
  const named = type === null ? undefined : STATEMENT_WORDS[String(type)];
  return named === undefined ? null : say("type", { type: words(named) });
}

// ------------------------------------------------------------- the types

const handleOf = (body: BodyReader, name: string): string | null => {
  const handle = body.text(name);
  return handle === null || handle === "" ? null : `@${handle}`;
};

const walletSays = (body: BodyReader): RecordSay | null => {
  const wallet = account(body, "wallet");
  return wallet === null ? null : say("wallet", { wallet });
};

const accountSays =
  (name: string) =>
  (body: BodyReader): RecordSay | null => {
    const part = account(body, name);
    return part === null ? null : say(name, { [name]: part });
  };

export const IDENTITY_RECORDS: Readonly<Record<string, OpWords>> = {
  IDENTITY_CREATE: {
    group: "identity",
    variants: ["handle"],
    says: (body) => {
      const handle = handleOf(body, "handle");
      return handle === null ? null : say("handle", { handle });
    },
    fields: {
      handle: {
        show: "handle",
        when: (body) => (body.text("handle") ?? "") !== "",
      },
      profileDocCid: {
        show: "document",
        label: key("IDENTITY_CREATE", "fields.profileDocCid"),
      },
    },
  },
  PROFILE_REPLACE: {
    group: "identity",
    refused: ["STALE_VERSION"],
    variants: ["cleared"],
    says: (body) => (body.text("docCid") === "0x" ? say("cleared", {}) : null),
    fields: {
      docCid: {
        show: "document",
        label: key("PROFILE_REPLACE", "fields.docCid"),
      },
    },
  },
  HANDLE_CLAIM: {
    group: "identity",
    refused: ["STALE_REFERENCE"],
    variants: ["first", "change"],
    says: (body) => {
      const handle = handleOf(body, "handle");
      if (handle === null) {
        return null;
      }
      const was = handleOf(body, "expectedCurrent");
      return was === null
        ? say("first", { handle })
        : say("change", { handle, was });
    },
    fields: {
      handle: { show: "handle" },
      expectedCurrent: {
        show: "handle",
        label: key("HANDLE_CLAIM", "fields.expectedCurrent"),
        when: (body) => (body.text("expectedCurrent") ?? "") !== "",
      },
    },
  },
  HANDLE_RELEASE: {
    group: "identity",
    refused: ["STALE_REFERENCE"],
    variants: ["named"],
    says: (body) => {
      const handle = handleOf(body, "expectedCurrent");
      return handle === null ? null : say("named", { handle });
    },
    fields: {
      expectedCurrent: {
        show: "handle",
        label: key("HANDLE_RELEASE", "fields.expectedCurrent"),
      },
    },
  },
  PROFILE_STATEMENT_SET: {
    group: "identity",
    variants: ["type"],
    says: statementSays,
    fields: { type: { show: "enum", words: STATEMENT_WORDS } },
  },
  PROFILE_STATEMENT_REMOVE: { group: "identity" },
  RATING_SET: {
    group: "identity",
    variants: ["rate", "back", "wave", "wave.back"],
    says: ratingSays,
    fields: RATING_FIELDS,
  },
  IDENTITY_JOIN: {
    group: "identity",
    variants: ["wallet"],
    says: walletSays,
    fields: {
      wallet: { show: "account", label: key("IDENTITY_JOIN", "fields.wallet") },
    },
  },
  IDENTITY_REMOVE: {
    group: "identity",
    variants: ["wallet"],
    says: walletSays,
    fields: {
      wallet: {
        show: "account",
        label: key("IDENTITY_REMOVE", "fields.wallet"),
      },
    },
  },
  IDENTITY_EXIT: {
    group: "identity",
    variants: ["from"],
    says: accountSays("from"),
    fields: {
      from: { show: "account", label: key("IDENTITY_EXIT", "fields.from") },
    },
  },
  IDENTITY_MERGE: {
    group: "identity",
    variants: ["from"],
    says: accountSays("from"),
    fields: {
      from: { show: "account", label: key("IDENTITY_MERGE", "fields.from") },
      keepHandle: {
        show: "yesNo",
        label: key("IDENTITY_MERGE", "fields.keepHandle"),
      },
    },
  },
  IDENTITY_MERGE_STEP: {
    group: "identity",
    variants: ["into"],
    says: accountSays("into"),
    fields: {
      into: {
        show: "account",
        label: key("IDENTITY_MERGE_STEP", "fields.into"),
      },
    },
  },
  DELEGATION_SET: {
    group: "identity",
    variants: ["to", "manager", "consolidation"],
    says: delegationSetSays,
    fields: DELEGATION_FIELDS,
  },
  DELEGATION_REVOKE: {
    group: "identity",
    variants: ["to", "manager", "consolidation"],
    says: delegationRevokeSays,
    fields: DELEGATION_FIELDS,
  },
  DELEGATION_MANAGER_SET: {
    group: "identity",
    variants: ["holder"],
    says: holderSays,
    fields: DELEGATION_FIELDS,
  },
  DELEGATION_MANAGER_REVOKE: {
    group: "identity",
    variants: ["holder"],
    says: holderSays,
    fields: DELEGATION_FIELDS,
  },
  DELEGATION_RENOUNCE: {
    group: "identity",
    variants: ["holder"],
    says: holderSays,
    fields: DELEGATION_FIELDS,
  },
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
  PTDH_RATE: {
    group: "identity",
    variants: ["rate", "back", "wave", "wave.back"],
    says: ratingSays,
    fields: RATING_FIELDS,
  },
  CAPABILITY_GRANT: {
    group: "identity",
    variants: ["key", "identity"],
    says: capabilityGrantSays,
    fields: {
      // "Given to" once: an identity by its handle, else an app or device.
      granteeKind: {
        show: "enum",
        words: {
          "1": "transactions.records.words.appOrDevice",
          "2": "transactions.records.words.identity",
        },
        when: (body) => body.int("granteeKind") !== GRANTEE_IDENTITY,
      },
      grantee: {
        show: "account",
        when: (body) => body.int("granteeKind") === GRANTEE_IDENTITY,
      },
      granteeKeyType: { show: "hidden" },
      flags: { show: "hidden" },
      scopes: { show: "hidden" },
      budgets: { show: "hidden", format: budgetsPart },
      acceptMode: { show: "hidden" },
      notBefore: {
        show: "timeMs",
        when: (body) => (body.int("notBefore") ?? 0n) > 0n,
      },
      expiresAt: {
        show: "timeMs",
        when: (body) => isMs(body.int("expiresAt") ?? 0n),
      },
    },
  },
  CAPABILITY_REVOKE: { group: "identity" },
  NONCE_SKIP: {
    group: "identity",
    fields: {
      keyId: {
        show: "hidden",
        label: key("NONCE_SKIP", "fields.keyId"),
        format: skippedKey,
      },
    },
  },
  // Not on the Transactions page's list; a block can still hold them.
  ACCOUNT_CONTROL_CHANGE: {
    group: "identity",
    fields: {
      expectedAnchor: { show: "hidden" },
      expectedFundsPolicy: { show: "hidden" },
      newFundsPolicy: { show: "hidden" },
    },
  },
  IDENTITY_KEEP: { group: "identity" },
  IDENTITY_LEAVE: { group: "identity" },
  CAPABILITY_ACCEPT: {
    group: "identity",
    variants: ["yes", "no"],
    says: (body) => {
      const accept = body.raw("accept");
      if (typeof accept !== "boolean") {
        return null;
      }
      return say(accept ? "yes" : "no", {});
    },
    fields: { accept: { show: "hidden" } },
  },
};
