import { keccak256, stringToBytes, type Hex } from "viem";
import { isChainId, LegacyObjectKind, legacyObjectId } from "./ids";

/**
 * 6529.io's group ids to the 6529 Network's, computed here, never taken
 * from a server. A group imported at the switch-on keeps its 6529.io id,
 * whose `-<short id>` tail is the import's UUID in flickrBase58 (22
 * characters, `short-uuid`); its chain id is `DerivedId(uuid || 16 zero
 * bytes, 0, GROUP)`, as for every imported object (`ids.ts`). An id with
 * no such tail was imported under the first 16 bytes of keccak256 of the
 * id. A group made on the chain is listed on 6529.io under its chain id.
 * The same rule as the backend's mirror (`legacyUuidOfGroupId`).
 */

const FLICKR58 = "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const SHORT_ID_LENGTH = 22;
const UUID_BITS = 128n;

const dashed = (hex32: string): string =>
  `${hex32.slice(0, 8)}-${hex32.slice(8, 12)}-${hex32.slice(12, 16)}-${hex32.slice(16, 20)}-${hex32.slice(20)}`;

/** The import UUID a 6529.io group id carries (or its keccak fallback). */
export function importUuidOfGroupId(groupId: string): string {
  const tail = groupId.split("-").pop() ?? "";
  let value = 0n;
  let decoded = tail.length === SHORT_ID_LENGTH;
  for (const char of decoded ? tail : "") {
    const digit = FLICKR58.indexOf(char);
    if (digit < 0) {
      decoded = false;
      break;
    }
    value = value * 58n + BigInt(digit);
  }
  const hex =
    decoded && value < 1n << UUID_BITS
      ? value.toString(16).padStart(32, "0")
      : keccak256(stringToBytes(groupId)).slice(2, 34);
  return dashed(hex);
}

/** The 6529 Network's id of a group 6529.io lists under `groupId`. */
export function chainGroupIdOf(groupId: string): Hex {
  return isChainId(groupId)
    ? (groupId.toLowerCase() as Hex)
    : legacyObjectId(importUuidOfGroupId(groupId), LegacyObjectKind.GROUP);
}
