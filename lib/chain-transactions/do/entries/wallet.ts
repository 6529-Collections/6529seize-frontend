import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { ZERO32 } from "@/lib/chain/codec/envelope";
import {
  CANCEL_KIND,
  LOCK_ACTION,
  POLICY_SET_2_BODY,
  RECOVERY_START_2_BODY,
} from "@/lib/chain/codec/walletOps";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { isRecord, whole } from "@/lib/chain-transactions/typedValues";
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
  ruleVersionOf,
  SOLO_STOP_EVERY_MS,
  SOLO_STOP_LANE,
  waitingAt,
  waitsKey,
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
  recoveryStartRefusal,
  recoveryStartTiming,
  startersOf,
} from "@/lib/chain-transactions/wallet/recoveryStart";
import { refusalWords } from "@/lib/chain-transactions/wallet/refusals";
import {
  readNamedByIdentity,
  readWalletFacts,
} from "@/lib/chain-transactions/wallet/shared";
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

import { WALLET_PERMISSION_ENTRIES } from "./wallet-permissions";
import { WALLET_SHARED_ENTRIES } from "./wallet-shared";
import {
  addressWord,
  bodyAs,
  memberText,
  said,
  time,
  withFixed,
} from "./wallet-values";

/**
 * The /transactions/do screens of the page's wallet group (rows.ts), each
 * written with `doEntry`: a wallet's own rules here, shared wallets in
 * wallet-shared.ts and an identity's permissions in wallet-permissions.ts.
 * This list adds them all, and nowhere else does.
 *
 * A wallet's own rules decide who signs its changes. Each screen reads
 * them and says, before any draft is asked for, what the chain would
 * refuse. For now the connected wallet signs alone, as itself; where the
 * rules need more members than it, the screen says so.
 *
 * Making a proposal and answering one come with the validator's whole
 * transaction of a first form.
 */

/** The chain's own words for a refusal of `op`, by its name. */
const refusedAs = (op: string, name: string): DoSay => ({
  words: refusalWords(op, name),
});

/** The first of the nonce lanes a lock and a recovery take (walletOps.ts). */
const SAFETY_LANE = 8;

// ------------------------------------------------------------ a wallet's own rules

/** What a screen of a wallet's own rules reads: them, and who signs. */
interface OwnRules {
  /** Null for a wallet with no rules; "unknown" when they didn't read. */
  readonly rules: WalletRulesRead | null | "unknown";
  /** The connected wallet, lowercase; null before one is connected. */
  readonly wallet: Hex | null;
  /** How long a looser change waits (GET /v1/ops); null when unread. */
  readonly policyDelayMs: number | null;
  /**
   * The rule version at the head (GET /v1/ops); null when unread, which
   * the timing judges as the later rules (policyChange.ts `stopWaits`).
   */
  readonly ruleVersion: number | null;
}

