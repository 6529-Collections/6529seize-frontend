import { chainGatewayGet } from "@/lib/chain-identity/gateway";

import type { RuleMember, RuleNode } from "./policyRules";

/**
 * A wallet's own rules, as GET /v1/wallets/{wallet} serves them (chain-api
 * `wallets.rs`): the rules in force with their members and nodes, the lock
 * and who waits to lock again, a waiting change or recovery, and when the
 * member who may stop a recovery alone can do so next. The node reads the
 * record as in force at the read's time, so a change due by then is the
 * rules, and a recovery that came into force has ended the lock.
 */

/** A wallet's rules: Policy version 2. */
export interface WalletPolicyRead {
  readonly members: readonly RuleMember[];
  readonly nodes: readonly RuleNode[];
  /** What its everyday signers may pay each day, in base units. */
  readonly dailyLimit: bigint;
  readonly recoveryDelayDays: number;
  /** The member who may stop a recovery alone, by index; null for none. */
  readonly soloStop: number | null;
}

/** The lock in force: who locked, and whether the payment signers confirmed it. */
export interface WalletLock {
  readonly locker: string;
  readonly confirmed: boolean;
  readonly sinceMs: number;
  /** When an unconfirmed lock lapses; null for a confirmed one, which never does. */
  readonly lapseAtMs: number | null;
}

/** A member whose lock ended, waiting before it may lock alone again. */
export interface WalletCooldown {
  readonly member: string;
  readonly untilMs: number;
}

/** A change to the rules, or a recovery, waiting until `appliesAtMs`. */
export interface WalletPending {
  readonly kind: "recovery" | "weakening";
  readonly appliesAtMs: number;
  readonly policy: WalletPolicyRead;
}

export interface WalletRulesRead {
  readonly wallet: string;
  /** The read's time, ms: the lock and the list below are as they stood then. */
  readonly timeMs: number;
  readonly balance: bigint;
  readonly policy: WalletPolicyRead;
  readonly lock: WalletLock | null;
  readonly cooldown: readonly WalletCooldown[];
  readonly pending: WalletPending | null;
  readonly lastSoloStopMs: number;
  /** When the solo stop member may stop a recovery alone again; null if any time. */
  readonly soloStopAgainAtMs: number | null;
}

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
/** Whole bytes of hex: 0x and an even count of hex digits. */
const isHexBytes = (value: string): boolean =>
  /^0x[0-9a-fA-F]*$/.test(value) && value.length % 2 === 0;

const byte = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 255;

const ms = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

const digits = (value: unknown): value is string =>
  typeof value === "string" && /^\d+$/.test(value);

const address = (value: unknown): string | null =>
  typeof value === "string" && ADDRESS.test(value) ? value.toLowerCase() : null;

/** A list read item by item; null if any item doesn't read. */
function listOf<T>(value: unknown, item: (v: unknown, i: number) => T | null) {
  if (!Array.isArray(value)) {
    return null;
  }
  const out: T[] = [];
  for (const [i, v] of value.entries()) {
    const read = item(v, i);
    if (read === null) {
      return null;
    }
    out.push(read);
  }
  return out;
}

function memberOf(value: unknown, position: number): RuleMember | null {
  if (!isRecord(value) || value["index"] !== position || !byte(value["kind"])) {
    return null;
  }
  const raw = value["address"];
  const key = address(raw);
  if (raw !== null && key === null) {
    return null;
  }
  return { index: position, kind: value["kind"], address: key };
}

function nodeOf(value: unknown): RuleNode | null {
  if (!isRecord(value) || !byte(value["class"]) || !byte(value["op"])) {
    return null;
  }
  const inputs = listOf(value["inputs"], (v) => (byte(v) ? v : null));
  const arg = value["arg"];
  if (inputs === null || typeof arg !== "string" || !isHexBytes(arg)) {
    return null;
  }
  return {
    class: value["class"],
    op: value["op"],
    inputs,
    arg: arg.toLowerCase(),
  };
}

