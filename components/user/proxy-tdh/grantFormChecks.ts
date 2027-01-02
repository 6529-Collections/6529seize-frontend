import { displayHandle } from "@/helpers/chainHandle";
import { formatInteger } from "@/i18n/format";
import type { Hex } from "viem";
import type { GrantScope } from "@/lib/chain/codec/ops";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { PtdhParty } from "@/lib/chain-ptdh/gateway";
import {
  readGrantFacts,
  readRecipient,
  readScopeObject,
  type PtdhGrantFacts,
  type PtdhRecipient,
  type PtdhObject,
} from "@/lib/chain-ptdh/grantReads";
import {
  dayOfDate,
  endRangeOf,
  grantRoom,
  parseTdhAmount,
  scopeOfKind,
  scopeViewOf,
  tooManyOf,
  type PtdhScopeKind,
} from "@/lib/chain-ptdh/grantRules";
import { ptdhGrantRequest } from "@/lib/chain-ptdh/ops";
import { dayText, partyWords, tdhText } from "@/lib/chain-ptdh/words";
import { grantSentences } from "@/lib/chain-ptdh/writeWords";

const lower = (value: string): string => value.toLowerCase();
const AMOUNT_PROBLEM = {
  format: "proxyTdh.grant.amountFormat",
  least: "proxyTdh.grant.amountLeast",
  most: "proxyTdh.grant.amountMost",
} as const;

export type Until =
  | { readonly kind: "days"; readonly days: number }
  | {
      readonly kind: "date";
      readonly text: string;
    };

/** The holder a recipient read names, with its words, or why it can't hold. */
type Holder =
  | { readonly ok: true; readonly party: PtdhParty; readonly name: string }
  | { readonly ok: false };

function holderOf(
  locale: SupportedLocale,
  recipient: PtdhRecipient,
  facts: PtdhGrantFacts
): {
  readonly holder: Holder;
  readonly text: string;
  readonly instead?: string;
} {
  const own = (wallet: string): boolean =>
    facts.wallets.some((mine) => lower(mine) === lower(wallet));
  if (recipient.kind === "mismatch") {
    return {
      holder: { ok: false },
      text: t(locale, "proxyTdh.grant.toUnread"),
    };
  }
  if (recipient.kind === "noHandle") {
    return {
      holder: { ok: false },
      text: t(locale, "proxyTdh.grant.toNoHandle", {
        handle: displayHandle(recipient.handle),
      }),
    };
  }
  if (recipient.kind === "wallet") {
    const of = recipient.of;
    if (
      own(recipient.wallet) ||
      (of !== null && lower(of.principalId) === lower(facts.principalId))
    ) {
      return {
        holder: { ok: false },
        text: t(locale, "proxyTdh.grant.toSelf"),
      };
    }
    const party: PtdhParty = {
      kind: "wallet",
      principalId: null,
      wallet: recipient.wallet,
    };
    const name = partyWords(locale, party);
    if (of === null) {
      return {
        holder: { ok: true, party, name },
        text: t(locale, "proxyTdh.grant.toWalletFree"),
      };
    }
    const ofName = of.handle
      ? displayHandle(of.handle)
      : partyWords(locale, identityParty(of.principalId));
    return {
      holder: { ok: true, party, name },
      text: t(locale, "proxyTdh.grant.toWalletOf", { name: ofName }),
      ...(of.handle !== null && of.kind === "person"
        ? { instead: ofName }
        : {}),
    };
  }
  const { identity } = recipient;
  if (lower(identity.principalId) === lower(facts.principalId)) {
    return { holder: { ok: false }, text: t(locale, "proxyTdh.grant.toSelf") };
  }
  if (identity.kind !== "person") {
    return {
      holder: { ok: false },
      text: t(locale, "proxyTdh.grant.toShared"),
    };
  }
  if (identity.status !== "active" && identity.status !== "held") {
    return {
      holder: { ok: false },
      text: t(locale, "proxyTdh.grant.toInactive"),
    };
  }
  const party = identityParty(identity.principalId);
  const name = identity.handle
    ? displayHandle(identity.handle)
    : partyWords(locale, party);
  const level = identity.level?.level;
  return {
    holder: { ok: true, party, name },
    text:
      typeof level === "number"
        ? t(locale, "proxyTdh.grant.toIdentity", { name, level })
        : t(locale, "proxyTdh.grant.toIdentityNoLevel", { name }),
  };
}

const identityParty = (principalId: Hex): PtdhParty => ({
  kind: "identity",
  principalId,
  wallet: null,
});

type Named = Parameters<typeof readRecipient>[0];
type Lookup<T> = {
  data: T | null | undefined;
  isError: boolean;
  isFetching: boolean;
};
type ObjectKind = "wave" | "decision" | null;

export interface ProfileRecipient {
  readonly handle: string;
  readonly principalId: Hex;
}

