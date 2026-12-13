import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import { ZERO32 } from "@/lib/chain/codec/envelope";
import { CAPABILITY_GRANT_BODY } from "@/lib/chain/codec/ops";
import type { CeType, StructType, ValueOf } from "@/lib/chain/codec/schema";
import { SHARED_CREATE_BODY } from "@/lib/chain/codec/sharedOps";
import {
  CANCEL_KIND,
  CAPABILITY_ACCEPT_BODY,
  CAPABILITY_REVOKE_BODY,
  LOCK_ACTION,
  POLICY_SET_2_BODY,
  RECOVERY_START_2_BODY,
} from "@/lib/chain/codec/walletOps";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { readGrant } from "@/lib/chain-identity/state";
import { refusalKey } from "@/lib/chain-transactions/records";
import type { Say } from "@/lib/chain-transactions/send";
import { isRecord, whole } from "@/lib/chain-transactions/typedValues";
import {
  capabilityAcceptGuard,
  capabilityGrantGuard,
  capabilityRevokeGuard,
  type IdentityKeysRead,
  readIdentityKeys,
  revocableGrants,
} from "@/lib/chain-transactions/wallet/grants";
import { lockAt, walletLockGuard } from "@/lib/chain-transactions/wallet/lock";
import { shortAddress } from "@/lib/chain-transactions/wallet/members";
import {
  isSoloStop,
  policyAt,
  policyCancelPrefill,
  policyCancelProblem,
  policyDelayMsOf,
  policySetGuard,
  policySetTiming,
  SOLO_STOP_EVERY_MS,
  SOLO_STOP_LANE,
  waitingAt,
} from "@/lib/chain-transactions/wallet/policyChange";
import {
  policyBodyOf,
  WALLET_POLICY_LIMITS,
  wordAddress,
} from "@/lib/chain-transactions/wallet/policyCheck";
import {
  MEMBER_KIND,
  RULE_CLASS,
  type RuleMember,
} from "@/lib/chain-transactions/wallet/policyRules";
import {
  proposalClosedAt,
  proposalExecuteSay,
} from "@/lib/chain-transactions/wallet/proposals";
import {
  recoveryStartRefusal,
  recoveryStartTiming,
  startersOf,
} from "@/lib/chain-transactions/wallet/recoveryStart";
import {
  type ProposalRead,
  type ProposalRow,
  readProposal,
  readProposals,
  readWalletFacts,
  type WalletFacts,
} from "@/lib/chain-transactions/wallet/shared";
import {
  SHARED_NODE,
  SHARED_POLICY_LIMITS,
  sharedCreateRefusal,
  sharedPolicyGuard,
} from "@/lib/chain-transactions/wallet/sharedPolicy";
import {
  readWalletRulesOf,
  type WalletRulesRead,
} from "@/lib/chain-transactions/wallet/walletRules";

import {
  type DoBody,
  type DoContext,
  type DoEntry,
  doEntry,
  type DoField,
  type DoPickItem,
  type DoSay,
} from "../entry";

/**
 * The /transactions/do screens of the page's wallet group (rows.ts), each
 * written with `doEntry` and added here and nowhere else.
 *
 * A wallet's own rules decide who signs its changes. Each screen reads
 * them and says, before any draft is asked for, what the chain would
 * refuse. For now the connected wallet signs alone, as itself; where the
 * rules need more members than it, the screen says so.
 *
 * Making a proposal and answering one come with the validator's whole
 * transaction of a first form.
 */

// ------------------------------------------------------------ body values

/** A field that doesn't hold a value of its type yet. */
const MISSING = Symbol("missing");

/** `value` as the codec takes a value of `type`, or MISSING. */
function codecValue(type: CeType, value: unknown): unknown {
  switch (type.kind) {
    case "uint": {
      const n = whole(value);
      if (n === null || n >= 1n << BigInt(type.bits)) {
        return MISSING;
      }
      return type.bits <= 32 ? Number(n) : n;
    }
    case "bool":
      return typeof value === "boolean" ? value : MISSING;
    case "address":
    case "bytesN":
    case "bytes": {
      let size: number | null = null;
      if (type.kind === "address") {
        size = 20;
      } else if (type.kind === "bytesN") {
        size = type.size;
      }
      return typeof value === "string" &&
        /^0x(?:[0-9a-fA-F]{2})*$/.test(value) &&
        (size === null || value.length === 2 + 2 * size)
        ? value.toLowerCase()
        : MISSING;
    }
    case "list":
    case "set": {
      if (!Array.isArray(value)) {
        return MISSING;
      }
      const items = value.map((item: unknown) => codecValue(type.item, item));
      return items.includes(MISSING) ? MISSING : items;
    }
    case "optional":
      return value === undefined || value === null
        ? undefined
        : codecValue(type.inner, value);
    case "struct": {
      if (!isRecord(value)) {
        return MISSING;
      }
      const out: Record<string, unknown> = {};
      for (const [name, field] of type.fields) {
        const read = codecValue(field, value[name]);
        if (read === MISSING) {
          return MISSING;
        }
        out[name] = read;
      }
      return out;
    }
    default:
      // No body here has a signed whole number or text.
      return MISSING;
  }
}

/** The body as `type`'s value; null while a field doesn't hold one yet. */
function bodyAs<B extends StructType>(
  type: B,
  body: DoBody
): ValueOf<B> | null {
  const value = codecValue(type, body);
  return value === MISSING ? null : (value as ValueOf<B>);
}

/**
 * The body with its fixed fields set as the screen sets them before the
 * draft, so a guard judges the body that is signed.
 */
