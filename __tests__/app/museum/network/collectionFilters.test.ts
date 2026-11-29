import {
  activeFilterCount,
  collectionCountText,
  collectionFilters,
  collectionWorks,
  filterWorks,
  hasActiveFilters,
  hasUnavailableFilter,
  mediumKey,
  parseCollectionQuery,
  queryKey,
  slugOfHref,
  yearOf,
} from "@/app/museum/network/collection/_lib/collectionFilters";
import type { CatalogueWork } from "@/lib/museum/catalogue/types";

function work(partial: Partial<CatalogueWork> & { id: string }): CatalogueWork {
  return {
    title: partial.id,
    artists: [],
    series: [],
    acquisition: null,
    medium: null,
    date: null,
    status: null,
    ...partial,
  } as unknown as CatalogueWork;
}

const reas = {
  label: "Casey Reas",
  href: "/museum/network/artists/casey-reas",
};
const davis = {
  label: "Joshua Davis",
  href: "/museum/network/artists/joshua-davis",
};
const century = { label: "CENTURY", href: "/museum/network/series/century" };
const gift = {
  label: "The Casey Reas gift",
  href: "/museum/network/acquisitions/casey-reas-gift",
};
const purchase = {
  label: "A community purchase",
  href: "/museum/network/acquisitions/purchase-1",
};

const works = [
  work({
    id: "a",
    artists: [reas],
    series: [century],
    acquisition: gift,
    medium: "Generative software; Art Blocks token",
    date: "2021",
    status: "inCollection",
  }),
  work({
    id: "b",
    artists: [reas],
    series: [century],
    acquisition: gift,
    medium: "Generative software",
    date: "2022",
    status: "inCollection",
  }),
  work({
    id: "c",
    artists: [davis],
    acquisition: purchase,
    medium: "Digital image",
    date: "c. 1999",
    status: "coming",
  }),
];

describe("collection filter helpers", () => {
  it("reads slugs, years and medium keys", () => {
    expect(slugOfHref("/museum/network/artists/casey-reas")).toBe("casey-reas");
    expect(slugOfHref("/museum/network/series/a%20b/?x=1")).toBe("a b");
    expect(yearOf("c. 1952")).toBe(1952);
    expect(yearOf("2021–2022")).toBe(2021);
    expect(yearOf("undated")).toBeNull();
    expect(yearOf(null)).toBeNull();
    expect(mediumKey("Generative software; Art Blocks token")).toBe(
      "Generative software"
    );
    expect(mediumKey("  ")).toBeNull();
  });
});

describe("collectionFilters", () => {
  it("offers only filters with two or more options, from the data", () => {
    const { filters, coming } = collectionFilters(works);
    expect(filters.map((filter) => filter.key)).toEqual([
      "artist",
      "acquisition",
      "medium",
      "date",
    ]);
    expect(filters[0]?.options).toEqual([
      { value: "casey-reas", label: "Casey Reas" },
      { value: "joshua-davis", label: "Joshua Davis" },
    ]);
    expect(
      filters
        .find((filter) => filter.key === "medium")
        ?.options.map((o) => o.value)
    ).toEqual(["Digital image", "Generative software"]);
    expect(
      filters
        .find((filter) => filter.key === "date")
        ?.options.map((o) => o.value)
    ).toEqual(["1999", "2021", "2022"]);
    expect(coming).toBe(true);
  });

  it("offers decades when the works span many years", () => {
    const spread = Array.from({ length: 14 }, (_, index) =>
      work({ id: `w${index}`, date: String(1990 + index * 2) })
    );
    const date = collectionFilters(spread).filters.find(
      (filter) => filter.key === "date"
    );
    expect(date?.options).toEqual([
      { value: "1990s", label: "1990s" },
      { value: "2000s", label: "2000s" },
      { value: "2010s", label: "2010s" },
    ]);
  });

  it("hides the Coming toggle when no work, or every work, is coming", () => {
    expect(collectionFilters(works.slice(0, 2)).coming).toBe(false);
    expect(collectionFilters([works[2]!]).coming).toBe(false);
    expect(collectionFilters([]).filters).toEqual([]);
  });
});

