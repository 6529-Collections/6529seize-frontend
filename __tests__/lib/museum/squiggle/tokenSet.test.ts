import {
  indexHash,
  isSquiggleIndex,
  parseTokenSet,
  squiggleIndex,
  TOKEN_SET_SCHEMA,
} from "@/lib/museum/squiggle/tokenSet";
import { etherFromWei, unixDay, unixTime } from "@/lib/museum/squiggle/format";

const ADDRESS = `0x${"ab".repeat(20)}`;

function hashOf(id: number): string {
  return `0x${id.toString(16).padStart(8, "0").repeat(8)}`;
}

function file(overrides: Record<string, unknown> = {}) {
  return {
    schema: TOKEN_SET_SCHEMA,
    contract: "0x059EDD72Cd353dF5106D2B9cC5ab83a52287aC3a",
    project_id: 0,
    evidence_block: 24_000_000,
    evidence_unix: 1_765_000_000,
    script: { sha256: "d6".repeat(32) },
    pause: {
      transaction: `0x${"5f".repeat(32)}`,
      block: 11_668_635,
      transaction_index: 95,
      unix: 1_610_831_583,
    },
    fields: [
      "token_id",
      "hash",
      "block",
      "unix",
      "transaction",
      "transaction_index",
      "log_index",
      "recipient",
      "sender",
      "method",
      "value_wei",
      "phase",
    ],
    tokens: Array.from({ length: 10_000 }, (_, id) => [
      id,
      hashOf(id),
      11_341_538 + id,
      1_606_493_522 + id,
      `0x${"12".repeat(32)}`,
      1,
      2,
      ADDRESS,
      ADDRESS,
      "purchase",
      "35000000000000000",
      id < 9_000 ? "public" : "reserved",
    ]),
    ...overrides,
  };
}

describe("the Chromie Squiggle token set", () => {
  it("parses 10,000 rows in order", () => {
    const set = parseTokenSet(file());
    expect(set.tokens).toHaveLength(10_000);
    expect(set.tokens[6529]?.hash).toBe(hashOf(6529));
    expect(set.tokens[9500]?.phase).toBe("reserved");
    expect(set.launch).toBeNull();
    expect(set.pause.block).toBe(11_668_635);
  });

  it("refuses a file that is not the whole set", () => {
    const short = file();
    short.tokens = short.tokens.slice(1);
    expect(() => parseTokenSet(short)).toThrow("not 10,000 tokens");
    expect(() => parseTokenSet(file({ schema: "other" }))).toThrow("schema");
    const swapped = file();
    const first = swapped.tokens[0]!;
    swapped.tokens[0] = swapped.tokens[1]!;
    swapped.tokens[1] = first;
    expect(() => parseTokenSet(swapped)).toThrow("out of order");
    const badHash = file();
    badHash.tokens[3]![1] = "0x12";
    expect(() => parseTokenSet(badHash)).toThrow("row 3 hash");
  });

  it("sends the browser a compact index it can check", () => {
    const index = squiggleIndex(parseTokenSet(file()), "bafytest");
    expect(isSquiggleIndex(index)).toBe(true);
    expect(indexHash(index, 6529)).toBe(hashOf(6529));
    expect(index.phases[8_999]).toBe("p");
    expect(index.phases[9_000]).toBe("r");
    expect(isSquiggleIndex({ ...index, hashes: index.hashes.slice(64) })).toBe(
      false
    );
  });
});

describe("Squiggle formats", () => {
  it("writes ether exactly", () => {
    expect(etherFromWei("35000000000000000")).toBe("0.035");
    expect(etherFromWei("3010000000000000000")).toBe("3.01");
    expect(etherFromWei("0")).toBe("0");
  });

  it("writes UTC days and times", () => {
    expect(unixDay(1_610_704_207)).toBe("15 January 2021");
    expect(unixTime(1_610_704_207)).toBe("09:50:07 UTC");
  });
});