async function readOwnRules(ctx: DoContext): Promise<OwnRules> {
  const { wallet, signal } = ctx;
  const [rules, ops] = await Promise.all([
    wallet === null ? ("unknown" as const) : readWalletRulesOf(wallet, signal),
    chainGateway.getOps(signal).catch(() => null),
  ]);
  return {
    rules,
    wallet,
    policyDelayMs: policyDelayMsOf(ops),
    ruleVersion: ruleVersionOf(ops),
  };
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

/**
 * The rules in force as a body to start from; the first rules for a
 * wallet with none. Null where a member of the rules in force has an id
 * that holds no address: the page can't show it, so it changes nothing.
 */
function rulesBody({ rules, wallet }: OwnRules, nowMs: number): DoBody | null {
  if (rules === null || rules === "unknown") {
    return firstRules(wallet);
  }
  return policyBodyOf(policyAt(rules, nowMs));
}

/** The rules name a member the page can't show (`rulesBody`). */
const UNSHOWN: DoSay = { words: "transactions.do.rules.unshown" };

/** How long a change to the rules waits didn't read (GET /v1/ops). */
const DELAY_UNREAD: DoSay = { words: "transactions.do.rules.delayUnread" };

/**
 * Why the rules and recovery screens can't check a change at all: the
 * rules didn't read, they name a member the page can't show, or, for a
 * wallet with rules, how long a change waits didn't read, so the screen
 * couldn't say when it applies.
 */
function rulesUnread(reads: OwnRules, nowMs: number): DoSay | null {
  if (reads.rules === "unknown") {
    return UNREAD;
  }
  if (reads.rules === null) {
    return null;
  }
  if (rulesBody(reads, nowMs) === null) {
    return UNSHOWN;
  }
  return reads.policyDelayMs === null ? DELAY_UNREAD : null;
}

/** The members the rules in force at `nowMs` name, in their places. */
const membersNow = (reads: OwnRules, nowMs: number): readonly unknown[] => {
  const members = rulesBody(reads, nowMs)?.["members"];
  return Array.isArray(members) ? members : [];
};

/**
 * The rules name members by their place in the list, and keep their
 * shape here, so a member is replaced where it stands and the list keeps
 * its length.
 */
function sameCount(body: DoBody, reads: OwnRules, nowMs: number): DoSay | null {
  const members = body["members"];
  const count = membersNow(reads, nowMs).length;
  return Array.isArray(members) && members.length !== count
    ? { words: "transactions.do.rules.sameCount", values: { count } }
    : null;
}

/** A member's id word, lowercase; null where it has none. */
const memberId = (member: unknown): string | null =>
  isRecord(member) && typeof member["id"] === "string"
    ? member["id"].toLowerCase()
    : null;

/**
 * A wallet's first rules apply at once, and their rules for payments and
 * for changes name member 1 alone (`firstRules`). So the wallet stays
 * member 1, as a wallet: replaced, it would sign itself out of its own
 * rules.
 */
function firstKeepsWallet(body: DoBody, wallet: Hex | null): DoSay | null {
  const members = body["members"];
  const first: unknown = Array.isArray(members) ? members[0] : undefined;
  const kind = isRecord(first) ? whole(first["kind"]) : null;
  const kept =
    wallet === null ||
    (memberId(first) === addressWord(wallet) &&
      kind === BigInt(MEMBER_KIND.WALLET));
  return kept ? null : { words: "transactions.do.rules.firstKeep" };
}

/**
 * Who can stop a recovery alone is picked from the members in force, by
 * their place in the list. When the member at the picked place is
 * replaced, the place would name the new wallet, which wasn't the one
 * picked, so the person picks again.
 */
function soloStopMoved(
  body: DoBody,
  reads: OwnRules,
  nowMs: number
): DoSay | null {
  const at = whole(body["soloStop"]);
  if (at === null || at === BigInt(WALLET_POLICY_LIMITS.SOLO_STOP_NONE)) {
    return null;
  }
  const place = Number(at);
  const members = body["members"];
  const picked = memberId(membersNow(reads, nowMs)[place]);
  const signed = Array.isArray(members) ? memberId(members[place]) : null;
  return picked !== null && picked === signed
    ? null
    : {
        words: "transactions.do.rules.soloStopMoved",
        values: { number: place + 1 },
      };
}

/** The members of new rules couldn't be read, so they can't be checked. */
const MEMBERS_UNREAD: DoSay = { words: "transactions.do.rules.unreadMembers" };

/**
 * At review, what the chain reads of new rules' members (chain-exec
 * `wallet.rs`, `needed` and `first_policy_set`), each read once:
 * - a member that is new, or of a new kind, and doesn't sign needs its own
 *   signature (a NEW_SIGNER entry) when it is a recovery contact, or when
 *   it has never signed on the 6529 chain (MEMBER_UNPROVEN). The page
 *   gathers no such signature, so it refuses both;
 * - a wallet's first rules are refused while its identity's rules, in
 *   force or waiting, name it (POLICY_ON_MEMBER).
 * A read that fails refuses, so nothing unchecked goes to the wallet.
 */
async function membersCheck(
  op: "POLICY_SET" | "RECOVERY_START",
  body: DoBody,
  reads: OwnRules,
  ctx: DoContext
): Promise<DoSay | null> {
  const { rules, wallet } = reads;
  const nowMs = Date.now();
  const unread = rulesUnread(reads, nowMs);
  if (unread !== null || rules === "unknown" || wallet === null) {
    return unread ?? UNREAD;
  }
  const before = rules === null ? [] : policyAt(rules, nowMs).members;
  const fresh = freshMembers(body, before, wallet);
  if (!Array.isArray(fresh)) {
    return fresh;
  }
  for (const address of fresh) {
    const facts = await readWalletFacts(address, ctx.signal);
    if (facts === "unknown") {
      return MEMBERS_UNREAD;
    }
    if (!facts.proven) {
      return refusedAs(op, "MEMBER_UNPROVEN");
    }
  }
  return rules === null ? firstRulesCheck(wallet, ctx) : null;
}

/**
 * The addresses of the body's members that are new, or of a new kind,
 * and don't sign, each once; a refusal instead where one of them is a
 * recovery contact, which has to sign as well.
 */
function freshMembers(
  body: DoBody,
  before: readonly RuleMember[],
  wallet: Hex
): string[] | DoSay {
  const members = body["members"];
  const fresh = new Set<string>();
  for (const member of Array.isArray(members) ? members : []) {
    const id = memberId(member);
    const address = id === null ? null : wordAddress(id);
    const kind = isRecord(member) ? whole(member["kind"]) : null;
    const kept = before.some(
      (m) => m.address === address && BigInt(m.kind) === kind
    );
    if (address === null || kept || address === wallet) {
      continue;
    }
    if (kind === BigInt(MEMBER_KIND.HELPER)) {
      return {
        words: "transactions.do.rules.newHelper",
        values: { member: shortAddress(address) },
      };
    }
    fresh.add(address);
  }
  return [...fresh];
}

/** A wallet's first rules, refused while its identity's rules name it. */
async function firstRulesCheck(
  wallet: Hex,
  ctx: DoContext
): Promise<DoSay | null> {
  const own = await readWalletFacts(wallet, ctx.signal);
  if (own === "unknown") {
    return MEMBERS_UNREAD;
  }
  if (own.identity === null) {
    return null;
  }
  const named = await readNamedByIdentity(own.identity, wallet, ctx.signal);
  if (named === "unknown") {
    return MEMBERS_UNREAD;
  }
  return named ? refusedAs("POLICY_SET", "POLICY_ON_MEMBER") : null;
}

/** The member who can stop a recovery alone, or no one. */
function soloStopItems(reads: OwnRules): readonly DoPickItem[] {
  const items: DoPickItem[] = [];
  for (const [index, member] of membersNow(reads, Date.now()).entries()) {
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

/**
 * The time a screen judges by, read once for each guard, notes or field
 * the page asks for, so one answer never spans two times.
 */
type Clock = () => number;

const CLOCK: Clock = () => Date.now();

/** A clock stopped at `nowMs`, for the fields one guard or notes reads. */
const stoppedAt =
  (nowMs: number): Clock =>
  () =>
    nowMs;

/**
 * A wallet's rules, as POLICY_SET 2 and RECOVERY_START 2 carry them, with
 * the rules in force at the clock's time.
 */
const rulesFields = (
  clock: Clock
): Readonly<Record<string, DoField<OwnRules>>> => ({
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
    value: (_body, reads) => rulesBody(reads, clock())?.["nodes"] ?? [],
  },
  dailyLimit: { kind: "amount" },
  recoveryDelayDays: {
    kind: "number",
    min: BigInt(WALLET_POLICY_LIMITS.MIN_RECOVERY_DAYS),
    max: BigInt(WALLET_POLICY_LIMITS.MAX_RECOVERY_DAYS),
  },
  soloStop: { kind: "pick", items: soloStopItems },
});

/** A recovery's fields: the new rules, and the members who start it. */
const recoveryFields = (
  clock: Clock
): Readonly<Record<string, DoField<OwnRules>>> => ({
  ...rulesFields(clock),
  // The members who start it are the members who sign it.
  starters: {
    kind: "fixed",
    value: (_body, { rules, wallet }) =>
      rules === "unknown"
        ? 0
        : (startersOf(rules, signersOf(wallet), clock()) ?? 0),
  },
});

const RULES_FIELDS = rulesFields(CLOCK);
const RECOVERY_FIELDS = recoveryFields(CLOCK);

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
function rulesNotes(body: DoBody, reads: OwnRules, ctx: DoContext): DoSay[] {
  const { rules, wallet, policyDelayMs } = reads;
  const nowMs = Date.now();
  const full = withFixed(rulesFields(stoppedAt(nowMs)), body, reads, ctx);
  const typed = bodyAs(POLICY_SET_2_BODY, full);
  if (
    typed === null ||
    rules === "unknown" ||
    rulesUnread(reads, nowMs) !== null ||
    (rules !== null && policyDelayMs === null)
  ) {
    return [];
  }
  const timing = policySetTiming({
    body: typed,
    rules,
    signers: signersOf(wallet),
    nowMs,
    policyDelayMs: policyDelayMs ?? 0,
    ruleVersion: reads.ruleVersion,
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
    { words: waitsKey(timing), values: { time: time(timing.appliesAtMs) } },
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
function stopLane({ rules, wallet }: OwnRules, nowMs: number): number {
  return rules !== null &&
    rules !== "unknown" &&
    isSoloStop(rules, signersOf(wallet), nowMs)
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
    nonceLane: stopLane(reads, nowMs),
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
    case "KEY_NOT_BOUND":
    case "SIGNER_THRESHOLD":
    case "SOLO_WAIT":
    case "NOT_FOUND":
      return refusedAs("POLICY_CANCEL", problem);
  }
}

/** When a recovery applies, and what it takes the place of. */
function recoveryNotes(reads: OwnRules): DoSay[] {
  const { rules, wallet, policyDelayMs } = reads;
  const nowMs = Date.now();
  if (
    rules === "unknown" ||
    rulesUnread(reads, nowMs) !== null ||
    policyDelayMs === null
  ) {
    return [];
  }
  const timing = recoveryStartTiming({
    rules,
    signers: signersOf(wallet),
    nowMs,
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

export const WALLET_ENTRIES: readonly DoEntry[] = [
  doEntry<OwnRules>({
    op: "WALLET_LOCK",
    row: "lock",
    slug: "lock-wallet",
    actor: "wallet",
    lane: SAFETY_LANE,
    reads: readOwnRules,
    // Unlock only a confirmed lock. A lock one member holds alone is
    // confirmed by locking again, the step a member who signs payments
    // takes for safety, so the screen starts there.
    prefill: ({ rules }) => ({
      action:
        rules !== null &&
        rules !== "unknown" &&
        lockAt(rules, Date.now()).lock?.confirmed === true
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
    prefill: (reads) => rulesBody(reads, Date.now()) ?? {},
    fields: RULES_FIELDS,
    notes: (body, reads, ctx) => rulesNotes(body, reads, ctx),
    guard: (body, reads, ctx) => {
      const { rules, wallet } = reads;
      const nowMs = Date.now();
      const unread = rulesUnread(reads, nowMs);
      if (unread !== null || rules === "unknown") {
        return unread ?? UNREAD;
      }
      // The members a change can name: the wallet itself first, in its
      // first rules; else the members in force, each in its place.
      const listed =
        rules === null
          ? firstKeepsWallet(body, wallet)
          : sameCount(body, reads, nowMs);
      if (listed !== null) {
        return listed;
      }
      const moved = soloStopMoved(body, reads, nowMs);
      if (moved !== null) {
        return moved;
      }
      const typed = bodyAs(
        POLICY_SET_2_BODY,
        withFixed(rulesFields(stoppedAt(nowMs)), body, reads, ctx)
      );
      return typed === null
        ? null
        : said(
            policySetGuard({
              body: typed,
              rules,
              signers: signersOf(wallet),
              nowMs,
              ruleVersion: reads.ruleVersion,
            })
          );
    },
    check: (body, reads, ctx) => membersCheck("POLICY_SET", body, reads, ctx),
  }),
  doEntry<OwnRules>({
    op: "POLICY_CANCEL",
    row: "stop",
    slug: "cancel-waiting-change",
    actor: "wallet",
    lane: (_body, reads) => stopLane(reads, Date.now()),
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
    prefill: (reads) => rulesBody(reads, Date.now()) ?? {},
    fields: RECOVERY_FIELDS,
    notes: (_body, reads) => recoveryNotes(reads),
    guard: (body, reads, ctx) => {
      const { rules, wallet } = reads;
      const nowMs = Date.now();
      const unread = rulesUnread(reads, nowMs);
      if (unread !== null || rules === "unknown") {
        return unread ?? UNREAD;
      }
      const count = rules === null ? null : sameCount(body, reads, nowMs);
      if (count !== null) {
        return count;
      }
      const moved = soloStopMoved(body, reads, nowMs);
      if (moved !== null) {
        return moved;
      }
      const typed = bodyAs(
        RECOVERY_START_2_BODY,
        withFixed(recoveryFields(stoppedAt(nowMs)), body, reads, ctx)
      );
      const refusal =
        typed === null
          ? null
          : recoveryStartRefusal({
              body: typed,
              rules,
              signers: signersOf(wallet),
              nowMs,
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
    check: (body, reads, ctx) =>
      membersCheck("RECOVERY_START", body, reads, ctx),
  }),
  ...WALLET_SHARED_ENTRIES,
  ...WALLET_PERMISSION_ENTRIES,
];