/** A Policy v2 as `policy_json` writes it; null if any part doesn't read. */
export function walletPolicyOf(value: unknown): WalletPolicyRead | null {
  if (!isRecord(value)) {
    return null;
  }
  const members = listOf(value["members"], memberOf);
  const nodes = listOf(value["nodes"], nodeOf);
  const days = value["recoveryDelayDays"];
  const solo = value["soloStop"];
  if (
    members === null ||
    nodes === null ||
    !digits(value["dailyLimit"]) ||
    !Number.isInteger(days) ||
    (solo !== null && !byte(solo))
  ) {
    return null;
  }
  return {
    members,
    nodes,
    dailyLimit: BigInt(value["dailyLimit"]),
    recoveryDelayDays: days as number,
    soloStop: solo,
  };
}

function lockOf(value: unknown): WalletLock | null | undefined {
  if (value === null) {
    return null;
  }
  if (!isRecord(value)) {
    return undefined;
  }
  const locker = address(value["locker"]);
  const confirmed = value["confirmed"];
  const lapse = value["lapseAtMs"];
  const firm = confirmed === 1 || confirmed === true;
  if (
    locker === null ||
    !(firm || confirmed === 0 || confirmed === false) ||
    !ms(value["sinceMs"]) ||
    (firm ? lapse !== null && lapse !== undefined : !ms(lapse))
  ) {
    return undefined;
  }
  return {
    locker,
    confirmed: firm,
    sinceMs: value["sinceMs"],
    lapseAtMs: firm ? null : (lapse as number),
  };
}

function cooldownOf(value: unknown): WalletCooldown | null {
  if (!isRecord(value)) {
    return null;
  }
  const member = address(value["member"]);
  return member !== null && ms(value["untilMs"])
    ? { member, untilMs: value["untilMs"] }
    : null;
}

function pendingOf(value: unknown): WalletPending | null | undefined {
  if (value === null || value === undefined) {
    return null;
  }
  if (!isRecord(value)) {
    return undefined;
  }
  const kind = value["kind"];
  const policy = walletPolicyOf(value["policy"]);
  if (
    (kind !== "recovery" && kind !== "weakening") ||
    !ms(value["appliesAtMs"]) ||
    policy === null
  ) {
    return undefined;
  }
  return { kind, appliesAtMs: value["appliesAtMs"], policy };
}

/**
 * The answer of GET /v1/wallets/{wallet}; null when any part doesn't read,
 * so nothing is judged from rules read in part.
 */
export function walletRulesOf(data: unknown): WalletRulesRead | null {
  if (!isRecord(data)) {
    return null;
  }
  const wallet = address(data["wallet"]);
  const policy = walletPolicyOf(data["policy"]);
  const lock = lockOf(data["lock"] ?? null);
  const cooldown = listOf(data["lockCooldown"], cooldownOf);
  const pending = pendingOf(data["pending"]);
  const again = data["soloStopAgainAtMs"] ?? null;
  if (
    wallet === null ||
    policy === null ||
    lock === undefined ||
    cooldown === null ||
    pending === undefined ||
    !ms(data["timeMs"]) ||
    !digits(data["balance"]) ||
    !ms(data["lastSoloStopMs"]) ||
    (again !== null && !ms(again))
  ) {
    return null;
  }
  return {
    wallet,
    timeMs: data["timeMs"],
    balance: BigInt(data["balance"]),
    policy,
    lock,
    cooldown,
    pending,
    lastSoloStopMs: data["lastSoloStopMs"],
    soloStopAgainAtMs: again,
  };
}

/**
 * A wallet's own rules at the head: null for a wallet without (404, its
 * own key signs alone); "unknown" when the node can't read them or the
 * answer doesn't read.
 */
export async function readWalletRulesOf(
  wallet: string,
  signal?: AbortSignal
): Promise<WalletRulesRead | null | "unknown"> {
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/wallets/${wallet.toLowerCase()}`,
      { signal, query: { at: "head" }, nullOn404: true }
    );
    return data === null ? null : (walletRulesOf(data) ?? "unknown");
  } catch {
    return "unknown";
  }
}