function withFixed<R>(
  fields: Readonly<Record<string, DoField<R>>>,
  body: DoBody,
  reads: R,
  ctx: DoContext
): DoBody {
  const out: Record<string, unknown> = { ...body };
  for (const [name, field] of Object.entries(fields)) {
    if (field.kind === "fixed") {
      out[name] = field.value(body, reads, ctx);
    }
  }
  return out;
}

/** A wallet check's line, as a screen's words. */
const said = (say: Say | null): DoSay | null => {
  if (say === null) {
    return null;
  }
  return say.values === undefined
    ? { words: say.key }
    : { words: say.key, values: say.values };
};

/** The chain's own words for a refusal of `op`, by its name. */
const refusedAs = (op: string, name: string): DoSay | null => {
  const words = refusalKey(op, { name });
  return words === null ? null : { words };
};

const time = (ms: number) => ({ kind: "time", ms }) as const;

/** The first of the nonce lanes a lock and a recovery take (walletOps.ts). */
const SAFETY_LANE = 8;

const WORD = /^0x[0-9a-fA-F]{64}$/;
const isWord = (value: string): boolean => WORD.test(value);

/** An address as a 32-byte word: twelve zero bytes, then the address. */
const addressWord = (address: string): Hex =>
  `0x${"00".repeat(12)}${address.slice(2).toLowerCase()}`;

/** A member in a sentence: its short address, else its place. */
const memberText = (member: RuleMember): string =>
  member.address === null
    ? `#${member.index + 1}`
    : shortAddress(member.address);

// ------------------------------------------------------------ a wallet's own rules

/** What a screen of a wallet's own rules reads: them, and who signs. */
interface OwnRules {
  /** Null for a wallet with no rules; "unknown" when they didn't read. */
  readonly rules: WalletRulesRead | null | "unknown";
  /** The connected wallet, lowercase; null before one is connected. */
  readonly wallet: Hex | null;
  /** How long a looser change waits (GET /v1/ops); null when unread. */
  readonly policyDelayMs: number | null;
}

async function readOwnRules(ctx: DoContext): Promise<OwnRules> {
  const { wallet, signal } = ctx;
  const [rules, policyDelayMs] = await Promise.all([
    wallet === null ? ("unknown" as const) : readWalletRulesOf(wallet, signal),
    chainGateway
      .getOps(signal)
      .then((ops) => policyDelayMsOf(ops))
      .catch(() => null),
  ]);
  return { rules, wallet, policyDelayMs };
}

/** A rule's node that names one member, by its place (policyRules.ts). */
const MEMBER_NODE = 1;

/** The rules couldn't be read, so the change can't be checked. */
const UNREAD: DoSay = { words: "transactions.do.member.unread" };

const signersOf = (wallet: Hex | null): readonly string[] =>
  wallet === null ? [] : [wallet];

/**
 * The first rules of a wallet with none: the wallet alone signs its
 * payments and changes to its rules, and no one stops a recovery alone.
 */
function firstRules(wallet: Hex | null): DoBody {
  const first = { op: MEMBER_NODE, inputs: [], arg: "0x00" };
  return {
    version: WALLET_POLICY_LIMITS.VERSION,
    members: [
      {
        kind: MEMBER_KIND.WALLET,
        id: wallet === null ? ZERO32 : addressWord(wallet),
      },
    ],
    nodes: [
      { class: RULE_CLASS.MONEY, ...first },
      { class: RULE_CLASS.POLICY, ...first },
    ],
    dailyLimit: 0n,
    recoveryDelayDays: 7,
    soloStop: WALLET_POLICY_LIMITS.SOLO_STOP_NONE,
  };
}

/** The rules in force as a body to start from; the first rules for none. */
function rulesBody({ rules, wallet }: OwnRules): DoBody {
  if (rules === null || rules === "unknown") {
    return firstRules(wallet);
  }
  return policyBodyOf(policyAt(rules, Date.now())) ?? firstRules(wallet);
}

/** The members the rules in force name, in their places. */
const membersNow = (reads: OwnRules): readonly unknown[] => {
  const members = rulesBody(reads)["members"];
  return Array.isArray(members) ? members : [];
};

/**
 * The rules name members by their place in the list, and keep their
 * shape here, so a member is replaced where it stands and the list keeps
 * its length.
 */
function sameCount(body: DoBody, reads: OwnRules): DoSay | null {
  const members = body["members"];
  const count = membersNow(reads).length;
  return Array.isArray(members) && members.length !== count
    ? { words: "transactions.do.rules.sameCount", values: { count } }
    : null;
}

/** The member who can stop a recovery alone, or no one. */
function soloStopItems(reads: OwnRules): readonly DoPickItem[] {
  const items: DoPickItem[] = [];
  for (const [index, member] of membersNow(reads).entries()) {
    const kind = isRecord(member) ? member["kind"] : null;
    const id = isRecord(member) ? member["id"] : null;
    const address = typeof id === "string" ? wordAddress(id) : null;
    if (kind === MEMBER_KIND.WALLET && address !== null) {
      items.push({
        key: address,
        value: index,
        say: {
          words: "transactions.do.member.wallet",
          values: { wallet: shortAddress(address) },
        },
      });
    }
  }
  items.push({
    key: "none",
    value: WALLET_POLICY_LIMITS.SOLO_STOP_NONE,
    say: { words: "transactions.do.rules.fields.soloStop.choices.none" },
  });
  return items;
}

