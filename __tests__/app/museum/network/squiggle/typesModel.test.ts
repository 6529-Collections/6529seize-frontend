import {
  COMMUNITY_GROUPS,
  nameGroups,
} from "@/app/museum/network/series/_squiggle/types/typesModel";
import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import type {
  SquiggleToken,
  SquiggleTokenSet,
} from "@/lib/museum/squiggle/tokenSet";

/** A hash whose bytes are 128 except the ones given. */
function hashWith(bytes: Readonly<Record<number, number>> = {}): string {
  const all = Array.from({ length: 32 }, (_, index) => bytes[index] ?? 128);
  return `0x${all.map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

function token(
  tokenId: number,
  bytes: Readonly<Record<number, number>>
): SquiggleToken {
  return {
    tokenId,
    hash: hashWith(bytes),
    phase: "public",
    mint: {
      block: 11_400_000 + tokenId,
      unix: Date.parse("2020-11-28T12:00:00Z") / 1000 + tokenId,
      transaction: `0x${tokenId.toString(16).padStart(64, "0")}`,
      transactionIndex: 0,
      logIndex: 0,
      recipient: `0x${"a".repeat(40)}`,
      sender: `0x${"a".repeat(40)}`,
      method: "purchase",
      valueWei: "0",
    },
  };
}

/*
 * Default bytes give a Normal line of 16 segments and spread 27. Byte 28 of
 * 0 makes a HyperRainbow; byte 26 of 255 gives 20 segments, an XL.
 */
const SET: SquiggleTokenSet = {
  evidenceBlock: 21_000_000,
  evidenceUnix: Date.parse("2026-12-06T00:00:00Z") / 1000,
  scriptSha256: "0".repeat(64),
  launch: null,
  pause: {
    transaction: `0x${"f".repeat(64)}`,
    block: 11_500_000,
    transactionIndex: 0,
    unix: Date.parse("2020-12-03T06:00:00Z") / 1000,
    sender: `0x${"e".repeat(40)}`,
  },
  tokens: [
    token(3, {}),
    token(7, { 26: 255 }),
    token(12, { 28: 0 }),
    token(40, { 28: 0 }),
  ],
};

describe("nameGroups", () => {
  const groups = nameGroups(squiggleFacts(SET));
  const row = (trait: string) =>
    groups
      .flatMap((group) => group.rows)
      .find((entry) => entry.trait === trait);

  it("keeps SquiggleDAO's groups and names in order", () => {
    expect(
      groups.map(({ group, rows }) => [group, rows.map((entry) => entry.trait)])
    ).toEqual(COMMUNITY_GROUPS.map(({ group, traits }) => [group, traits]));
  });

  it("counts each name and gives its lowest-numbered token", () => {
    expect(row("Hyper Normal")).toEqual({
      trait: "Hyper Normal",
      count: 2,
      first: 12,
    });
    expect(row("XL")).toEqual({ trait: "XL", count: 1, first: 7 });
    expect(row("Single Digit")).toEqual({
      trait: "Single Digit",
      count: 2,
      first: 3,
    });
    expect(row("Double Digit")).toEqual({
      trait: "Double Digit",
      count: 2,
      first: 12,
    });
  });

  it("gives no first token for a name no token has", () => {
    expect(row("Hyper Slinky")).toEqual({
      trait: "Hyper Slinky",
      count: 0,
      first: null,
    });
  });
});
