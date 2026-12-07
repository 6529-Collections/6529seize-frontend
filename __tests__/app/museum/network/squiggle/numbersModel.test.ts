import {
  barScale,
  busiest,
  columnPath,
  countOf,
  HUE_BANDS,
  hueBandOf,
  niceCeiling,
  niceTicks,
  spelledNumber,
  squiggleNumbers,
  utcDayStart,
  utcMonthStart,
  type SquiggleNumbers,
} from "@/app/museum/network/series/_squiggle/numbers/numbersModel";
import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import type {
  SquigglePhase,
  SquiggleToken,
  SquiggleTokenSet,
} from "@/lib/museum/squiggle/tokenSet";

/** A hash whose bytes are 128 except the ones given. */
function hashWith(bytes: Readonly<Record<number, number>> = {}): string {
  const all = Array.from({ length: 32 }, (_, index) => bytes[index] ?? 128);
  return `0x${all.map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

const address = (letter: string) => `0x${letter.repeat(40)}`;
const at = (iso: string) => Date.parse(iso) / 1000;

function token(
  tokenId: number,
  bytes: Readonly<Record<number, number>>,
  minted: string,
  phase: SquigglePhase,
  valueWei: string,
  sender: string,
  recipient = sender
): SquiggleToken {
  return {
    tokenId,
    hash: hashWith(bytes),
    phase,
    mint: {
      block: 11_000_000 + tokenId,
      unix: at(minted),
      transaction: `0x${tokenId.toString(16).padStart(64, "0")}`,
      transactionIndex: 0,
      logIndex: 0,
      recipient: address(recipient),
      sender: address(sender),
      method: "purchase",
      valueWei,
    },
  };
}

/*
 * Ten tokens. Default bytes (128) give a Normal line, 16 segments, height
 * 3, colour spread 27 (Normal spectrum), Forward, first hue 128.
 */
const SET: SquiggleTokenSet = {
  evidenceBlock: 21_000_000,
  evidenceUnix: at("2026-12-06T00:00:00Z"),
  scriptSha256: "0".repeat(64),
  launch: null,
  pause: {
    transaction: `0x${"f".repeat(64)}`,
    block: 11_400_000,
    transactionIndex: 3,
    unix: at("2020-12-03T06:00:00Z"),
    sender: `0x${"e".repeat(40)}`,
  },
  tokens: [
    token(0, {}, "2020-11-27T01:00:00Z", "public", "0", "a"),
    token(
      1,
      { 31: 0 },
      "2020-11-27T05:00:00Z",
      "public",
      "9000000000000000",
      "b"
    ),
    token(
      2,
      { 22: 0 },
      "2020-11-28T10:00:00Z",
      "public",
      "10000000000000000",
      "b",
      "e"
    ),
    token(3, {}, "2020-11-30T12:00:00Z", "public", "10000000000000000", "c"),
    token(
      4,
      { 22: 0, 31: 0 },
      "2020-12-01T00:30:00Z",
      "public",
      "20000000000000000",
      "c"
    ),
    token(
      5,
      { 23: 0, 28: 0 },
      "2020-12-02T23:59:00Z",
      "public",
      "020000000000000000",
      "d"
    ),
    token(6, { 24: 0 }, "2021-01-10T08:00:00Z", "reserved", "0", "f"),
    token(7, { 26: 70, 28: 35 }, "2021-03-05T08:00:00Z", "reserved", "0", "f"),
    token(
      8,
      { 26: 200, 27: 255, 28: 53, 29: 10, 30: 0 },
      "2021-03-20T08:00:00Z",
      "reserved",
      "0",
      "f"
    ),
    token(9, { 26: 255, 29: 0 }, "2021-04-01T00:00:00Z", "reserved", "0", "f"),
  ],
};

let numbers: SquiggleNumbers;

beforeAll(() => {
  numbers = squiggleNumbers(SET, squiggleFacts(SET));
});

describe("squiggleNumbers: mints", () => {
  it("splits the phases and counts the first day", () => {
    expect(numbers.total).toBe(10);
    expect(numbers.publicMint).toEqual({
      count: 6,
      first: at("2020-11-27T01:00:00Z"),
      last: at("2020-12-02T23:59:00Z"),
    });
    expect(numbers.reserved).toEqual({
      count: 4,
      first: at("2021-01-10T08:00:00Z"),
      last: at("2021-04-01T00:00:00Z"),
    });
    expect(numbers.dayZero).toBe(2);
    expect(numbers.pause).toBe(SET.pause.unix);
  });

  it("counts public mints by UTC day up to the pause's day, empty days included", () => {
    expect(numbers.days).toEqual([
      { start: at("2020-11-27T00:00:00Z"), count: 2 },
      { start: at("2020-11-28T00:00:00Z"), count: 1 },
      { start: at("2020-11-29T00:00:00Z"), count: 0 },
      { start: at("2020-11-30T00:00:00Z"), count: 1 },
      { start: at("2020-12-01T00:00:00Z"), count: 1 },
      { start: at("2020-12-02T00:00:00Z"), count: 1 },
      { start: at("2020-12-03T00:00:00Z"), count: 0 },
    ]);
  });

  it("counts later mints by UTC month, empty months included", () => {
    expect(numbers.months).toEqual([
      { start: at("2021-01-01T00:00:00Z"), count: 1 },
      { start: at("2021-02-01T00:00:00Z"), count: 0 },
      { start: at("2021-03-01T00:00:00Z"), count: 2 },
      { start: at("2021-04-01T00:00:00Z"), count: 1 },
    ]);
  });

  it("counts public prices lowest first, by value not by text", () => {
    expect(numbers.publicPrices).toEqual([
      { wei: "0", count: 1 },
      { wei: "9000000000000000", count: 1 },
      { wei: "10000000000000000", count: 2 },
      { wei: "20000000000000000", count: 2 },
    ]);
    expect(numbers.reservedPrices).toEqual([{ wei: "0", count: 4 }]);
  });

  it("counts distinct senders and recipients in the public mint only", () => {
    expect(numbers.publicSenders).toBe(4);
    expect(numbers.publicRecipients).toBe(5);
  });
});

describe("squiggleNumbers: traits", () => {
  it("counts types largest first, ties in the script's order, with the lowest token of each", () => {
    expect(
      numbers.types.map((type) => [type.key, type.count, type.example?.tokenId])
    ).toEqual([
      ["Normal", 5, 0],
      ["Ribbed", 1, 6],
      ["Bold", 1, 5],
      ["Slinky", 1, 1],
      ["Pipe", 1, 4],
      ["Fuzzy", 1, 2],
    ]);
    expect(numbers.types[0]?.example?.hash).toBe(SET.tokens[0]?.hash);
  });

  it("counts spectrums in Art Blocks' order", () => {
    expect(numbers.spectrums).toEqual([
      { key: "Normal", count: 7 },
      { key: "HyperRainbow", count: 1 },
      { key: "Full Spectrum", count: 1 },
      { key: "Perfect Spectrum", count: 1 },
    ]);
  });

  it("lists every segment value from 12 to 20, empty ones as 0", () => {
    expect(numbers.segments.map((entry) => entry.key)).toEqual([
      12, 13, 14, 15, 16, 17, 18, 19, 20,
    ]);
    expect(countOf(numbers.segments, 16)).toBe(7);
    expect(countOf(numbers.segments, 14)).toBe(1);
    expect(countOf(numbers.segments, 18)).toBe(1);
    expect(countOf(numbers.segments, 20)).toBe(1);
    expect(countOf(numbers.segments, 12)).toBe(0);
  });

  it("counts height, colour direction and steps between", () => {
    expect(numbers.heights).toEqual([
      { key: 3, count: 9 },
      { key: 4, count: 1 },
    ]);
    expect(numbers.directions).toEqual([
      { key: "Forward", count: 9 },
      { key: "Reverse", count: 1 },
    ]);
    expect(numbers.steps).toEqual([
      { key: 50, count: 2 },
      { key: 200, count: 7 },
      { key: 1000, count: 1 },
    ]);
  });

  it("bands the first disc's hue in equal bands, mirrored for Reverse", () => {
    expect(numbers.hues).toHaveLength(HUE_BANDS);
    expect(numbers.hues[0]).toEqual({ index: 0, from: 0, to: 7, count: 1 });
    expect(numbers.hues[16]).toEqual({
      index: 16,
      from: 128,
      to: 135,
      count: 8,
    });
    // Byte 29 is 10 and the colour runs in reverse: the first hue is 245.
    expect(numbers.hues[30]).toEqual({
      index: 30,
      from: 240,
      to: 247,
      count: 1,
    });
    expect(numbers.hues.at(-1)).toEqual({
      index: 31,
      from: 248,
      to: 255,
      count: 0,
    });
    expect(numbers.hues.reduce((sum, band) => sum + band.count, 0)).toBe(10);
  });
});

describe("helpers", () => {
  it("finds UTC day and month starts", () => {
    expect(utcDayStart(at("2020-11-27T23:59:59Z"))).toBe(
      at("2020-11-27T00:00:00Z")
    );
    expect(utcMonthStart(at("2021-12-31T23:00:00Z"))).toBe(
      at("2021-12-01T00:00:00Z")
    );
  });

  it("puts hues 0 to 255 in bands of eight", () => {
    expect(hueBandOf(0)).toBe(0);
    expect(hueBandOf(7)).toBe(0);
    expect(hueBandOf(8)).toBe(1);
    expect(hueBandOf(255)).toBe(HUE_BANDS - 1);
  });

  it("picks the busiest entry, the first of equals", () => {
    expect(
      busiest([
        { id: "a", count: 2 },
        { id: "b", count: 5 },
        { id: "c", count: 5 },
      ])
    ).toEqual({ id: "b", count: 5 });
    expect(busiest([])).toBeNull();
  });

  it("rounds axes up to clean numbers", () => {
    expect(niceTicks(1800, 3)).toEqual({ top: 2000, ticks: [0, 1000, 2000] });
    expect(niceTicks(340, 3)).toEqual({ top: 400, ticks: [0, 200, 400] });
    expect(niceTicks(0, 3)).toEqual({ top: 1, ticks: [0, 1] });
    expect(niceCeiling(140.8)).toBe(150);
    expect(niceCeiling(1000)).toBe(1000);
    expect(niceCeiling(0)).toBe(1);
  });

  it("cuts a bar that dwarfs the rest", () => {
    expect(barScale([9806, 128, 43, 23])).toEqual({ max: 150, cut: 0 });
    expect(barScale([5, 4, 3])).toEqual({ max: 5, cut: null });
    expect(barScale([])).toEqual({ max: 1, cut: null });
  });

  it("spells numbers up to one hundred", () => {
    const words = {
      units:
        "zero,one,two,three,four,five,six,seven,eight,nine,ten,eleven,twelve,thirteen,fourteen,fifteen,sixteen,seventeen,eighteen,nineteen".split(
          ","
        ),
      tens: "twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety".split(","),
      hundred: "one hundred",
    };
    expect(spelledNumber(0, words)).toBe("zero");
    expect(spelledNumber(8, words)).toBe("eight");
    expect(spelledNumber(20, words)).toBe("twenty");
    expect(spelledNumber(43, words)).toBe("forty-three");
    expect(spelledNumber(100, words)).toBe("one hundred");
    expect(spelledNumber(101, words)).toBeNull();
    expect(spelledNumber(2.5, words)).toBeNull();
  });

  it("draws a column rounded at the top and square at the baseline", () => {
    expect(columnPath({ x: 0, width: 7, top: 20, bottom: 100 }, 2, 1.2)).toBe(
      "M0 100V21.2Q0 20 2 20H5Q7 20 7 21.2V100Z"
    );
    // A column shorter than the rounding keeps its height.
    expect(
      columnPath({ x: 10, width: 4, top: 99.5, bottom: 100 }, 3, 1.2)
    ).toBe("M10 100V100Q10 99.5 12 99.5H12Q14 99.5 14 100V100Z");
  });
});