function matchesProfile(
  profile: ProfileRecipient,
  found: PtdhRecipient | null | undefined
) {
  return (
    found?.kind === "identity" &&
    lower(found.identity.principalId) === lower(profile.principalId) &&
    lower(found.identity.handle ?? "") === lower(profile.handle)
  );
}

export function checkRecipient(
  locale: SupportedLocale,
  named: Named | { kind: "invalid" } | null,
  recipient: Lookup<PtdhRecipient>,
  known: PtdhGrantFacts,
  profile?: ProfileRecipient
) {
  if (profile && recipient.data && !matchesProfile(profile, recipient.data)) {
    return {
      holder: null,
      read: null,
      toNote: t(locale, "proxyTdh.grant.moved"),
    };
  }
  // Who holds it.
  const read =
    recipient.data !== undefined && recipient.data !== null
      ? holderOf(locale, recipient.data, known)
      : null;
  let toNote: string | null = null;
  if (named?.kind === "invalid") {
    toNote = t(locale, "proxyTdh.grant.toInvalid");
  } else if (named !== null && recipient.isFetching) {
    toNote = t(locale, "proxyTdh.grant.checking");
  } else if (named !== null && recipient.isError) {
    toNote = t(locale, "proxyTdh.grant.toUnread");
  } else if (read !== null) {
    toNote = read.text;
  }
  const holder =
    named && !recipient.isError && !recipient.isFetching && read?.holder.ok
      ? read.holder
      : null;

  return { holder, read, toNote };
}

export function checkObject(
  locale: SupportedLocale,
  objectKind: ObjectKind,
  objectText: string,
  ref: string | null,
  object: Lookup<PtdhObject>
) {
  if (objectKind === null || objectText.trim() === "")
    return { objectId: null, objectNote: null };
  if (ref === null)
    return {
      objectId: null,
      objectNote: t(locale, "proxyTdh.grant.objectInvalid"),
    };
  if (object.isFetching)
    return { objectId: null, objectNote: t(locale, "proxyTdh.grant.checking") };
  if (object.isError || !object.data)
    return {
      objectId: null,
      objectNote: t(locale, "proxyTdh.grant.objectUnread"),
    };
  const wave = objectKind === "wave";
  if (!object.data.found)
    return {
      objectId: null,
      objectNote: t(
        locale,
        wave ? "proxyTdh.grant.waveMissing" : "proxyTdh.grant.decisionMissing"
      ),
    };
  if (!object.data.open)
    return {
      objectId: null,
      objectNote: t(
        locale,
        wave ? "proxyTdh.grant.waveClosed" : "proxyTdh.grant.decisionEnded"
      ),
    };
  return {
    objectId: object.data.id,
    objectNote: t(
      locale,
      wave ? "proxyTdh.grant.waveFound" : "proxyTdh.grant.decisionFound"
    ),
  };
}

export function checkScope(
  kind: PtdhScopeKind | null,
  objectId: Hex | null,
  known: PtdhGrantFacts,
  cap: bigint
) {
  const scope = kind === null ? null : scopeOfKind(kind, objectId);
  const tooMany =
    scope === null ? null : tooManyOf(scope, known.holder, known.granted, 1);
  const room =
    scope === null
      ? null
      : grantRoom(scope, {
          cap,
          holder: known.holder,
          spent: known.spent,
          granted: known.granted,
        });

  return { scope, room, tooMany };
}

export function checkAmount(
  locale: SupportedLocale,
  amountText: string,
  room: bigint | null
) {
  // How much.
  const amount = parseTdhAmount(amountText, locale);
  let amountNote: string | null = null;
  let amountValue: bigint | null = null;
  if ("problem" in amount) {
    if (amount.problem !== "empty") {
      amountNote = t(locale, AMOUNT_PROBLEM[amount.problem], {
        example: formatInteger(locale, 5000),
      });
    }
  } else if (room !== null && amount.value > room) {
    amountNote = t(locale, "proxyTdh.grant.amountOver", {
      most: tdhText(locale, room.toString()),
    });
  } else {
    amountValue = amount.value;
  }

  return { amountValue, amountNote };
}

export function grantLimitText(
  locale: SupportedLocale,
  cap: bigint,
  room: bigint | null
) {
  if (room === null)
    return t(locale, "proxyTdh.grant.yourTdh", {
      tdh: tdhText(locale, cap.toString()),
    });
  if (room === 0n) return t(locale, "proxyTdh.grant.amountNoRoom");
  return t(locale, "proxyTdh.grant.amountRoom", {
    most: tdhText(locale, room.toString()),
  });
}

