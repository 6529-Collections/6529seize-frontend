import type { Hex } from "viem";

import type { ChannelClaimBody, ChannelCloseCoopBody } from "./ops";
import { addressOfWord } from "./reads";

/**
 * The paid channels 6529 AI keeps on a person's computer, in
 * `chain/channels.json` in its data folder (6529 AI `crates/ai-api/src/
 * chain_channels.rs` at 5a0306b0), read into the claims and closes its
 * wallet can send from 6529.io:
 *
 * - `served`: channels that pay this computer's provider. An entry's
 *   `best` is the payer's highest voucher, which CHANNEL_CLAIM sends as it
 *   is, as the app's own `collect` does.
 * - `paying`: channels this computer's wallet opened. An entry's `close`
 *   is the newest close the provider's wallet signed, which the payer's
 *   wallet sends as CHANNEL_CLOSE_COOP with its own signature left empty,
 *   as the app's own `close` does.
 *
 * Amounts are decimal strings in base units, times are ms, IDs and
 * signatures 0x hex. An entry that doesn't read is skipped; the chain
 * checks every signature, and a screen reads the channel before any wallet
 * signs.
 */

interface ChannelsFileClaim {
  readonly channelId: Hex;
  /** The provider's wallet, which sends the claim. */
  readonly provider: Hex;
  readonly payer: Hex;
  readonly body: ChannelClaimBody;
}

interface ChannelsFileClose {
  readonly channelId: Hex;
  /** The payer's wallet, which sends the close. */
  readonly payer: Hex;
  readonly provider: Hex;
  readonly body: ChannelCloseCoopBody;
}

interface ChannelsFile {
  readonly claims: readonly ChannelsFileClaim[];
  readonly closes: readonly ChannelsFileClose[];
  /** Entries with a voucher or a close that didn't read. */
  readonly unreadable: number;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const word = (value: unknown): Hex | null =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value)
    ? (value.toLowerCase() as Hex)
    : null;

/** A signature: 64 bytes (Ed25519) or 65 (secp256k1). */
const signature = (value: unknown): Hex | null =>
  typeof value === "string" &&
  /^0x(?:[0-9a-fA-F]{128}|[0-9a-fA-F]{130})$/.test(value)
    ? (value.toLowerCase() as Hex)
    : null;

/**
 * A close's provider signature: 65 bytes only, since the chain refuses a
 * close whose signature has any other length.
 */
const closeSignature = (value: unknown): Hex | null =>
  typeof value === "string" && /^0x[0-9a-fA-F]{130}$/.test(value)
    ? (value.toLowerCase() as Hex)
    : null;

/** A wallet as the file writes it: an address, or its 32-byte word. */
function wallet(value: unknown): Hex | null {
  if (typeof value !== "string") {
    return null;
  }
  if (/^0x[0-9a-fA-F]{40}$/.test(value)) {
    return value.toLowerCase() as Hex;
  }
  return word(value) === null ? null : addressOfWord(value);
}

/** A whole number below 2^bits, from a decimal string or a JSON number. */
function whole(value: unknown, bits: number): bigint | null {
  const text =
    typeof value === "number" && Number.isSafeInteger(value)
      ? String(value)
      : value;
  if (typeof text !== "string" || !/^\d{1,39}$/.test(text)) {
    return null;
  }
  const n = BigInt(text);
  return n < 1n << BigInt(bits) ? n : null;
}

