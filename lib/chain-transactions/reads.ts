import type { Hex } from "viem";

import {
  chainGateway,
  chainGatewayGet,
  type ChainIdentity,
} from "@/lib/chain-identity/gateway";
import { chainNetworkId } from "@/lib/chain-identity/network";
import { ChainOperationError } from "@/lib/chain-identity/operation";

import { opSchemasOf, type OpSchema } from "./opSchema";

/**
 * The chain reads the Transactions page uses, each checked into a plain
 * shape: the operations the chain runs, an address's held transfers, a
 * wallet's balance and rules, and the fee allowances that cover it. Every
 * figure comes from the read, never from a constant here.
 */

const HEAD = { at: "head" } as const;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const lower = (value: string): string => value.toLowerCase();
const digits = (value: unknown): value is string =>
  typeof value === "string" && /^\d+$/.test(value);
const isWord = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
const isAddress = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
const count = (value: unknown): number | null => {
  const n =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
};

/** What `GET /v1/ops` says the head's next slot runs. */
export interface OpsFacts {
  readonly ruleVersion: number;
  readonly currencyAsset: Hex;
  readonly maxValidityMs: number;
  /**
   * The operations it runs, by name; one the list gives no name is kept
   * by its code ("0x0b02"), so the page still shows a line for it.
   */
  readonly names: ReadonlySet<string>;
  /** Each operation's body fields, for its records (opSchema.ts). */
  readonly schemas: readonly OpSchema[];
}

/** An operation row's name, else its code as four hex digits; else null. */
function opName(row: unknown): string | null {
  if (!isRecord(row)) {
    return null;
  }
  if (typeof row["name"] === "string" && row["name"] !== "") {
    return row["name"];
  }
  const code = row["opType"];
  return typeof code === "number" &&
    Number.isInteger(code) &&
    code >= 0 &&
    code <= 0xffff
    ? `0x${code.toString(16).padStart(4, "0")}`
    : null;
}

export function opsFacts(data: unknown): OpsFacts | null {
  if (!isRecord(data) || !isWord(data["currencyAsset"])) {
    return null;
  }
  const ruleVersion = count(data["ruleVersion"]);
  const maxValidityMs = count(data["maxValidityMs"]);
  const rows = Array.isArray(data["ops"]) ? data["ops"] : [];
  const names = new Set(
    rows.flatMap((row) => {
      const name = opName(row);
      return name === null ? [] : [name];
    })
  );
  if (ruleVersion === null || maxValidityMs === null) {
    return null;
  }
  return {
    ruleVersion,
    currencyAsset: lower(data["currencyAsset"]) as Hex,
    maxValidityMs,
    names,
    schemas: opSchemasOf(rows),
  };
}

export async function readOps(signal?: AbortSignal): Promise<OpsFacts | null> {
  return opsFacts(await chainGatewayGet<unknown>("/v1/ops", { signal }));
}

/**
 * The network every draft here must be for, as the site's identity screens
 * take it (chainNetworkId): the build's NEXT_PUBLIC_CHAIN_NETWORK_ID when
 * it names one, and only without it the network the gateway's node reads.
 * Null when neither names one.
 */
export async function readNetwork(signal?: AbortSignal): Promise<Hex | null> {
  try {
    return await chainNetworkId(signal);
  } catch (error) {
    if (error instanceof ChainOperationError) {
      return null;
    }
    throw error;
  }
}

/** One held transfer, for its recipient or its sender. */
export interface HeldItem {
  readonly pendingId: Hex;
  /** The other side: who sent it, or who it waits for. */
  readonly other: string;
  readonly amount: bigint;
  readonly expiresAt: number;
  readonly sentAt: number | null;
  readonly txId: Hex | null;
}

/** `GET /v1/held/{a}`, checked. */
export interface HeldFacts {
  readonly address: Hex;
  readonly usedChain: boolean;
  readonly holdsNow: boolean;
  readonly waitingForYou: readonly HeldItem[];
  readonly yourWaitingSends: readonly HeldItem[];
  readonly counts: {
    readonly asSender: number;
    readonly asRecipient: number;
    readonly limit: number;
    readonly recipientLimit: number;
  };
  readonly complete: boolean;
  readonly minPending: bigint | null;
  readonly expiryMs: number | null;
  readonly claimMax: number;
}

function heldItem(
  value: unknown,
  side: "sender" | "recipient"
): HeldItem | null {
  if (!isRecord(value)) {
    return null;
  }
  const other = value[side];
  const otherOk = isAddress(other) || (side === "sender" && isWord(other));
  const expiresAt = count(value["expiresAt"]);
  if (
    !isWord(value["pendingId"]) ||
    !otherOk ||
    !digits(value["amount"]) ||
    expiresAt === null
  ) {
    return null;
  }
  return {
    pendingId: lower(value["pendingId"]) as Hex,
    other: lower(other),
    amount: BigInt(value["amount"]),
    expiresAt,
    sentAt: count(value["sentAt"]),
    txId: isWord(value["txId"]) ? (lower(value["txId"]) as Hex) : null,
  };
}