/** A wallet's rules, as POLICY_SET 2 and RECOVERY_START 2 carry them. */
const RULES_FIELDS: Readonly<Record<string, DoField<OwnRules>>> = {
  version: { kind: "fixed", value: () => WALLET_POLICY_LIMITS.VERSION },
  members: {
    kind: "list",
    item: {
      kind: "struct",
      fields: {
        kind: {
          kind: "choice",
          choices: [
            {
              value: MEMBER_KIND.WALLET,
              words: "transactions.do.rules.fields.kind.choices.1",
            },
            {
              value: MEMBER_KIND.HELPER,
              words: "transactions.do.rules.fields.kind.choices.3",
            },
          ],
        },
        id: { kind: "wallet" },
      },
    },
    maxItems: WALLET_POLICY_LIMITS.MEMBERS,
  },
  // The rules' shape stays as it is in force; its members change in place.
  nodes: {
    kind: "fixed",
    value: (_body, reads) => rulesBody(reads)["nodes"],
  },
  dailyLimit: { kind: "amount" },
  recoveryDelayDays: {
    kind: "number",
    min: BigInt(WALLET_POLICY_LIMITS.MIN_RECOVERY_DAYS),
    max: BigInt(WALLET_POLICY_LIMITS.MAX_RECOVERY_DAYS),
  },
  soloStop: { kind: "pick", items: soloStopItems },
};

/** A recovery's fields: the new rules, and the members who start it. */
const RECOVERY_FIELDS: Readonly<Record<string, DoField<OwnRules>>> = {
  ...RULES_FIELDS,
  // The members who start it are the members who sign it.
  starters: {
    kind: "fixed",
    value: (_body, { rules, wallet }) =>
      rules === "unknown"
        ? 0
        : (startersOf(rules, signersOf(wallet), Date.now()) ?? 0),
  },
};

/** Lines on the lock as it stands, and who waits to lock alone again. */
function lockNotes(rules: WalletRulesRead, nowMs: number): DoSay[] {
  const state = lockAt(rules, nowMs);
  const { lock } = state;
  const recoveryWaits =
    rules.pending?.kind === "recovery" && rules.pending.appliesAtMs > nowMs;
  const lines: DoSay[] = [];
  if (lock === null) {
    lines.push({ words: "transactions.do.lock.state.none" });
  } else if (lock.confirmed) {
    lines.push({
      words: "transactions.do.lock.state.confirmed",
      values: { since: time(lock.sinceMs) },
    });
  } else if (recoveryWaits || lock.lapseAtMs === null) {
    lines.push({
      words: "transactions.do.lock.state.held",
      values: { member: shortAddress(lock.locker), since: time(lock.sinceMs) },
    });
  } else {
    lines.push({
      words: "transactions.do.lock.state.one",
      values: {
        member: shortAddress(lock.locker),
        since: time(lock.sinceMs),
        lapse: time(lock.lapseAtMs),
      },
    });
  }
  for (const wait of [...state.cooldown].sort(
    (a, b) => a.untilMs - b.untilMs
  )) {
    lines.push({
      words: "transactions.do.lock.waits",
      values: { member: shortAddress(wait.member), time: time(wait.untilMs) },
    });
  }
  return lines;
}

/** When a change of rules applies, once the chain would take it. */
function rulesNotes(full: DoBody, reads: OwnRules): DoSay[] {
  const { rules, wallet, policyDelayMs } = reads;
  const typed = bodyAs(POLICY_SET_2_BODY, full);
  if (
    typed === null ||
    rules === "unknown" ||
    (rules !== null && policyDelayMs === null)
  ) {
    return [];
  }
  const timing = policySetTiming({
    body: typed,
    rules,
    signers: signersOf(wallet),
    nowMs: Date.now(),
    policyDelayMs: policyDelayMs ?? 0,
  });
  if (timing.atOnce) {
    const lines: DoSay[] = [
      {
        words: timing.first
          ? "transactions.do.rules.first"
          : "transactions.do.rules.atOnce",
      },
    ];
    if (timing.dropsWaiting) {
      lines.push({ words: "transactions.do.rules.drops" });
    }
    return lines;
  }
  const lines: DoSay[] = [
    {
      words: timing.byHelper
        ? "transactions.do.rules.waits.helper"
        : "transactions.do.rules.waits",
      values: { time: time(timing.appliesAtMs) },
    },
  ];
  if (timing.replacesWaiting) {
    lines.push({ words: "transactions.do.rules.replaces" });
  }
  return lines;
}

/** The member the rules name to stop a recovery alone, if any. */
function soloMember(rules: WalletRulesRead, nowMs: number): RuleMember | null {
  const policy = policyAt(rules, nowMs);
  return policy.soloStop === null
    ? null
    : (policy.members[policy.soloStop] ?? null);
}

/** What waits, and whether the member named for it can stop it alone. */
function stopNotes(rules: WalletRulesRead, nowMs: number): DoSay[] {
  const waiting = waitingAt(rules, nowMs);
  if (waiting === null || rules.pending === null) {
    return [{ words: "transactions.do.stop.none" }];
  }
  const lines: DoSay[] = [
    {
      words:
        waiting === "recovery"
          ? "transactions.do.stop.recovery"
          : "transactions.do.stop.weakening",
      values: { time: time(rules.pending.appliesAtMs) },
    },
  ];
  const solo = soloMember(rules, nowMs);
  if (waiting === "recovery" && solo !== null) {
    const again = rules.lastSoloStopMs + SOLO_STOP_EVERY_MS;
    lines.push(
      rules.lastSoloStopMs === 0 || again <= nowMs
        ? {
            words: "transactions.do.stop.solo",
            values: { member: memberText(solo) },
          }
        : {
            words: "transactions.do.stop.soloAgain",
            values: { member: memberText(solo), time: time(again) },
          }
    );
  }
  return lines;
}

