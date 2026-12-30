import type { Hex } from "viem";

import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";

import { channelStateKey } from "./ops";

/**
 * The chain reads 6529 AI's screens check a change against before any
 * wallet signs it, each at the head and checked into a plain shape: a
 * wallet's provider record, a serving key's owner, a model entry, a paid
 * channel and the paid channels' rules. Each answers null for one the
 * chain holds none of, and
 * "unknown" when the read failed or gave something these checks can't read,
 * so a screen never takes a failed read for "none".
 */

const HEAD = { at: "head" } as const;

export type Read<T> = T | null | "unknown";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const lower = (value: string): string => value.toLowerCase();
const isAddress = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
const isWord = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
const isHex = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length % 2 === 0 &&
  /^0x[0-9a-fA-F]*$/.test(value);

/** A whole number from a JSON number or a decimal string; null for any other. */
function whole(value: unknown): bigint | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;
  }
  return typeof value === "string" && /^\d{1,39}$/.test(value)
    ? BigInt(value)
    : null;
}

/** A whole number a JS number holds exactly (counts, times in ms). */
function small(value: unknown): number | null {
  const n = whole(value);
  return n !== null && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : null;
}

/** The address in an address word: twelve zero bytes, then it. */
export function addressOfWord(word: string): Hex | null {
  const w = lower(word);
  return /^0x0{24}[0-9a-f]{40}$/.test(w) ? `0x${w.slice(26)}` : null;
}

/** An address as the chain's 32-byte word for it. */
export const wordOfAddress = (wallet: string): Hex =>
  `0x${"00".repeat(12)}${lower(wallet).slice(2)}` as Hex;

/**
 * A read at the head, checked by `parse`. A 404 is the chain saying "none",
 * so it is null; a failed read, or one `parse` can't read, is "unknown".
 */
async function readOr<T>(
  path: string,
  parse: (data: unknown) => T | null,
  signal?: AbortSignal
): Promise<Read<T>> {
  try {
    const data = await chainGatewayGet<unknown>(path, {
      signal,
      query: HEAD,
      nullOn404: true,
    });
    if (data === null) {
      return null;
    }
    return parse(data) ?? "unknown";
  } catch {
    return "unknown";
  }
}

// --------------------------------------------------------------- providers

/** One serving key under its index: when it starts and when it stopped (0: never). */
export interface ServingKeyFacts {
  readonly index: number;
  readonly publicKey: Hex;
  readonly activeFrom: number;
  readonly retiredAt: number;
}

/** A wallet's provider record (GET /v1/providers/{wallet}). */
export interface ProviderFacts {
  readonly wallet: Hex;
  /** The record's version, which PROVIDER_UPDATE's expectedVersion names. */
  readonly version: number;
  readonly status: "active" | "paused";
  readonly offers: number;
  readonly classes: number;
  readonly docCid: Hex;
  readonly docHash: Hex;
  readonly contact: readonly Hex[];
  /** The last key list's version; the next SERVING_GRANT's is one more. */
  readonly grantVersion: bigint;
  readonly nextKeyIndex: number;
  readonly registeredAt: number;
  /** The keys its last key list names, ascending index. */
  readonly keys: readonly ServingKeyFacts[];
  /** The newest keys it no longer names, highest index first. */
  readonly retired: readonly ServingKeyFacts[];
}

function servingKey(value: unknown): ServingKeyFacts | null {
  if (!isRecord(value) || !isWord(value["publicKey"])) {
    return null;
  }
  const index = small(value["index"]);
  const activeFrom = small(value["activeFrom"]);
  const retiredAt = small(value["retiredAt"] ?? 0);
  if (index === null || activeFrom === null || retiredAt === null) {
    return null;
  }
  return {
    index,
    publicKey: lower(value["publicKey"]) as Hex,
    activeFrom,
    retiredAt,
  };
}

function keysOf(value: unknown): ServingKeyFacts[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const keys = value.map(servingKey);
  return keys.includes(null) ? null : (keys as ServingKeyFacts[]);
}

