import { SQUIGGLE_ROOMS } from "@/lib/museum/squiggle/exhibition";
import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import {
  tokenHoldings,
  tokenMentions,
} from "@/lib/museum/squiggle/tokenMentions";
import type { SquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet";

const ADDRESS = `0x${"ab".repeat(20)}`;
const DAY_START = Date.UTC(2020, 10, 27) / 1000;

function hashOf(id: number): string {
  return `0x${id.toString(16).padStart(8, "0").repeat(8)}`;
}

/**
 * 10,000 tokens a minute apart from 16:12:02 UTC on Day 0, so #0 to #467
 * fall on the day.
 */
function tokenSet(): SquiggleTokenSet {
  return {
    evidenceBlock: 24_000_000,
    evidenceUnix: 1_765_000_000,
    scriptSha256: "d6".repeat(32),
    pause: {
      transaction: `0x${"5f".repeat(32)}`,
      block: 11_668_635,
      transactionIndex: 95,
      unix: 1_610_831_583,
      sender: null,
    },
    tokens: Array.from({ length: 10_000 }, (_, id) => ({
      tokenId: id,
      hash: hashOf(id),
      mint: {
        block: 11_341_538 + id,
        unix: DAY_START + 58_322 + id * 60,
        transaction: `0x${"12".repeat(32)}`,
        transactionIndex: 1,
        logIndex: 2,
        recipient: ADDRESS,
        sender: ADDRESS,
        method: "purchase",
        valueWei: "35000000000000000",
      },
      phase: id < 9_000 ? ("public" as const) : ("reserved" as const),
    })),
    launch: {
      dayStartUnix: DAY_START,
      dayEndUnix: DAY_START + 86_400,
      projects: [],
      firstMints: [],
    },
  };
}

describe("the museum accessions a token's page lists", () => {
  it("gives LACMA's accession and credit line for #9999", () => {
    expect(tokenHoldings(9999)).toEqual([
      {
        museum: "lacma",
        accession: "M.2024.109",
        year: 2024,
        credit: "museum.squiggle.lore.museums.lacma.credit",
        href: "https://collections.lacma.org/object/278760",
      },
    ]);
  });

  it("gives MoMA's for #8107, Toledo's shared one and ICA's year", () => {
    expect(tokenHoldings(8107)).toEqual([
      expect.objectContaining({
        museum: "moma",
        accession: "418.2025",
        credit: "museum.squiggle.lore.museums.moma.credit8107",
      }),
    ]);
    expect(tokenHoldings(1458)).toEqual([
      expect.objectContaining({ museum: "toledo", accession: "2025.18" }),
    ]);
    expect(tokenHoldings(3650)).toEqual([
      expect.objectContaining({ museum: "ica", accession: null, year: 2024 }),
    ]);
  });

  it("lists none where no museum's record names the token", () => {
    expect(tokenHoldings(6529)).toEqual([]);
    expect(tokenHoldings(5)).toEqual([]);
  });
});

describe("the rooms a token's page links to", () => {
  const set = tokenSet();
  const facts = squiggleFacts(set);
  const rooms = (id: number) =>
    tokenMentions(set, facts, id).map((mention) => mention.room);

  it("lists #6529's rooms once each, in walking order", () => {
    const found = rooms(6529);
    expect(found).toEqual(
      expect.arrayContaining([
        "types",
        "script",
        "snowfro",
        "lore",
        "kept",
        "acquisition",
      ])
    );
    expect(found).toEqual(
      SQUIGGLE_ROOMS.filter((room) => found.includes(room))
    );
  });

  it("marks the first and last Squiggles of Day 0", () => {
    expect(tokenMentions(set, facts, 0)).toContainEqual({
      room: "day-0",
      note: "dayZeroFirst",
    });
    expect(tokenMentions(set, facts, 467)).toContainEqual({
      room: "day-0",
      note: "dayZeroLast",
    });
    expect(tokenMentions(set, facts, 59)).toContainEqual({
      room: "day-0",
      note: null,
    });
    expect(rooms(60)).not.toContain("day-0");
  });

  it("names the Squiggles the Snowfro and Lore rooms show", () => {
    expect(rooms(0)).toEqual(
      expect.arrayContaining(["types", "day-0", "snowfro", "numbers"])
    );
    expect(rooms(9999)).toEqual(expect.arrayContaining(["snowfro", "lore"]));
    expect(rooms(1981)).toContain("snowfro");
    expect(rooms(9139)).toContain("lore");
    expect(rooms(9681)).toContain("lore");
  });
});
