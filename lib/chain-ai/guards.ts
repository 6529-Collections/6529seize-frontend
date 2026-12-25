import type { Hex } from "viem";

import { DRAFT_VALID_MS } from "@/lib/chain-identity/delegationTerm";
import { CLOCK_ROOM_MS } from "@/lib/chain-transactions/checkedDraft";

import type {
  ChannelClaimBody,
  ChannelCloseCoopBody,
  ChannelOpenBody,
  ModelRegisterBody,
  ModelWithdrawBody,
  ProviderUpdateBody,
  ServingGrantOwnBody,
} from "./ops";
import {
  wordOfAddress,
  type ChannelFacts,
  type ChannelRules,
  type KeyOwnerFacts,
  type ModelFacts,
  type ProviderFacts,
  type Read,
} from "./reads";

/**
 * The refusals of 6529 AI's operations a page can see in the chain's
 * state before any wallet signs: each handler's checks (chain-exec
 * `handlers/ai.rs`, `ai_models.rs`, `ai_channels.rs`), in the handler's
 * order, against the reads in `reads.ts`. Each names the chain's result
 * (chain-tx `codes.rs`), so the screen and the transaction's record say
 * the same thing, and the body field it is about.
 *
 * A read that failed ("unknown") refuses nothing here: the chain's own
 * check still runs, and the screen says it couldn't read. Signature checks
 * are the chain's alone.
 */
interface AiRefusal {
  /** The chain's name for the result, as its records key the words. */
  readonly name: string;
  /** The body field it is about; null for the change as a whole. */
  readonly field: string | null;
}

const refuse = (name: string, field: string | null = null): AiRefusal => ({
  name,
  field,
});

const same = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase();

const known = <T>(read: Read<T>): T | null =>
  read === "unknown" ? null : read;

const ZERO_WORD = /^0x0{64}$/i;

/** How far ahead a key list's posting time can be (SERVING_GRANT check 1): 7 days. */
export const MAX_GRANT_AHEAD_MS = 7 * 24 * 60 * 60 * 1000;
/** The most serving key indexes a provider ever uses (check 8). */
const MAX_KEY_INDEX = 65_535;
/** A provider's offers bit for answering AI requests, INFERENCE. */
const OFFERS_INFERENCE = 1;

// --------------------------------------------------------------- providers

/** PROVIDER_REGISTER, check 1: the wallet isn't a provider yet. */
export function providerRegisterRefusal(
  record: Read<ProviderFacts>
): AiRefusal | null {
  return known(record) === null ? null : refuse("ALREADY_EXISTS");
}

/**
 * PROVIDER_UPDATE, checks 1 to 4: the wallet is a provider, the body names
 * its record's version, a pause only while taking requests and a resume
 * only while paused, and something changes.
 */
export function providerUpdateRefusal(
  body: ProviderUpdateBody,
  record: Read<ProviderFacts>
): AiRefusal | null {
  if (record === "unknown") {
    return null;
  }
  if (record === null) {
    return refuse("NOT_FOUND");
  }
  if (body.expectedVersion !== record.version) {
    return refuse("STALE_VERSION", "expectedVersion");
  }
  if (
    (body.pause === 1 && record.status !== "active") ||
    (body.pause === 2 && record.status !== "paused")
  ) {
    return refuse("STATUS", "pause");
  }
  const unchanged =
    body.pause === 0 &&
    body.offers === record.offers &&
    body.classes === record.classes &&
    same(body.docCid, record.docCid) &&
    same(body.docHash, record.docHash) &&
    body.contact.length === record.contact.length &&
    body.contact.every((c, i) => same(c, record.contact[i] ?? ""));
  return unchanged ? refuse("NO_CHANGE") : null;
}

/**
 * The keys of a key list the provider doesn't list now: each needs its
 * proof, in the list's order, a retired key seated again among them.
 */
export function newKeysOf(
  keys: readonly Hex[],
  record: ProviderFacts
): readonly Hex[] {
  return keys.filter(
    (k) => !record.keys.some((listed) => same(listed.publicKey, k))
  );
}