describe("parseCollectionQuery and filterWorks", () => {
  const available = collectionFilters(works);

  it("keeps only values the Collection offers, even for a filter it hides", () => {
    const query = parseCollectionQuery(
      {
        artist: "casey-reas",
        series: "century",
        medium: "Unknown",
        coming: "1",
      },
      available
    );
    // One series only, so the form hides its filter; a link may still use it.
    expect(available.filters.map((filter) => filter.key)).not.toContain(
      "series"
    );
    expect(query).toEqual({
      artist: "casey-reas",
      series: "century",
      acquisition: null,
      medium: null,
      date: null,
      coming: true,
    });
    expect(hasActiveFilters(query)).toBe(true);
    expect(filterWorks(works, query)).toEqual([]);
  });

  it("notices a value the Collection does not offer, so the page can say so", () => {
    const params = { acquisition: "keys-and-gates" };
    expect(
      hasUnavailableFilter(params, parseCollectionQuery(params, available))
    ).toBe(true);
    const offered = { artist: "casey-reas" };
    expect(
      hasUnavailableFilter(offered, parseCollectionQuery(offered, available))
    ).toBe(false);
    expect(hasUnavailableFilter({}, parseCollectionQuery({}, available))).toBe(
      false
    );
  });

  it("filters by every chosen value at once", () => {
    const byArtist = parseCollectionQuery(
      { artist: ["casey-reas", "x"] },
      available
    );
    expect(filterWorks(works, byArtist).map((item) => item.id)).toEqual([
      "a",
      "b",
    ]);
    const byMedium = parseCollectionQuery(
      { medium: "Generative software", date: "2022" },
      available
    );
    expect(filterWorks(works, byMedium).map((item) => item.id)).toEqual(["b"]);
    const coming = parseCollectionQuery({ coming: "1" }, available);
    expect(filterWorks(works, coming).map((item) => item.id)).toEqual(["c"]);
    const none = parseCollectionQuery({}, available);
    expect(hasActiveFilters(none)).toBe(false);
    expect(filterWorks(works, none)).toHaveLength(3);
    expect(queryKey(none)).toBe(
      "artist=&series=&acquisition=&medium=&date=&coming="
    );
  });

  it("matches a decade value against the works' years", () => {
    const spread = Array.from({ length: 14 }, (_, index) =>
      work({ id: `w${index}`, date: String(1990 + index * 2) })
    );
    const query = parseCollectionQuery(
      { date: "2000s" },
      collectionFilters(spread)
    );
    expect(filterWorks(spread, query).map((item) => item.date)).toEqual([
      "2000",
      "2002",
      "2004",
      "2006",
      "2008",
    ]);
  });
});

describe("collectionCountText", () => {
  const format = (value: number) => String(value);
  it("counts the works, in the singular for one", () => {
    expect(collectionCountText(29, 29, false, format)).toBe("29 works");
    expect(collectionCountText(1, 1, false, format)).toBe("1 work");
    expect(collectionCountText(3, 29, true, format)).toBe("3 of 29 works");
  });
});

describe("collectionWorks", () => {
  it("lists works in the Collection and coming to it, not selections or proposals", () => {
    const listed = collectionWorks([
      ...works,
      work({ id: "pick", status: null }),
      work({ id: "vote", status: "proposed" }),
    ]);
    expect(listed.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("counts the filters chosen, the Coming toggle included", () => {
    const available = collectionFilters(works);
    expect(activeFilterCount(parseCollectionQuery({}, available))).toBe(0);
    expect(
      activeFilterCount(
        parseCollectionQuery({ artist: "casey-reas", coming: "1" }, available)
      )
    ).toBe(2);
  });
});
