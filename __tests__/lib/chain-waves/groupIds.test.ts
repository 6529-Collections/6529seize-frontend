import { keccak256, stringToBytes } from "viem";
import {
  chainGroupIdOf,
  importUuidOfGroupId,
} from "@/lib/chain-waves/groupIds";
import { LegacyObjectKind, legacyObjectId } from "@/lib/chain-waves/ids";

const FLICKR58 = "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";

/** A UUID as 6529.io's group ids end: 22 flickrBase58 characters. */
function shortIdOf(uuid: string): string {
  let value = BigInt(`0x${uuid.replaceAll("-", "")}`);
  let out = "";
  for (let i = 0; i < 22; i += 1) {
    out = FLICKR58[Number(value % 58n)] + out;
    value /= 58n;
  }
  return out;
}

// Made-up values.
const UUID = "3c4d5e6f-7081-4a92-8ba3-c4d5e6f70819";
const GROUP_ID = `garden-admins-${shortIdOf(UUID)}`;

describe("6529.io group ids to the 6529 Network's", () => {
  it("reads the import id a group id's tail carries", () => {
    expect(importUuidOfGroupId(GROUP_ID)).toBe(UUID);
    expect(chainGroupIdOf(GROUP_ID)).toBe(
      legacyObjectId(UUID, LegacyObjectKind.GROUP)
    );
  });

  it("falls back to keccak256 of an id with no such tail", () => {
    const id = "no-tail-here";
    const hex = keccak256(stringToBytes(id)).slice(2, 34);
    expect(importUuidOfGroupId(id).replaceAll("-", "")).toBe(hex);
  });

  it("takes a group made on the chain as its own id", () => {
    const chainId = `0x${"Ab".repeat(32)}`;
    expect(chainGroupIdOf(chainId)).toBe(chainId.toLowerCase());
  });
});