/** A stop by the one member named for it waits on its own nonce lane. */
function stopLane({ rules, wallet }: OwnRules): number {
  return rules !== null &&
    rules !== "unknown" &&
    isSoloStop(rules, signersOf(wallet), Date.now())
    ? SOLO_STOP_LANE
    : SAFETY_LANE;
}

/** The stop the chain would refuse, in words; null when it would take it. */
function stopGuard(body: DoBody, reads: OwnRules): DoSay | null {
  const { rules, wallet } = reads;
  if (rules === "unknown") {
    return UNREAD;
  }
  const kind = whole(body["kind"]);
  if (kind === null) {
    return null;
  }
  const nowMs = Date.now();
  const problem = policyCancelProblem({
    body: { kind: Number(kind) },
    rules,
    signers: signersOf(wallet),
    nonceLane: stopLane(reads),
    nowMs,
  });
  if (problem === "SOLO_WAIT" && rules !== null) {
    const solo = soloMember(rules, nowMs);
    return {
      words: "transactions.do.stop.soloWait",
      values: {
        member: solo === null ? "" : memberText(solo),
        time: time(rules.lastSoloStopMs + SOLO_STOP_EVERY_MS),
      },
    };
  }
  switch (problem) {
    case null:
      return null;
    case "KIND":
      return { words: "transactions.do.stop.kind" };
    case "SIGNATURE_LIST":
      return { words: "transactions.do.member.signedTwice" };
    default:
      return refusedAs("POLICY_CANCEL", problem);
  }
}

/** When a recovery applies, and what it takes the place of. */
function recoveryNotes(reads: OwnRules): DoSay[] {
  const { rules, wallet, policyDelayMs } = reads;
  if (rules === "unknown" || policyDelayMs === null) {
    return [];
  }
  const timing = recoveryStartTiming({
    rules,
    signers: signersOf(wallet),
    nowMs: Date.now(),
    policyDelayMs,
  });
  if (timing === null) {
    return [];
  }
  const delay: Readonly<Record<typeof timing.delay, MessageKey>> = {
    fast: "transactions.do.recovery.fast",
    helpers: "transactions.do.recovery.helpers",
    normal: "transactions.do.recovery.normal",
  };
  const lines: DoSay[] = [
    { words: delay[timing.delay], values: { time: time(timing.appliesAtMs) } },
  ];
  if (timing.replaces !== null) {
    lines.push({
      words:
        timing.replaces === "recovery"
          ? "transactions.do.recovery.replaces.recovery"
          : "transactions.do.recovery.replaces.weakening",
    });
  }
  return lines;
}

// ------------------------------------------------------------ shared wallets

/**
 * A new shared wallet's rules: every member approves its payments and a
 * change to its rules. Each rule names each member, then needs all of
 * them; one member's rule is that member alone.
 */
function everyMemberNodes(body: DoBody): readonly unknown[] {
  const members = body["members"];
  const count = Array.isArray(members) ? members.length : 0;
  const run = (ruleClass: number) => [
    ...Array.from({ length: count }, (_, index) => ({
      class: ruleClass,
      op: SHARED_NODE.MEMBER,
      inputs: [],
      arg: `0x${index.toString(16).padStart(2, "0")}`,
    })),
    ...(count > 1
      ? [
          {
            class: ruleClass,
            op: SHARED_NODE.ALL,
            inputs: Array.from({ length: count }, (_, index) => index),
            arg: "0x",
          },
        ]
      : []),
  ];
  return count === 0
    ? []
    : [...run(RULE_CLASS.MONEY), ...run(RULE_CLASS.POLICY)];
}

/** The body as it is signed: its version, each member a wallet, its rules. */
function sharedBody(body: DoBody): DoBody {
  const members = body["members"];
  return {
    ...body,
    version: SHARED_POLICY_LIMITS.VERSION,
    members: Array.isArray(members)
      ? members.map((member: unknown) =>
          isRecord(member) ? { kind: MEMBER_KIND.WALLET, ...member } : member
        )
      : members,
    nodes: everyMemberNodes(body),
  };
}

interface SharedReads {
  /** The connected wallet's facts: whether it's in an identity. */
  readonly creator: WalletFacts | "unknown" | null;
}

/** A shared wallet's refusal in the screen's words. */
function sharedSay(
  refusal: ReturnType<typeof sharedCreateRefusal>
): DoSay | null {
  if (refusal === null) {
    return null;
  }
  const { say, member } = refusal;
  return member === null
    ? said(say)
    : { words: say.key, values: { member: memberText(member) } };
}

// ------------------------------------------------------------ proposals

/**
 * A proposal list's reads: the shared wallet a link names, its proposals,
 * and the network currency, which a payment's amount is said in.
 */
interface ProposalReads {
  readonly account: string | null;
  readonly proposals: readonly ProposalRow[] | null | "unknown";
  readonly currencyAsset: Hex | null;
}

const KIND_WORDS: Readonly<Record<ProposalRow["pair"]["kind"], MessageKey>> = {
  payment: "transactions.do.approve.pick.kind.payment",
  changeRules: "transactions.do.approve.pick.kind.changeRules",
  recovery: "transactions.do.approve.pick.kind.recovery",
  stopChange: "transactions.do.approve.pick.kind.stopChange",
  other: "transactions.do.approve.pick.kind.other",
};