/**
 * SERVING_GRANT's own form, checks 1 to 3 and 5, 6 and 8: a key list sent
 * by the provider's wallet. `owners` holds the key owner read of each key
 * the provider doesn't list now; `now` is the page's clock in ms.
 */
export function servingGrantRefusal(
  body: ServingGrantOwnBody,
  reads: {
    readonly record: Read<ProviderFacts>;
    readonly owners: ReadonlyMap<string, Read<KeyOwnerFacts>>;
    readonly now: number;
  }
): AiRefusal | null {
  const postBefore = Number(body.postBefore);
  if (postBefore <= reads.now) {
    return refuse("EXPIRED_AT_EXECUTION", "postBefore");
  }
  if (postBefore - reads.now > MAX_GRANT_AHEAD_MS) {
    return refuse("LIMIT", "postBefore");
  }
  const record = reads.record;
  if (record === "unknown") {
    return null;
  }
  if (record === null) {
    return refuse("NOT_FOUND", "account");
  }
  if (body.authVersion !== record.grantVersion + 1n) {
    return refuse("STALE_VERSION", "authVersion");
  }
  const fresh = newKeysOf(body.keys, record);
  for (const key of fresh) {
    const owner = known(reads.owners.get(key.toLowerCase()) ?? "unknown");
    if (owner !== null && !same(owner.provider, record.wallet)) {
      return refuse("SERVING_KEY", "keys");
    }
  }
  if (body.keyProofs.length !== fresh.length) {
    return refuse("SERVING_KEY", "keyProofs");
  }
  if (record.nextKeyIndex + fresh.length > MAX_KEY_INDEX) {
    return refuse("LIMIT", "keys");
  }
  return null;
}

// ------------------------------------------------------------------ models

/**
 * MODEL_REGISTER, checks 1 to 3. `entry` is the read of the listing's own
 * ID (ops.ts modelIdOf), `base` of its baseModelId when that isn't zero.
 */
export function modelRegisterRefusal(
  body: ModelRegisterBody,
  reads: { readonly entry: Read<ModelFacts>; readonly base: Read<ModelFacts> }
): AiRefusal | null {
  if (known(reads.entry)?.status === "listed") {
    return refuse("ALREADY_EXISTS");
  }
  if (ZERO_WORD.test(body.baseModelId) || reads.base === "unknown") {
    return null;
  }
  if (reads.base === null) {
    return refuse("NOT_FOUND", "baseModelId");
  }
  return reads.base.status === "listed"
    ? null
    : refuse("TARGET_INACTIVE", "baseModelId");
}

/**
 * MODEL_WITHDRAW, checks 1 to 3: the entry exists, the signing wallet
 * listed it last, and it is listed now.
 */
export function modelWithdrawRefusal(
  body: ModelWithdrawBody,
  reads: { readonly entry: Read<ModelFacts>; readonly signer: string }
): AiRefusal | null {
  const entry = reads.entry;
  if (entry === "unknown") {
    return null;
  }
  if (entry === null || !same(entry.modelId, body.modelId)) {
    return refuse("NOT_FOUND", "modelId");
  }
  if (!same(entry.registrant, reads.signer)) {
    return refuse("NOT_AUTHORIZED_FOR_OBJECT", "modelId");
  }
  return entry.status === "listed"
    ? null
    : refuse("TARGET_INACTIVE", "modelId");
}

// ---------------------------------------------------------------- channels

/**
 * The shortest and longest time from a channel's opening to its end date,
 * in ms: the chain's CH_MIN_LIFETIME and CH_MAX_LIFETIME parameters.
 */
interface ChannelLifetimes {
  readonly minMs: number;
  readonly maxMs: number;
}

/**
 * The values rule version 15 opened paid channels with, an hour and 90
 * days (chain-tx `rules.rs`), for a node that doesn't serve the channel
 * rules yet. A later rule version that changes them shows in the read.
 */