export function checkUntil(
  locale: SupportedLocale,
  until: Until,
  tdhDay: number
) {
  // Until when.
  const range = endRangeOf(tdhDay, "grant");
  let endDay: number | null = null;
  let untilNote: string | null = null;
  if (until.kind === "days") {
    endDay = tdhDay + until.days;
  } else {
    const picked = dayOfDate(until.text);
    if (picked === null) {
      untilNote = t(locale, "proxyTdh.grant.pickDate");
    } else if (picked < range.least) {
      untilNote = t(locale, "proxyTdh.grant.tooEarly", {
        date: dayText(locale, range.least),
      });
    } else if (picked > range.most) {
      untilNote = t(locale, "proxyTdh.grant.tooLate", {
        date: dayText(locale, range.most),
      });
    } else {
      endDay = picked;
    }
  }

  return { range, endDay, untilNote };
}

interface GrantSelection {
  readonly profileRecipient?: ProfileRecipient | undefined;
  readonly scope: GrantScope;
  readonly amount: bigint;
  readonly endDay: number;
  readonly holder: Extract<Holder, { ok: true }>;
  readonly principalId: Hex;
  readonly named: Named;
  readonly objectKind: ObjectKind;
  readonly ref: string | null;
  readonly objectId: Hex | null;
}

async function checkedRecipient(
  locale: SupportedLocale,
  { named, profileRecipient }: GrantSelection
) {
  const resolved = await readRecipient(named);
  if (!profileRecipient) return resolved;
  const current = await chainGateway.getIdentityByHandle(
    lower(profileRecipient.handle),
    undefined,
    "head"
  );
  if (
    !matchesProfile(profileRecipient, resolved) ||
    current?.kind !== "person" ||
    (current.status !== "active" && current.status !== "held") ||
    !matchesProfile(profileRecipient, { kind: "identity", identity: current })
  ) {
    throw new ChainOperationError(
      "rejected",
      t(locale, "proxyTdh.grant.moved")
    );
  }
  return resolved;
}

export async function prepareGrant(
  locale: SupportedLocale,
  signer: Hex,
  chosen: GrantSelection
) {
  const { principalId, objectKind, ref, objectId } = chosen;
  // Read again just before the draft: a grant past the caps or the end
  // day's range is refused only after the fee is charged.
  const [fresh, resolved, selected] = await Promise.all([
    readGrantFacts(principalId),
    checkedRecipient(locale, chosen),
    objectKind !== null && ref !== null
      ? readScopeObject(objectKind, ref)
      : null,
  ]);
  const checked = holderOf(locale, resolved, fresh).holder;
  if (
    !checked.ok ||
    checked.party.principalId !== chosen.holder.party.principalId ||
    checked.party.wallet !== chosen.holder.party.wallet ||
    (selected &&
      (!selected.found || !selected.open || selected.id !== objectId))
  ) {
    throw new ChainOperationError(
      "rejected",
      t(locale, "proxyTdh.write.changed")
    );
  }
  const day = fresh.tdhDay;
  if (day === null) {
    throw new ChainOperationError(
      "rejected",
      t(locale, "proxyTdh.grant.noDay")
    );
  }
  const range = endRangeOf(day, "grant");
  if (chosen.endDay < range.least || chosen.endDay > range.most) {
    throw new ChainOperationError(
      "rejected",
      t(locale, "proxyTdh.grant.range", {
        least: dayText(locale, range.least),
        most: dayText(locale, range.most),
      })
    );
  }
  const most =
    fresh.tdh === null
      ? 0n
      : grantRoom(chosen.scope, {
          cap: fresh.tdh,
          holder: fresh.holder,
          spent: fresh.spent,
          granted: fresh.granted,
        });
  if (chosen.amount > most) {
    throw new ChainOperationError(
      "rejected",
      t(locale, "proxyTdh.grant.amountOver", {
        most: tdhText(locale, most.toString()),
      })
    );
  }
  if (tooManyOf(chosen.scope, fresh.holder, fresh.granted, 1) !== null) {
    throw new ChainOperationError(
      "rejected",
      t(locale, "proxyTdh.refused.PTDH_TOO_MANY")
    );
  }
  return {
    operation: ptdhGrantRequest(
      {
        principal: principalId,
        signer: { kind: "wallet", address: signer },
      },
      {
        scope: chosen.scope,
        endDay: chosen.endDay,
        tdhDay: day,
        grantees: [chosen.holder.party],
        amounts: [chosen.amount],
        grantorWallets: fresh.wallets,
      }
    ),
    note: grantSentences(locale, {
      name: chosen.profileRecipient
        ? t(locale, "proxyTdh.grant.recipientReview", {
            handle: displayHandle(chosen.profileRecipient.handle),
            principal: chosen.profileRecipient.principalId,
          })
        : (chosen.holder.party.wallet ?? chosen.holder.name),
      amount: chosen.amount,
      scope: scopeViewOf(chosen.scope),
      endDay: chosen.endDay,
    }),
  };
}