/** The approvals so far, in words. */
function approvalsSay(count: number): DoSay {
  if (count === 0) {
    return { words: "transactions.do.approve.pick.approvals.none" };
  }
  return count === 1
    ? { words: "transactions.do.approve.pick.approvals.one" }
    : { words: "transactions.do.approve.pick.approvals", values: { count } };
}

/** What a proposal does, in a few words: a payment says how much, to whom. */
function proposalWhat(row: ProposalRow, currencyAsset: Hex | null): DoSay {
  const { payment } = row;
  if (row.pair.kind !== "payment" || payment === null) {
    return { words: KIND_WORDS[row.pair.kind] };
  }
  const currency =
    currencyAsset !== null &&
    payment.assetId.toLowerCase() === currencyAsset.toLowerCase();
  const amount = { kind: "amount", units: payment.amount } as const;
  if (payment.to === null) {
    return currency
      ? { words: "transactions.do.approve.pick.pay.amount", values: { amount } }
      : { words: KIND_WORDS.payment };
  }
  const to = shortAddress(payment.to);
  return currency
    ? {
        words: "transactions.do.approve.pick.pay.amountTo",
        values: { amount, to },
      }
    : { words: "transactions.do.approve.pick.pay.assetTo", values: { to } };
}

/**
 * A shared wallet's proposals to carry out, each with who proposed it, how
 * many members approved, and since or until when; a closed one shows,
 * closed.
 */
function proposalItems(reads: ProposalReads): readonly DoPickItem[] {
  const { proposals, currencyAsset } = reads;
  if (proposals === null || proposals === "unknown") {
    return [];
  }
  const nowMs = Date.now();
  return proposals.map((row): DoPickItem => {
    const closed = proposalClosedAt(row, nowMs);
    const lines: DoSay[] = [];
    if (row.creator !== null) {
      lines.push({
        words: "transactions.do.approve.pick.by",
        values: { wallet: shortAddress(row.creator) },
      });
    }
    lines.push(approvalsSay(row.memberApprovals));
    if (closed === null) {
      lines.push(
        row.queuedMs > 0
          ? {
              words: "transactions.do.approve.pick.waiting",
              values: { time: time(row.queuedMs) },
            }
          : {
              words: "transactions.do.approve.pick.ends",
              values: { time: time(row.expiresMs) },
            }
      );
    }
    const item: DoPickItem = {
      key: row.proposalId,
      value: row.proposalId,
      say: proposalWhat(row, currencyAsset),
      lines,
    };
    if (closed === null) {
      return item;
    }
    const words = `transactions.do.approve.pick.closed.${closed}` as MessageKey;
    return {
      ...item,
      unavailable:
        closed === "expired"
          ? { words, values: { time: time(row.expiresMs) } }
          : { words },
    };
  });
}

/** The proposal picked, as the list read it. */
function pickedRow(body: DoBody, reads: ProposalReads): ProposalRow | null {
  const id = body["proposalId"];
  const { proposals } = reads;
  if (typeof id !== "string" || proposals === null || proposals === "unknown") {
    return null;
  }
  const wanted = id.toLowerCase();
  return proposals.find((row) => row.proposalId === wanted) ?? null;
}

/** Whether a pick's read found a proposal. */
const isProposal = (value: unknown): value is ProposalRead =>
  isRecord(value) && typeof value["proposalId"] === "string";

// ------------------------------------------------------------ permissions

interface GrantScreenReads {
  readonly keys: IdentityKeysRead | null | "unknown";
  /** The identity's wallets, lowercase. */
  readonly wallets: readonly string[];
  readonly currencyAsset: Hex | null;
}

async function readGrantScreen(ctx: DoContext): Promise<GrantScreenReads> {
  const { identity, signal } = ctx;
  const [keys, found, ops] = await Promise.all([
    identity === null ? null : readIdentityKeys(identity.id, signal),
    identity === null
      ? null
      : chainGateway.getIdentity(identity.id, signal).catch(() => null),
    chainGateway.getOps(signal).catch(() => null),
  ]);
  return {
    keys,
    wallets: (found?.wallets ?? []).map((w) => w.toLowerCase()),
    currencyAsset: ops?.currencyAsset ?? null,
  };
}

/** The permission a link names, as the chain holds it. */
interface AcceptReads {
  /** The permission's id, lowercase; null for a link that names none. */
  readonly grantId: Hex | null;
  /** Null for none; "unknown" when it didn't read. */
  readonly grant: Awaited<ReturnType<typeof readGrant>> | "unknown";
  /** The operations GET /v1/ops lists, by name. */
  readonly listedOps: readonly string[];
}

async function readAccept(ctx: DoContext): Promise<AcceptReads> {
  const { params, signal } = ctx;
  const grantId = (params["grant"]?.toLowerCase() ?? null) as Hex | null;
  const [grant, ops] = await Promise.all([
    grantId === null
      ? null
      : readGrant(grantId, Date.now(), signal).catch(() => "unknown" as const),
    chainGateway.getOps(signal).catch(() => null),
  ]);
  return {
    grantId,
    grant,
    listedOps: (ops?.ops ?? []).map((op) => op.name),
  };
}

/** A fee limit of one $fake6529, in base units. */
const FEE_LIMIT = 10n ** 18n;
/** The fee limit's kind (chain-tx `budget_kinds`). */
const BUDGET_FEE = 4;
/** A permission given to a key of its own (chain-tx `ops.rs`). */
const GRANTEE_KEY = 1;
/** A key that is a wallet's address. */
const KEY_TYPE_WALLET = 1;
/** A permission lasts 30 days unless the person sets another end. */
const GRANT_MS = 30 * 86_400_000;