function claimOf(entry: unknown): ChannelsFileClaim | null {
  if (!isRecord(entry) || !isRecord(entry["best"])) {
    return null;
  }
  const best = entry["best"];
  const channelId = word(entry["channelId"]);
  const provider = wallet(entry["provider"]);
  const payer = wallet(entry["payer"]);
  const cumulative = whole(best["cumulative"], 128);
  const increase = whole(best["increase"], 128);
  const seq = whole(best["seq"], 64);
  const lastReceipt = word(best["lastReceipt"]);
  const issuedAt = whole(best["issuedAt"], 64);
  const sig = signature(best["sig"]);
  if (
    channelId === null ||
    provider === null ||
    payer === null ||
    cumulative === null ||
    increase === null ||
    seq === null ||
    lastReceipt === null ||
    issuedAt === null ||
    sig === null
  ) {
    return null;
  }
  return {
    channelId,
    provider,
    payer,
    body: {
      channelId,
      cumulative,
      increase,
      seq,
      lastReceipt,
      issuedAt,
      signature: sig,
    },
  };
}

function closeOf(entry: unknown): ChannelsFileClose | null {
  if (!isRecord(entry) || !isRecord(entry["close"])) {
    return null;
  }
  const close = entry["close"];
  const channelId = word(entry["channelId"]);
  const payer = wallet(entry["payer"]);
  const provider = wallet(entry["provider"]);
  const finalPaid = whole(close["finalPaid"], 128);
  const validUntil = whole(close["validUntil"], 64);
  const sig = closeSignature(close["sig"]);
  if (
    channelId === null ||
    payer === null ||
    provider === null ||
    finalPaid === null ||
    validUntil === null ||
    sig === null
  ) {
    return null;
  }
  return {
    channelId,
    payer,
    provider,
    body: {
      channelId,
      finalPaid,
      payerSig: "0x",
      providerSig: sig,
      validUntil,
    },
  };
}

const ENDED_PAYING = new Set(["closed", "failed"]);

/** A voucher or close the file doesn't hold: serde writes none as null. */
const absent = (value: unknown): boolean =>
  value === null || value === undefined;

/**
 * The claims of the served channels not ended that hold a voucher, and how
 * many of those vouchers didn't read.
 */
function servedClaims(served: readonly unknown[]): {
  readonly claims: ChannelsFileClaim[];
  readonly unreadable: number;
} {
  let unreadable = 0;
  const claims: ChannelsFileClaim[] = [];
  for (const entry of served) {
    if (!isRecord(entry) || entry["ended"] === true || absent(entry["best"])) {
      continue;
    }
    const claim = claimOf(entry);
    if (claim === null) {
      unreadable += 1;
    } else {
      claims.push(claim);
    }
  }
  return { claims, unreadable };
}

/**
 * The closes of the paying channels not closed or failed that hold one,
 * and how many of those didn't read.
 */
function payingCloses(paying: readonly unknown[]): {
  readonly closes: ChannelsFileClose[];
  readonly unreadable: number;
} {
  let unreadable = 0;
  const closes: ChannelsFileClose[] = [];
  for (const entry of paying) {
    if (!isRecord(entry) || absent(entry["close"])) {
      continue;
    }
    // The app writes the state as a string: any other value doesn't read,
    // and is never turned into one.
    const state = entry["state"];
    if (typeof state !== "string") {
      unreadable += 1;
      continue;
    }
    if (ENDED_PAYING.has(state)) {
      continue;
    }
    const close = closeOf(entry);
    if (close === null) {
      unreadable += 1;
    } else {
      closes.push(close);
    }
  }
  return { closes, unreadable };
}

/**
 * The claims and closes in a `chain/channels.json` file's text: each
 * served channel not ended that holds a voucher, and each paying channel
 * not closed or failed that holds a close. Null for text that isn't the
 * file.
 */
export function readChannelsFile(text: string): ChannelsFile | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) {
    return null;
  }
  const served = parsed["served"] ?? [];
  const paying = parsed["paying"] ?? [];
  if (!Array.isArray(served) || !Array.isArray(paying)) {
    return null;
  }
  const fromServed = servedClaims(served);
  const fromPaying = payingCloses(paying);
  return {
    claims: fromServed.claims,
    closes: fromPaying.closes,
    unreadable: fromServed.unreadable + fromPaying.unreadable,
  };
}
