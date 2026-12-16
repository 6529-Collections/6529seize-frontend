/**
 * The chain state keys the identity page reads for validators, under the
 * registration tree. A key is its 2-byte family, big-endian, then its key
 * fields. A wallet's account is its address word: 12 zero bytes, then the
 * 20-byte address (the node keys `ValidatorAuth` by it).
 */

/** `ValidatorAuth[account]`: the account's applied authorization. */
const FAMILY_VALIDATOR_AUTH = "0c12";
/** `KeyAuth[keyId]`: one validator key's share, status and day. */
const FAMILY_KEY_AUTH = "0c13";
/** `KeyAuthAt[(account, i)]`: the account's keys, by index. */
const FAMILY_KEY_AUTH_AT = "0c14";

const ADDRESS = /^0x[0-9a-f]{40}$/;
const WORD = /^0x[0-9a-f]{64}$/;
const PUBKEY = /^0x[0-9a-f]{96}$/;

/** A wallet's account on the 6529 chain, as 64 hex digits without `0x`. */
export function walletAccount(wallet: string): string {
  const address = wallet.toLowerCase();
  if (!ADDRESS.test(address)) {
    throw new RangeError("expected a 20-byte address");
  }
  return `${"0".repeat(24)}${address.slice(2)}`;
}

export const validatorAuthKey = (wallet: string): `0x${string}` =>
  `0x${FAMILY_VALIDATOR_AUTH}${walletAccount(wallet)}`;

export function keyAuthAtKey(wallet: string, index: number): `0x${string}` {
  if (!Number.isInteger(index) || index < 0 || index > 255) {
    throw new RangeError("expected a key index from 0 to 255");
  }
  return `0x${FAMILY_KEY_AUTH_AT}${walletAccount(wallet)}${index
    .toString(16)
    .padStart(2, "0")}`;
}

export function keyAuthKey(keyId: string): `0x${string}` {
  const id = keyId.toLowerCase();
  if (!WORD.test(id)) {
    throw new RangeError("expected a 32-byte key id");
  }
  return `0x${FAMILY_KEY_AUTH}${id.slice(2)}`;
}

/**
 * A validator's short code: the last 4 bytes of its 48-byte public key as 8
 * lowercase hex digits, the form the validator app, its CLI and its logs
 * show. Null for anything that isn't a 48-byte key.
 */
export function validatorCode(pubkey: unknown): string | null {
  if (typeof pubkey !== "string") {
    return null;
  }
  const key = pubkey.toLowerCase();
  return PUBKEY.test(key) ? key.slice(-8) : null;
}