/**
 * The permissions the identity gave that it can still end, each with how
 * many kinds of transaction it covers, when it starts and ends, and what
 * is left of its fee limit.
 */
function grantItems(reads: GrantScreenReads): readonly DoPickItem[] {
  const { keys } = reads;
  if (keys === null || keys === "unknown") {
    return [];
  }
  const currency = reads.currencyAsset?.toLowerCase() ?? null;
  return revocableGrants(keys).map(({ keyId, keyType, grant }): DoPickItem => {
    const wallet = keyType === KEY_TYPE_WALLET ? wordAddress(keyId) : null;
    const count = grant.ops.length;
    const lines: DoSay[] = [
      count === 1
        ? { words: "transactions.records.words.kinds.one" }
        : { words: "transactions.records.words.kinds", values: { count } },
    ];
    if (grant.notBefore > keys.timeMs) {
      lines.push({
        words: "transactions.do.permitEnd.pick.starts",
        values: { time: time(grant.notBefore) },
      });
    }
    if (grant.expiresAt > 0) {
      const ended = grant.expiresAt <= keys.timeMs;
      lines.push({
        words: ended
          ? "transactions.do.permitEnd.pick.ended"
          : "transactions.do.permitEnd.pick.ends",
        values: { time: time(grant.expiresAt) },
      });
    }
    const fees = grant.budgets.find(
      (b) => b.kind === BUDGET_FEE && b.assetId.toLowerCase() === currency
    );
    if (fees !== undefined) {
      lines.push({
        words: "transactions.do.permitEnd.pick.fees",
        values: {
          left: { kind: "amount", units: fees.left },
          limit: { kind: "amount", units: fees.limit },
        },
      });
    }
    return {
      key: grant.grantId,
      value: grant.grantId,
      say:
        wallet === null
          ? {
              words: "transactions.do.permitEnd.pick.key",
              values: { key: shortAddress(keyId) },
            }
          : {
              words: "transactions.do.permitEnd.pick.wallet",
              values: { wallet: shortAddress(wallet) },
            },
      lines,
    };
  });
}

/** The permission picked, as the identity's keys read it. */
function pickedGrantVersion(
  body: DoBody,
  { keys }: GrantScreenReads
): number | null {
  const id = body["grantId"];
  if (typeof id !== "string" || keys === null || keys === "unknown") {
    return null;
  }
  const wanted = id.toLowerCase();
  const found = revocableGrants(keys).find(
    ({ grant }) => grant.grantId === wanted
  );
  return found?.grant.version ?? null;
}

// ------------------------------------------------------------ the entries

const LOCK_FIELDS: Readonly<Record<string, DoField<OwnRules>>> = {
  action: {
    kind: "choice",
    choices: [
      {
        value: LOCK_ACTION.LOCK,
        words: "transactions.do.lock.fields.action.choices.1",
      },
      {
        value: LOCK_ACTION.UNLOCK,
        words: "transactions.do.lock.fields.action.choices.2",
      },
    ],
  },
};

const STOP_FIELDS: Readonly<Record<string, DoField<OwnRules>>> = {
  kind: {
    kind: "choice",
    choices: [
      {
        value: CANCEL_KIND.WEAKENING,
        words: "transactions.do.stop.fields.kind.choices.1",
      },
      {
        value: CANCEL_KIND.RECOVERY,
        words: "transactions.do.stop.fields.kind.choices.2",
      },
    ],
  },
  // A wallet's own stop names no proposal.
  proposalId: { kind: "fixed", value: () => ZERO32 },
};

const SHARED_FIELDS: Readonly<Record<string, DoField<SharedReads>>> = {
  version: { kind: "fixed", value: () => SHARED_POLICY_LIMITS.VERSION },
  members: {
    kind: "list",
    item: {
      kind: "struct",
      fields: {
        id: {
          kind: "account",
          kinds: { field: "kind", wallet: MEMBER_KIND.WALLET },
        },
      },
    },
  },
  nodes: { kind: "fixed", value: (body) => everyMemberNodes(body) },
};

const EXECUTE_FIELDS: Readonly<Record<string, DoField<ProposalReads>>> = {
  proposalId: {
    kind: "pick",
    items: proposalItems,
    notes: ({ account, proposals }) => {
      if (account === null) {
        return [{ words: "transactions.do.execute.noShared" }];
      }
      if (proposals === "unknown") {
        return [{ words: "transactions.do.execute.unread" }];
      }
      return proposals === null || proposals.length === 0
        ? [{ words: "transactions.do.approve.pick.empty" }]
        : [];
    },
    read: (value, { signal }) =>
      typeof value === "string" && isWord(value)
        ? readProposal(value, signal)
        : Promise.resolve(null),
  },
  // The action the proposal picked carries out.
  opType: {
    kind: "fixed",
    value: (body, reads) => pickedRow(body, reads)?.pair.opType ?? null,
  },
  opVersion: {
    kind: "fixed",
    value: (body, reads) => pickedRow(body, reads)?.pair.opVersion ?? null,
  },
};

/** The fee limit every permission carries, in $fake6529. */
const feeBudgets = ({ currencyAsset }: GrantScreenReads) =>
  currencyAsset === null
    ? []
    : [{ kind: BUDGET_FEE, assetId: currencyAsset, limit: FEE_LIMIT }];

