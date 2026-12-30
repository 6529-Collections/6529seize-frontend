/**
 * The few 6529 Network value rules the browser wallet page checks, written
 * here rather than imported from `lib/chain/codec` so the page's checks do
 * not share (and split out) the chain codec that the profile pages load.
 * Tests compare each with the codec's own (`isHandle`, `isRepCategoryName`,
 * `isPhase1Cid`, `repCategoryId`, `publicKeyId`).
 */

import {
  concat,
  hexToBytes,
  keccak256,
  padHex,
  stringToBytes,
  type Hex,
} from "viem";

/** A handle: 3-15 of `a-z`, `0-9` and `_`. */
export const isNetworkHandle = (value: string): boolean =>
  /^[a-z0-9_]{3,15}$/.test(value);

export const isNetworkClaimName = (value: string, version: bigint): boolean =>
  isNetworkHandle(value) ||
  (version >= 21n && /^t-[a-z0-9_]{8,13}$/.test(value));

/**
 * A REP category name: 1-100 ASCII letters, digits, spaces and
 * `& ' . - _ , ! ? ( )`, starting with a letter or digit, with no trailing
 * space. Spaces may repeat.
 */
export const isNetworkCategoryName = (value: string): boolean =>
  value.length >= 1 &&
  value.length <= 100 &&
  /^[A-Za-z0-9][A-Za-z0-9 &'._,!?()-]*$/.test(value) &&
  !value.endsWith(" ");

/**
 * A binary CIDv1 with a one- or two-byte codec and a sha2-256 multihash. A
 * two-byte codec varint is minimal: its last byte is never zero, as the
 * chain's `ids::is_cid` and the website's codec (`isPhase1Cid`) require.
 */
export function isNetworkCid(value: Hex): boolean {
  const raw = hexToBytes(value);
  const n = raw.length;
  if ((n !== 36 && n !== 37) || raw[0] !== 0x01) return false;
  if (raw[n - 34] !== 0x12 || raw[n - 33] !== 0x20) return false;
  const first = raw[1] ?? 0;
  const last = raw[2] ?? 0;
  return n === 36
    ? (first & 0x80) === 0
    : (first & 0x80) !== 0 && (last & 0x80) === 0 && last !== 0;
}

/** `H(name, words)`: keccak256 of the name's keccak256 and 32-byte words. */
const taggedHash = (name: string, words: readonly Hex[]): Hex =>
  keccak256(concat([keccak256(stringToBytes(name)), ...words]));

/** A REP category's id, from its name in ASCII lower case. */
export const networkCategoryId = (name: string): Hex =>
  taggedHash("6529.RepCategory.v1", [
    keccak256(stringToBytes(name.toLowerCase())),
  ]);

/**
 * The nonce lanes a settle (SETTLEMENT_REQUEST) may sign on, indexed by
 * keccak256 of the decision id's 32 bytes mod 5. None is lane 0, which
 * carries money, or one of lanes 8 to 15, which from rule version 9 a wallet
 * with a policy keeps for its recoveries, stops and locks. Part of the
 * canonical table (`table.ts`), so the table hash covers it.
 */
export const NETWORK_SETTLE_LANES = [1, 4, 5, 6, 7] as const;

/**
 * The nonce lane a settle of `decisionId` signs on:
 * `NETWORK_SETTLE_LANES[keccak256(decisionId's 32 bytes) mod 5]`, the hash
 * read as a big-endian unsigned integer. `decisionId` is 32 bytes of hex
 * (upper or lower case: the lane depends only on the 32 bytes).
 */
export function networkSettleLane(decisionId: Hex): number {
  const index = Number(
    BigInt(keccak256(hexToBytes(decisionId))) %
      BigInt(NETWORK_SETTLE_LANES.length)
  );
  // The remainder is always an index of the set; the fallback only gives
  // the type checker a number for an index it can't prove is in range.
  return NETWORK_SETTLE_LANES[index] ?? NETWORK_SETTLE_LANES[0];
}

/** A key's id: `H("6529.KeyId.v1", uint8 keyType, keccak256(publicKey))`. */
export const networkKeyId = (keyType: number, publicKey: Hex): Hex =>
  taggedHash("6529.KeyId.v1", [
    padHex(`0x${keyType.toString(16).padStart(2, "0")}`, { size: 32 }),
    keccak256(publicKey),
  ]);