export const CHANNEL_LIFETIMES_AT_OPENING: ChannelLifetimes = {
  minMs: 3_600_000,
  maxMs: 90 * 24 * 3_600_000,
};

/**
 * What a CHANNEL_OPEN is checked against: the deposits and lifetimes the
 * chain gives (reads.ts `readChannelRules`). With none (a node that doesn't
 * serve them yet), the lifetimes channels opened with, and the deposits
 * stay the chain's to check. A failed read leaves both to the chain.
 */
interface ChannelLimits {
  readonly deposits: { readonly min: bigint; readonly max: bigint } | null;
  readonly lifetimes: ChannelLifetimes | null;
}

export function channelLimitsOf(rules: Read<ChannelRules>): ChannelLimits {
  if (rules === "unknown") {
    return { deposits: null, lifetimes: null };
  }
  if (rules === null) {
    return { deposits: null, lifetimes: CHANNEL_LIFETIMES_AT_OPENING };
  }
  return {
    deposits: { min: rules.minDeposit, max: rules.maxDeposit },
    lifetimes: { minMs: rules.minLifetimeMs, maxMs: rules.maxLifetimeMs },
  };
}

/**
 * The latest a CHANNEL_OPEN's block comes after the check: the end of its
 * draft's window. The lifetimes count from that block's time, so an end
 * date exactly the shortest lifetime from now is already too soon there.
 */
const OPENING_LATE_MS = DRAFT_VALID_MS;

/**
 * The most this computer's clock runs ahead of the chain's that the draft
 * check allows: the longest lifetime is kept that far inside.
 */
const CLOCK_AHEAD_MS = CLOCK_ROOM_MS;

/**
 * Step 6's deposits, then the handler's check 1, the end date within the
 * lifetimes, with room for the opening block to come later.
 */
function channelTermsRefusal(
  body: ChannelOpenBody,
  limits: ChannelLimits,
  now: number
): AiRefusal | null {
  const { deposits, lifetimes } = limits;
  if (
    deposits !== null &&
    (body.amount < deposits.min || body.amount > deposits.max)
  ) {
    return refuse("FIELD_BOUND", "amount");
  }
  const end = Number(body.expiresAt);
  return lifetimes !== null &&
    (end < now + lifetimes.minMs + OPENING_LATE_MS ||
      end > now + lifetimes.maxMs - CLOCK_AHEAD_MS)
    ? refuse("BAD_EXPIRY", "expiresAt")
    : null;
}

/**
 * CHANNEL_OPEN's refusals, in the chain's order. Step 6 comes first: the
 * provider isn't the signing wallet, and the amount is within the
 * deposits. Then the handler's check 1: the end date is within the
 * lifetimes (`channelLimitsOf` of the channel rules read). Then its
 * checks 2 to 7. The provider is listed and taking requests, offers AI
 * answers (bit 0 of its offers) and has serving keys. The payment key is
 * none of the provider's own, and the payer's $fake6529 covers the amount
 * once the fee limit is set aside.
 *
 * `signer` is the signing wallet; `keyOwner` the read of a keyType 2
 * key's owner; `balance` the signing wallet's $fake6529.
 */