/** The most items one claim takes (P61 1.10), when the read doesn't say. */
const CLAIM_MAX = 16;

function heldFacts(data: unknown): HeldFacts | null {
  if (
    !isRecord(data) ||
    typeof data["usedChain"] !== "boolean" ||
    !isAddress(data["address"])
  ) {
    return null;
  }
  const waiting = Array.isArray(data["waitingForYou"])
    ? data["waitingForYou"].map((x) => heldItem(x, "sender"))
    : null;
  const sends = Array.isArray(data["yourWaitingSends"])
    ? data["yourWaitingSends"].map((x) => heldItem(x, "recipient"))
    : null;
  const c = isRecord(data["counts"]) ? data["counts"] : {};
  const asSender = count(c["asSender"]);
  const asRecipient = count(c["asRecipient"]);
  const limit = count(c["limit"]);
  const recipientLimit = count(c["recipientLimit"]) ?? limit;
  if (
    waiting === null ||
    sends === null ||
    waiting.includes(null) ||
    sends.includes(null) ||
    asSender === null ||
    asRecipient === null ||
    limit === null ||
    recipientLimit === null
  ) {
    return null;
  }
  const claimMax = count(data["claimMaxItems"]);
  return {
    address: lower(data["address"]) as Hex,
    usedChain: data["usedChain"],
    holdsNow: data["holdsNow"] === true,
    waitingForYou: waiting as HeldItem[],
    yourWaitingSends: sends as HeldItem[],
    counts: { asSender, asRecipient, limit, recipientLimit },
    complete: data["complete"] !== false,
    minPending: digits(data["minPendingAmount"])
      ? BigInt(data["minPendingAmount"])
      : null,
    expiryMs: count(data["pendingExpiryMs"]),
    claimMax: Math.min(claimMax ?? CLAIM_MAX, CLAIM_MAX),
  };
}

/** The held read; null when the gateway doesn't serve it (404). */
export async function readHeld(
  address: string,
  signal?: AbortSignal
): Promise<HeldFacts | "unknown" | null> {
  const data = await chainGatewayGet<unknown>(`/v1/held/${lower(address)}`, {
    signal,
    query: HEAD,
    nullOn404: true,
  });
  if (data === null) {
    return null;
  }
  return heldFacts(data) ?? "unknown";
}

/** A wallet's own rules on the chain (GET /v1/wallets/{w}), as Send reads them. */
export interface WalletRulesFacts {
  /** A lock in force: the wallet's everyday signer can't pay alone. */
  readonly locked: boolean;
  /**
   * The wallet's own key alone meets its MONEY rule: it pays any amount,
   * locked or not, with no daily limit.
   */
  readonly moneyAlone: boolean;
  /**
   * The wallet's own key alone meets its EVERYDAY rule: while not locked,
   * it pays up to what is left of the daily limit.
   */
  readonly everydayAlone: boolean;
  /** What is left of the daily limit now; null when the read didn't say. */
  readonly dailyLeft: bigint | null;
  /** A change of its rules or a recovery is waiting. */
  readonly waiting: boolean;
  /** Its members' addresses, the keys that sign for it. */
  readonly members: readonly string[];
}

/** The rule classes a transfer reads (chain-tx shared.rs class). */
const MONEY = 1;
const EVERYDAY = 4;
/** A rule's member node (chain-tx shared.rs node::MEMBER). */
const NODE_MEMBER = 1;

/**
 * Whether a class's rule is met by the wallet alone: its run is one member
 * node, the wallet's own (member `own`). No rule, or any other run, is
 * read as needing another signer, so the page never offers a transfer the
 * chain would refuse (wallet_rules.rs meets_minimal is false for a class
 * with no rule).
 */
function aloneMeets(
  nodes: readonly unknown[],
  ruleClass: number,
  own: number
): boolean {
  const run = nodes.filter((n) => isRecord(n) && n["class"] === ruleClass);
  const only = run[0];
  if (run.length !== 1 || !isRecord(only) || own < 0) {
    return false;
  }
  const arg = only["arg"];
  return (
    only["op"] === NODE_MEMBER &&
    typeof arg === "string" &&
    Number.parseInt(arg.slice(2, 4) || "ff", 16) === own
  );
}