const GRANT_FIELDS: Readonly<Record<string, DoField<GrantScreenReads>>> = {
  // For now a permission goes to another wallet, by its address.
  granteeKind: { kind: "fixed", value: () => GRANTEE_KEY },
  grantee: { kind: "wallet" },
  granteeKeyType: { kind: "fixed", value: () => KEY_TYPE_WALLET },
  granteePublicKey: { kind: "fixed", value: () => "0x" },
  ops: { kind: "ops" },
  flags: { kind: "fixed", value: () => 0 },
  scopes: { kind: "fixed", value: () => [] },
  budgets: { kind: "fixed", value: (_body, reads) => feeBudgets(reads) },
  notBefore: { kind: "fixed", value: () => 0n },
  expiresAt: { kind: "timeMs" },
  acceptMode: { kind: "fixed", value: () => 0 },
};

const ACCEPT_FIELDS: Readonly<Record<string, DoField<AcceptReads>>> = {
  grantId: { kind: "fixed", value: (_body, { grantId }) => grantId },
  // The version as read, so the chain refuses the answer if it changed.
  expectedVersion: {
    kind: "fixed",
    value: (_body, { grant }) =>
      grant === null || grant === "unknown" ? null : grant.version,
  },
  accept: { kind: "fixed", value: () => true },
};

const REVOKE_FIELDS: Readonly<Record<string, DoField<GrantScreenReads>>> = {
  grantId: {
    kind: "pick",
    items: grantItems,
    notes: ({ keys }) =>
      keys !== null && keys !== "unknown" && revocableGrants(keys).length === 0
        ? [{ words: "transactions.do.permitEnd.pick.empty" }]
        : [],
  },
  // The version as read, so the chain refuses the end if it changed.
  expectedVersion: {
    kind: "fixed",
    value: (body, reads) => pickedGrantVersion(body, reads),
  },
};

