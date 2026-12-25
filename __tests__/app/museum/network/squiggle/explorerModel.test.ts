import {
  activeFilterCount,
  applyFilters,
  buildRows,
  explorerHref,
  facetCounts,
  filtersToQuery,
  NO_FILTERS,
  parseFilters,
} from "@/app/museum/network/series/_squiggle/explorerModel";
import type { SquiggleIndex } from "@/lib/museum/squiggle/tokenSet";

const SIX_FIVE_TWO_NINE =
  "a26445775f4debf15cab60ab2ef32ddb926e21464e72e8360555e801a24bcaf3";

/** A small index: #0 is #6529's hash; the others vary byte 31 and 22. */
function smallIndex(): SquiggleIndex {
  const hashes = [
    SIX_FIVE_TWO_NINE,
    // Byte 31 below 35: Slinky.
    `${SIX_FIVE_TWO_NINE.slice(0, 62)}10`,
    // Byte 22 below 32 and byte 31 at 243: Fuzzy.
    `${SIX_FIVE_TWO_NINE.slice(0, 44)}05${SIX_FIVE_TWO_NINE.slice(46)}`,
  ];
  return {
    cid: "bafytest",
    hashes: hashes.join(""),
    minted: [1_606_493_522, 1_610_704_207, 1_700_000_000],
    phases: "ppr",
    pauseUnix: 1_610_831_583,
  };
}

describe("the Squiggle explorer's filters", () => {
  const rows = buildRows(smallIndex());

  it("computes each token's type from its hash", () => {
    expect(rows.map((row) => row.traits.type)).toEqual([
      "Ribbed",
      "Slinky",
      "Fuzzy",
    ]);
    expect(rows[0]?.community).toContain("Day Zero");
    expect(rows[0]?.community).toContain("Single Digit");
  });

  it("round-trips filters through the address", () => {
    const query = new URLSearchParams(
      "type=Fuzzy,Ribbed&phase=public&colour=3&segments=19&from=2020-11-27&to=2021-01-16&sort=minted-desc&number=65&names=Day%20Zero"
    );
    const filters = parseFilters(query);
    expect(filters.types).toEqual(new Set(["Fuzzy", "Ribbed"]));
    expect(activeFilterCount(filters)).toBe(9);
    expect(parseFilters(new URLSearchParams(filtersToQuery(filters)))).toEqual(
      filters
    );
    expect(filtersToQuery(NO_FILTERS)).toBe("");
  });

  it("drops values it does not know", () => {
    const filters = parseFilters(
      new URLSearchParams(
        "type=Square&colour=40&segments=3&from=yesterday&sort=price"
      )
    );
    expect(filters).toEqual(NO_FILTERS);
  });

  it("filters, counts each facet with the others applied, and sorts", () => {
    const byPhase = { ...NO_FILTERS, phase: "public" as const };
    expect(applyFilters(rows, byPhase).map((row) => row.id)).toEqual([0, 1]);
    const types = facetCounts(rows, byPhase, "types", (row) => row.traits.type);
    expect(types.get("Fuzzy")).toBeUndefined();
    expect(types.get("Slinky")).toBe(1);
    const late = {
      ...NO_FILTERS,
      from: "2021-01-15",
      sort: "minted-desc" as const,
    };
    expect(applyFilters(rows, late).map((row) => row.id)).toEqual([2, 1]);
    const day = { ...NO_FILTERS, from: "2020-11-27", to: "2020-11-27" };
    expect(applyFilters(rows, day).map((row) => row.id)).toEqual([0]);
    expect(
      applyFilters(rows, { ...NO_FILTERS, number: "1" }).map((row) => row.id)
    ).toEqual([1]);
  });

  it("links to the explorer with one filter set", () => {
    const room = "/museum/network/series/chromie-squiggle/squiggles";
    expect(explorerHref({})).toBe(room);
    expect(explorerHref({ types: new Set(["Ribbed"]) })).toBe(
      `${room}?type=Ribbed`
    );
    const names = explorerHref({ names: new Set(["Single Digit"]) });
    expect(names).toBe(`${room}?names=Single+Digit`);
    expect(
      parseFilters(new URL(names, "https://6529.io").searchParams).names
    ).toEqual(new Set(["Single Digit"]));
    expect(explorerHref({ spectrums: new Set(["Perfect Spectrum"]) })).toBe(
      `${room}?spectrum=Perfect+Spectrum`
    );
  });
});