function providerFacts(data: unknown): ProviderFacts | null {
  if (
    !isRecord(data) ||
    !isAddress(data["provider"]) ||
    !isHex(data["docCid"]) ||
    !isWord(data["docHash"]) ||
    !Array.isArray(data["contact"]) ||
    !data["contact"].every(isHex)
  ) {
    return null;
  }
  const status = data["status"];
  const version = small(data["version"]);
  const offers = small(data["offers"]);
  const classes = small(data["classes"]);
  const grantVersion = whole(data["grantVersion"]);
  const nextKeyIndex = small(data["nextKeyIndex"]);
  const registeredAt = small(data["registeredAt"]);
  const keys = keysOf(data["keys"]);
  const retired = keysOf(data["retired"] ?? []);
  if (
    (status !== "active" && status !== "paused") ||
    version === null ||
    offers === null ||
    classes === null ||
    grantVersion === null ||
    nextKeyIndex === null ||
    registeredAt === null ||
    keys === null ||
    retired === null
  ) {
    return null;
  }
  return {
    wallet: lower(data["provider"]) as Hex,
    version,
    status,
    offers,
    classes,
    docCid: lower(data["docCid"]) as Hex,
    docHash: lower(data["docHash"]) as Hex,
    contact: data["contact"].map((c) => lower(c) as Hex),
    grantVersion,
    nextKeyIndex,
    registeredAt,
    keys,
    retired,
  };
}

/**
 * A wallet's provider record; null for a wallet that isn't a provider,
 * and for text that isn't an address, which is never read.
 */
export const readProvider = (
  wallet: string,
  signal?: AbortSignal
): Promise<Read<ProviderFacts>> =>
  isAddress(wallet)
    ? readOr(`/v1/providers/${lower(wallet)}`, providerFacts, signal)
    : Promise.resolve(null);

/** Which provider a serving key serves (GET /v1/providers/keys/{key}). */
export interface KeyOwnerFacts {
  readonly publicKey: Hex;
  readonly provider: Hex;
  readonly keyIndex: number;
  /** Whether the provider's last key list still names it. */
  readonly listed: boolean;
}

function keyOwnerFacts(data: unknown): KeyOwnerFacts | null {
  if (
    !isRecord(data) ||
    !isWord(data["publicKey"]) ||
    !isAddress(data["provider"]) ||
    typeof data["listed"] !== "boolean"
  ) {
    return null;
  }
  const keyIndex = small(data["keyIndex"]);
  return keyIndex === null
    ? null
    : {
        publicKey: lower(data["publicKey"]) as Hex,
        provider: lower(data["provider"]) as Hex,
        keyIndex,
        listed: data["listed"],
      };
}

/**
 * A serving key's owner; null for a key no provider ever listed, and for
 * text that isn't a 32-byte key, which is never read.
 */
export const readKeyOwner = (
  publicKey: string,
  signal?: AbortSignal
): Promise<Read<KeyOwnerFacts>> =>
  isWord(publicKey)
    ? readOr(`/v1/providers/keys/${lower(publicKey)}`, keyOwnerFacts, signal)
    : Promise.resolve(null);

// ------------------------------------------------------------------ models

/** A model list entry (GET /v1/models/{modelId}). */
export interface ModelFacts {
  readonly modelId: Hex;
  /** Its MODEL number, kept when it is listed again. */
  readonly number: number;
  readonly status: "listed" | "withdrawn";
  /** The wallet that listed it last, the only one that can withdraw it. */
  readonly registrant: Hex;
  readonly kind: number;
  readonly license: string | null;
  readonly totalBytes: bigint;
  readonly baseModelId: Hex;
  readonly registeredAt: number;
  readonly withdrawnAt: number;
}

function modelFacts(data: unknown): ModelFacts | null {
  if (
    !isRecord(data) ||
    !isWord(data["modelId"]) ||
    !isAddress(data["registrant"]) ||
    !isWord(data["baseModelId"])
  ) {
    return null;
  }
  const status = data["status"];
  const number = small(data["number"]);
  const kind = small(data["kind"]);
  const totalBytes = whole(data["totalBytes"]);
  const registeredAt = small(data["registeredAt"]);
  const withdrawnAt = small(data["withdrawnAt"] ?? 0);
  const license = data["license"];
  if (
    (status !== "listed" && status !== "withdrawn") ||
    number === null ||
    kind === null ||
    totalBytes === null ||
    registeredAt === null ||
    withdrawnAt === null ||
    (license !== null && license !== undefined && typeof license !== "string")
  ) {
    return null;
  }
  return {
    modelId: lower(data["modelId"]) as Hex,
    number,
    status,
    registrant: lower(data["registrant"]) as Hex,
    kind,
    license: typeof license === "string" ? license : null,
    totalBytes,
    baseModelId: lower(data["baseModelId"]) as Hex,
    registeredAt,
    withdrawnAt,
  };
}

/**
 * A model entry; null for an ID no entry has, and for text that isn't a
 * 32-byte ID, which is never read.
 */