function walletRulesFacts(
  data: unknown,
  wallet: string
): WalletRulesFacts | null {
  if (!isRecord(data) || !isRecord(data["policy"])) {
    return null;
  }
  const policy = data["policy"];
  const members = Array.isArray(policy["members"]) ? policy["members"] : [];
  const nodes = Array.isArray(policy["nodes"]) ? policy["nodes"] : [];
  const own = members.findIndex(
    (m) =>
      isRecord(m) &&
      typeof m["address"] === "string" &&
      lower(m["address"]) === lower(wallet)
  );
  const lock = isRecord(data["lock"]) ? data["lock"] : null;
  const everyday = isRecord(data["everyday"]) ? data["everyday"] : null;
  const left =
    everyday && digits(everyday["left"]) ? BigInt(everyday["left"]) : null;
  return {
    locked: lock !== null && lock["live"] !== false,
    moneyAlone: aloneMeets(nodes, MONEY, own),
    everydayAlone: aloneMeets(nodes, EVERYDAY, own),
    dailyLeft: left,
    waiting: data["pending"] !== null && data["pending"] !== undefined,
    members: members.flatMap((m) =>
      isRecord(m) && isAddress(m["address"]) ? [lower(m["address"])] : []
    ),
  };
}

/**
 * A wallet's rules; null for a wallet without (404); "unknown" when the
 * node can't read them.
 */
export async function readWalletRules(
  wallet: string,
  signal?: AbortSignal
): Promise<WalletRulesFacts | "unknown" | null> {
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/wallets/${lower(wallet)}`,
      {
        signal,
        query: HEAD,
        nullOn404: true,
      }
    );
    if (data === null) {
      return null;
    }
    return walletRulesFacts(data, wallet) ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** A fee allowance that covers a wallet (GET /v1/sponsors/for/{a}). */
export interface Cover {
  readonly allowanceId: Hex;
  readonly sponsor: Hex;
  readonly covers: readonly string[];
  readonly address: boolean;
  readonly left: bigint;
  readonly expiresAt: number;
  readonly paysFailures: boolean;
}

/** The larger allowance first. */
function byLeft(a: bigint, b: bigint): number {
  if (a === b) {
    return 0;
  }
  return b > a ? 1 : -1;
}

const slotOk = (value: unknown): boolean =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

function coversOf(data: unknown): readonly Cover[] | null {
  if (!isRecord(data) || !Array.isArray(data["allowances"])) {
    return null;
  }
  return data["allowances"].flatMap((a): Cover[] => {
    if (
      !isRecord(a) ||
      !isWord(a["allowanceId"]) ||
      !isAddress(a["sponsor"]) ||
      !Array.isArray(a["covers"]) ||
      !digits(a["left"]) ||
      count(a["expiresAt"]) === null
    ) {
      return [];
    }
    return [
      {
        allowanceId: lower(a["allowanceId"]) as Hex,
        sponsor: lower(a["sponsor"]) as Hex,
        covers: a["covers"].map((c) => lower(String(c))),
        address: slotOk(a["addressSlot"]),
        left: BigInt(a["left"]),
        expiresAt: count(a["expiresAt"]) ?? 0,
        paysFailures: (Number(a["flags"]) & 1) !== 0,
      },
    ];
  });
}

export async function readCovers(
  wallet: string,
  signal?: AbortSignal
): Promise<readonly Cover[] | null> {
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/sponsors/for/${lower(wallet)}`,
      {
        signal,
        query: HEAD,
        nullOn404: true,
      }
    );
    return data === null ? [] : coversOf(data);
  } catch {
    return null;
  }
}

/**
 * The allowance that pays operation `code` ("0x0901") signed by a wallet
 * for itself at `now`: one that covers the code, is live, has something
 * left, pays through the address slot (principal zero), and wasn't set
 * aside. The most left first.
 */
export function pickCover(
  covers: readonly Cover[] | null,
  code: string,
  now: number,
  setAside: ReadonlySet<string> = new Set()
): Cover | null {
  if (covers === null) {
    return null;
  }
  const usable = covers.filter(
    (c) =>
      c.covers.includes(lower(code)) &&
      c.expiresAt > now &&
      c.left > 0n &&
      c.address &&
      !setAside.has(c.allowanceId)
  );
  usable.sort((a, b) => byLeft(a.left, b.left));
  return usable[0] ?? null;
}

/** An identity by handle; null for none; "unknown" when the node didn't say. */
export async function readIdentityByHandle(
  handle: string,
  signal?: AbortSignal
): Promise<ChainIdentity | "unknown" | null> {
  try {
    const identity = await chainGateway.getIdentityByHandle(handle, signal);
    if (identity === null) return null;
    return identity.handle?.toLowerCase() === handle ? identity : "unknown";
  } catch {
    return "unknown";
  }
}

/** What a 64-digit account is, from its identity read. */
export async function readAccountKind(
  account: string,
  signal?: AbortSignal
): Promise<"identity" | "shared" | null> {
  try {
    const identity = await chainGateway.getIdentity(
      lower(account) as Hex,
      signal
    );
    if (identity === null) {
      return null;
    }
    return identity.kind === "shared" ? "shared" : "identity";
  } catch {
    return null;
  }
}