export const WALLET_ENTRIES: readonly DoEntry[] = [
  doEntry<OwnRules>({
    op: "WALLET_LOCK",
    row: "lock",
    slug: "lock-wallet",
    actor: "wallet",
    lane: SAFETY_LANE,
    reads: readOwnRules,
    prefill: ({ rules }) => ({
      action:
        rules !== null &&
        rules !== "unknown" &&
        lockAt(rules, Date.now()).lock !== null
          ? LOCK_ACTION.UNLOCK
          : LOCK_ACTION.LOCK,
    }),
    fields: LOCK_FIELDS,
    notes: (_body, { rules }) =>
      rules === null || rules === "unknown" ? [] : lockNotes(rules, Date.now()),
    guard: (body, { rules, wallet }) => {
      if (rules === "unknown") {
        return UNREAD;
      }
      const action = whole(body["action"]);
      return action === null
        ? null
        : said(
            walletLockGuard({
              action: Number(action),
              rules,
              signers: signersOf(wallet),
              nowMs: Date.now(),
            })
          );
    },
  }),
  doEntry<OwnRules>({
    op: "POLICY_SET",
    row: "rules",
    slug: "set-signing-rules",
    actor: "wallet",
    reads: readOwnRules,
    prefill: rulesBody,
    fields: RULES_FIELDS,
    notes: (body, reads, ctx) =>
      rulesNotes(withFixed(RULES_FIELDS, body, reads, ctx), reads),
    guard: (body, reads, ctx) => {
      const { rules, wallet } = reads;
      if (rules === "unknown") {
        return UNREAD;
      }
      const count = rules === null ? null : sameCount(body, reads);
      if (count !== null) {
        return count;
      }
      const typed = bodyAs(
        POLICY_SET_2_BODY,
        withFixed(RULES_FIELDS, body, reads, ctx)
      );
      return typed === null
        ? null
        : said(
            policySetGuard({
              body: typed,
              rules,
              signers: signersOf(wallet),
              nowMs: Date.now(),
            })
          );
    },
  }),
  doEntry<OwnRules>({
    op: "POLICY_CANCEL",
    row: "stop",
    slug: "cancel-waiting-change",
    actor: "wallet",
    lane: (_body, reads) => stopLane(reads),
    reads: readOwnRules,
    prefill: ({ rules }) =>
      (rules === "unknown" ? null : policyCancelPrefill(rules, Date.now())) ?? {
        kind: CANCEL_KIND.WEAKENING,
      },
    fields: STOP_FIELDS,
    notes: (_body, { rules }) =>
      rules === null || rules === "unknown" ? [] : stopNotes(rules, Date.now()),
    guard: (body, reads) => stopGuard(body, reads),
  }),
  doEntry<OwnRules>({
    op: "RECOVERY_START",
    row: "recovery",
    slug: "start-recovery",
    actor: "wallet",
    lane: SAFETY_LANE,
    reads: readOwnRules,
    prefill: rulesBody,
    fields: RECOVERY_FIELDS,
    notes: (_body, reads) => recoveryNotes(reads),
    guard: (body, reads, ctx) => {
      const { rules, wallet } = reads;
      if (rules === "unknown") {
        return UNREAD;
      }
      const count = rules === null ? null : sameCount(body, reads);
      if (count !== null) {
        return count;
      }
      const typed = bodyAs(
        RECOVERY_START_2_BODY,
        withFixed(RECOVERY_FIELDS, body, reads, ctx)
      );
      const refusal =
        typed === null
          ? null
          : recoveryStartRefusal({
              body: typed,
              rules,
              signers: signersOf(wallet),
              nowMs: Date.now(),
            });
      if (refusal === null) {
        return null;
      }
      return refusal.member === null
        ? { words: refusal.key }
        : {
            words: refusal.key,
            values: { member: memberText(refusal.member) },
          };
    },
  }),
  doEntry<SharedReads>({
    op: "SHARED_CREATE",
    row: "shared",
    slug: "create-shared-wallet",
    actor: "identity",
    reads: async ({ wallet, signal }) => ({
      creator: wallet === null ? null : await readWalletFacts(wallet, signal),
    }),
    prefill: (_reads, { wallet }) => ({
      members:
        wallet === null
          ? []
          : [{ kind: MEMBER_KIND.WALLET, id: addressWord(wallet) }],
    }),
    fields: SHARED_FIELDS,
    guard: (body, { creator }) => {
      if (
        creator !== null &&
        creator !== "unknown" &&
        creator.identity === null
      ) {
        return { words: "transactions.do.shared.noIdentity" };
      }
      const typed = bodyAs(SHARED_CREATE_BODY, sharedBody(body));
      return typed === null ? null : said(sharedPolicyGuard(typed));
    },
    // Each member has signed on the 6529 chain before: each is read once,
    // at review.
    check: async (body, { creator }, ctx) => {
      const typed = bodyAs(SHARED_CREATE_BODY, sharedBody(body));
      if (typed === null || creator === null || creator === "unknown") {
        return { words: "transactions.do.shared.unread" };
      }
      const facts = new Map<string, WalletFacts>();
      for (const member of typed.members) {
        const address = wordAddress(member.id);
        if (address !== null && !facts.has(address)) {
          const read = await readWalletFacts(address, ctx.signal);
          if (read === "unknown") {
            return { words: "transactions.do.shared.unread" };
          }
          facts.set(address, read);
        }
      }
      return sharedSay(sharedCreateRefusal({ body: typed, creator, facts }));
    },
  }),
  doEntry<ProposalReads>({
    op: "PROPOSAL_EXECUTE",
    row: "execute",
    slug: "carry-out-proposal",
    actor: "wallet",
    // The shared wallet whose proposal is carried out, by its id.
    query: { shared: isWord },
    reads: async ({ params, signal }) => {
      const account = params["shared"]?.toLowerCase() ?? null;
      const [proposals, ops] = await Promise.all([
        account === null ? null : readProposals(account, signal),
        chainGateway.getOps(signal).catch(() => null),
      ]);
      return { account, proposals, currencyAsset: ops?.currencyAsset ?? null };
    },
    fields: EXECUTE_FIELDS,
    notes: (_body, _reads, _ctx, found) => {
      const proposal = found["proposalId"];
      if (!isProposal(proposal)) {
        return [];
      }
      const say = said(proposalExecuteSay(proposal, Date.now()));
      return say === null ? [] : [say];
    },
    guard: (_body, _reads, _ctx, found) => {
      const proposal = found["proposalId"];
      if (proposal === "unknown") {
        return { words: "transactions.do.execute.unread" };
      }
      if (!isProposal(proposal)) {
        return null;
      }
      const say = proposalExecuteSay(proposal, Date.now());
      return say.tone === "bad" ? said(say) : null;
    },
  }),
  doEntry<GrantScreenReads>({
    op: "CAPABILITY_GRANT",
    row: "permit",
    slug: "give-permission",
    actor: "identity",
    reads: readGrantScreen,
    prefill: () => ({
      ops: [],
      expiresAt: BigInt(Date.now() + GRANT_MS),
    }),
    fields: GRANT_FIELDS,
    guard: (body, reads, ctx) => {
      const { keys, wallets, currencyAsset } = reads;
      if (keys === "unknown" || currencyAsset === null) {
        return { words: "transactions.do.permit.unread" };
      }
      const typed = bodyAs(
        CAPABILITY_GRANT_BODY,
        withFixed(GRANT_FIELDS, body, reads, ctx)
      );
      if (typed === null || keys === null) {
        return null;
      }
      return said(
        capabilityGrantGuard(typed, {
          keys,
          wallets,
          currencyAsset,
          nowMs: Date.now(),
        })
      );
    },
  }),
  doEntry<AcceptReads>({
    op: "CAPABILITY_ACCEPT",
    row: "permitAccept",
    slug: "accept-permission",
    actor: "identity",
    // The permission to accept, by its id, from the link that offers it.
    query: { grant: isWord },
    reads: readAccept,
    fields: ACCEPT_FIELDS,
    guard: (body, reads, ctx) => {
      const { grantId, grant, listedOps } = reads;
      if (grantId === null || grant === null) {
        return { words: "transactions.do.permitAccept.noGrant" };
      }
      if (grant === "unknown") {
        return { words: "transactions.do.permit.unread" };
      }
      const typed = bodyAs(
        CAPABILITY_ACCEPT_BODY,
        withFixed(ACCEPT_FIELDS, body, reads, ctx)
      );
      return typed === null
        ? null
        : said(capabilityAcceptGuard(typed, { listedOps }));
    },
  }),
  doEntry<GrantScreenReads>({
    op: "CAPABILITY_REVOKE",
    row: "permitEnd",
    slug: "end-permission",
    actor: "identity",
    reads: readGrantScreen,
    fields: REVOKE_FIELDS,
    guard: (body, reads, ctx) => {
      const { keys } = reads;
      if (keys === "unknown") {
        return { words: "transactions.do.permit.unread" };
      }
      const typed = bodyAs(
        CAPABILITY_REVOKE_BODY,
        withFixed(REVOKE_FIELDS, body, reads, ctx)
      );
      return typed === null || keys === null
        ? null
        : said(capabilityRevokeGuard(typed, keys));
    },
  }),
];
