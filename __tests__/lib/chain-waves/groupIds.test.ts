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

  /*
   * The backend mirror's own cases (`waves-chain-mirror.ids.test.ts` and its
   * `legacyUuidOfGroupId`), as literals: its UUIDs with their short ids as
   * `short-uuid` writes them, and its hashed id. Both sides give exactly
   * these, so either one drifting fails here.
   */
  it.each([
    ["00000000-0000-0000-0000-000000000000", "1111111111111111111111"],
    ["00000000-0000-0000-0000-000000000001", "1111111111111111111112"],
    ["ffffffff-ffff-ffff-ffff-ffffffffffff", "xBuEXKpA6iqZQK5Kf2TnkV"],
    ["0b1c2d3e-0000-4000-8000-00000000000a", "2nz8HcpLdut7C3EDFYGh2Q"],
  ])(
    "reads %s from the short id %s, after a name or a bare dash",
    (uuid, short) => {
      expect(shortIdOf(uuid)).toBe(short);
      expect(importUuidOfGroupId(`my-group-${short}`)).toBe(uuid);
      expect(importUuidOfGroupId(`-${short}`)).toBe(uuid);
    }
  );

  it.each([
    ["no short id", "an-old-group-id", "4d69981d-8a0c-14c8-ed0a-dbd586d5ffb7"],
    [
      "a character outside the alphabet",
      "my-group-0111111111111111111111",
      "0b5fe1f2-6de8-cc26-8468-4083e3d83610",
    ],
    [
      "a tail of 2^128 or more",
      "my-group-ZZZZZZZZZZZZZZZZZZZZZZ",
      "547d8055-df4c-1413-50a4-dd2c78fd4b98",
    ],
    [
      "a tail one character short",
      "my-group-111111111111111111111",
      "07dc4a7d-167e-eeea-d4eb-978dfd275ac2",
    ],
  ])("hashes an id with %s, as the import did", (_name, id, uuid) => {
    expect(importUuidOfGroupId(id)).toBe(uuid);
  });

  it("derives the 6529 Network's id of the backend's group", () => {
    expect(chainGroupIdOf("my-group-2nz8HcpLdut7C3EDFYGh2Q")).toBe(
      "0x8666e646abd7c9d37e8239f5a9211cb0889bfa4ad21f742fb3bac45a2fe5e6d1"
    );
  });

  it("takes a group made on the chain as its own id", () => {
    const chainId = `0x${"Ab".repeat(32)}`;
    expect(chainGroupIdOf(chainId)).toBe(chainId.toLowerCase());
  });
});