export function channelOpenRefusal(
  body: ChannelOpenBody,
  reads: {
    readonly signer: string;
    readonly provider: Read<ProviderFacts>;
    readonly keyOwner: Read<KeyOwnerFacts>;
    readonly balance: Read<bigint>;
    readonly feeMost: bigint;
    readonly now: number;
    readonly rules: Read<ChannelRules>;
  }
): AiRefusal | null {
  if (same(body.provider, wordOfAddress(reads.signer))) {
    return refuse("FIELD_RULE", "provider");
  }
  const terms = channelTermsRefusal(
    body,
    channelLimitsOf(reads.rules),
    reads.now
  );
  if (terms !== null) {
    return terms;
  }
  const provider = reads.provider;
  if (provider === "unknown") {
    return null;
  }
  if (provider === null) {
    return refuse("NOT_FOUND", "provider");
  }
  if (provider.status !== "active") {
    return refuse("TARGET_INACTIVE", "provider");
  }
  if ((provider.offers & OFFERS_INFERENCE) === 0) {
    return refuse("OFFER_NOT_MADE", "provider");
  }
  if (provider.keys.length === 0) {
    return refuse("SERVING_KEY", "provider");
  }
  const owner = body.keyType === 2 ? known(reads.keyOwner) : null;
  if (
    (body.keyType === 1 && same(body.key, wordOfAddress(provider.wallet))) ||
    (owner !== null && same(owner.provider, provider.wallet))
  ) {
    return refuse("PAY_KEY_OF_PROVIDER", "key");
  }
  const balance = known(reads.balance);
  return balance !== null && balance - reads.feeMost < body.amount
    ? refuse("INSUFFICIENT_BALANCE", "amount")
    : null;
}

interface ChannelReads {
  readonly channel: Read<ChannelFacts>;
  readonly signer: string;
  readonly now: number;
}

/**
 * CHANNEL_CLAIM, checks 1 to 5 and 7: the channel exists, the signing
 * wallet is its provider, it hasn't reached its settle time, the voucher
 * isn't dated ahead, it asks no more than was deposited, and more than was
 * already paid. Check 6, the voucher's signature, is the chain's.
 */
export function channelClaimRefusal(
  body: ChannelClaimBody,
  reads: ChannelReads
): AiRefusal | null {
  const channel = reads.channel;
  if (channel === "unknown") {
    return null;
  }
  if (channel === null || !same(channel.channelId, body.channelId)) {
    return refuse("NOT_FOUND", "channelId");
  }
  if (!same(channel.provider, reads.signer)) {
    return refuse("NOT_AUTHORIZED_FOR_OBJECT", "channelId");
  }
  if (reads.now >= channel.settleAt) {
    return refuse("CHANNEL_STATE", "channelId");
  }
  if (Number(body.issuedAt) > reads.now) {
    return refuse("VOUCHER_EARLY", "issuedAt");
  }
  if (body.cumulative > channel.deposited) {
    return refuse("OVER_DEPOSIT", "cumulative");
  }
  return body.cumulative > channel.paid ? null : refuse("NO_CHANGE");
}

/**
 * CHANNEL_CLOSE_COOP, checks 1 to 5 and the empty-signature half of 6 and
 * 7: the channel exists, the signing wallet is one of its two sides, it
 * hasn't reached its settle time, the close is still valid, the total lies
 * from what was paid to what was deposited, and only the sending side's
 * own signature is left empty. Whether a signature verifies is the
 * chain's.
 */
export function channelCloseRefusal(
  body: ChannelCloseCoopBody,
  reads: ChannelReads
): AiRefusal | null {
  const channel = reads.channel;
  if (channel === "unknown") {
    return null;
  }
  if (channel === null || !same(channel.channelId, body.channelId)) {
    return refuse("NOT_FOUND", "channelId");
  }
  const byPayer = same(channel.payer, reads.signer);
  const byProvider = same(channel.provider, reads.signer);
  if (!byPayer && !byProvider) {
    return refuse("NOT_AUTHORIZED_FOR_OBJECT", "channelId");
  }
  if (reads.now >= channel.settleAt) {
    return refuse("CHANNEL_STATE", "channelId");
  }
  if (reads.now >= Number(body.validUntil)) {
    return refuse("EXPIRED_AT_EXECUTION", "validUntil");
  }
  if (body.finalPaid < channel.paid || body.finalPaid > channel.deposited) {
    return refuse("OVER_DEPOSIT", "finalPaid");
  }
  if (body.payerSig === "0x" && !byPayer) {
    return refuse("BAD_VOUCHER_SIG", "payerSig");
  }
  if (body.providerSig === "0x" && !byProvider) {
    return refuse("BAD_VOUCHER_SIG", "providerSig");
  }
  return null;
}