export const readModel = (
  modelId: string,
  signal?: AbortSignal
): Promise<Read<ModelFacts>> =>
  isWord(modelId)
    ? readOr(`/v1/models/${lower(modelId)}`, modelFacts, signal)
    : Promise.resolve(null);

// ---------------------------------------------------------------- channels

/** A paid channel's record (family 0x1204), by its state key. */
export interface ChannelFacts {
  readonly channelId: Hex;
  /** The buyer's wallet and the provider's. */
  readonly payer: Hex;
  readonly provider: Hex;
  readonly deposited: bigint;
  /** What the provider has claimed so far. */
  readonly paid: bigint;
  readonly keyType: number;
  readonly key: Hex;
  readonly openedAt: number;
  readonly expiresAt: number;
  /** When what is left goes back to the buyer; no claim or close after it. */
  readonly settleAt: number;
}

function channelFacts(channelId: string, data: unknown): ChannelFacts | null {
  const fields = isRecord(data) ? data["valueFields"] : null;
  if (
    !isRecord(fields) ||
    !isWord(fields["payer"]) ||
    !isWord(fields["provider"]) ||
    !isWord(fields["key"])
  ) {
    return null;
  }
  const payer = addressOfWord(fields["payer"]);
  const provider = addressOfWord(fields["provider"]);
  const deposited = whole(fields["deposited"]);
  const paid = whole(fields["paid"]);
  const keyType = small(fields["keyType"]);
  const openedAt = small(fields["openedAt"]);
  const expiresAt = small(fields["expiresAt"]);
  const settleAt = small(fields["settleAt"]);
  if (
    payer === null ||
    provider === null ||
    deposited === null ||
    paid === null ||
    keyType === null ||
    openedAt === null ||
    expiresAt === null ||
    settleAt === null
  ) {
    return null;
  }
  return {
    channelId: lower(channelId) as Hex,
    payer,
    provider,
    deposited,
    paid,
    keyType,
    key: lower(fields["key"]) as Hex,
    openedAt,
    expiresAt,
    settleAt,
  };
}

/** A channel; null for one there is none of (never opened, or ended). */
export async function readChannel(
  channelId: string,
  signal?: AbortSignal
): Promise<Read<ChannelFacts>> {
  if (!isWord(channelId)) {
    return null;
  }
  try {
    const record: unknown = await chainGateway.getState(
      channelStateKey(channelId as Hex),
      signal
    );
    if (isRecord(record) && record["value"] === null) {
      return null;
    }
    return channelFacts(channelId, record) ?? "unknown";
  } catch {
    return "unknown";
  }
}

// ------------------------------------------------------------ channel rules

/**
 * The paid channels' rules a CHANNEL_OPEN sent now meets (GET
 * /v1/channel-rules): the least and the most a channel locks, in base
 * units; the shortest and the longest time from the opening block's time
 * to the end date; and the grace after the end date in which claims and
 * closes still count. Read at the head, because the finalized block lags
 * a change of rule version.
 */
export interface ChannelRules {
  readonly minDeposit: bigint;
  readonly maxDeposit: bigint;
  readonly minLifetimeMs: number;
  readonly maxLifetimeMs: number;
  readonly graceMs: number;
}

function channelRules(data: unknown): ChannelRules | null {
  if (!isRecord(data)) {
    return null;
  }
  const deposit = (value: unknown) =>
    typeof value === "string" ? whole(value) : null;
  const minDeposit = deposit(data["minDeposit"]);
  const maxDeposit = deposit(data["maxDeposit"]);
  const minLifetimeMs = small(data["minLifetimeMs"]);
  const maxLifetimeMs = small(data["maxLifetimeMs"]);
  const graceMs = small(data["graceMs"]);
  if (
    minDeposit === null ||
    maxDeposit === null ||
    minLifetimeMs === null ||
    maxLifetimeMs === null ||
    graceMs === null ||
    minDeposit > maxDeposit ||
    minLifetimeMs > maxLifetimeMs
  ) {
    return null;
  }
  return { minDeposit, maxDeposit, minLifetimeMs, maxLifetimeMs, graceMs };
}

/**
 * The channel rules at the head. None before rule version 15, and none
 * from a node that doesn't serve the read yet (a 404): a screen then
 * checks against the rules channels opened with (guards.ts
 * `channelLimitsOf`).
 */
export const readChannelRules = (
  signal?: AbortSignal
): Promise<Read<ChannelRules>> =>
  readOr("/v1/channel-rules", channelRules, signal);
