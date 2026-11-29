import {
  artistDescription,
  artistJsonLd,
  DESCRIPTION_MAX,
  fitDescription,
  groupArtistsByLetter,
  groupWorksByStatus,
  holdingsLine,
  holdingsOf,
  letterOf,
  organizationsOf,
} from "@/app/museum/network/artists/_components/artistData";
import type {
  CatalogueArtist,
  CatalogueStatus,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";

const locale = "en-US";

function work(
  id: string,
  title: string,
  status: CatalogueStatus | null = "inCollection"
): CatalogueWork {
  return {
    id,
    title,
    status,
    href: `/museum/network/works/${id}`,
  } as unknown as CatalogueWork;
}

function artist(
  name: string,
  overrides: Partial<CatalogueArtist> = {}
): CatalogueArtist {
  const slug = name.toLowerCase().replaceAll(/\s+/gu, "-");
  return {
    slug,
    href: `/museum/network/artists/${slug}`,
    name,
    isOrganization: false,
    nationalityAndDates: null,
    publicCollections: [],
    study: null,
    works: [],
    series: [],
    ...overrides,
  } as unknown as CatalogueArtist;
}

describe("letterOf", () => {
  it("files names under their first letter, ignoring accents and case", () => {
    expect(letterOf("casey Reas")).toBe("C");
    expect(letterOf("Émile")).toBe("E");
    expect(letterOf("  Zancan")).toBe("Z");
  });

  it("files names that start with a digit or symbol under #", () => {
    expect(letterOf("0xDEAFBEEF")).toBe("#");
    expect(letterOf("@artist")).toBe("#");
    expect(letterOf("")).toBe("#");
  });
});

describe("groupArtistsByLetter", () => {
  it("sorts artists A to Z, groups by letter, puts # last and leaves out organizations", () => {
    const groups = groupArtistsByLetter(locale, [
      artist("Tyler Hobbs"),
      artist("0xDEAFBEEF"),
      artist("Casey Reas"),
      artist("Art Blocks", { isOrganization: true }),
      artist("Anna Ridler"),
      artist("Claire Silver"),
    ]);
    expect(groups.map((group) => group.letter)).toEqual(["A", "C", "T", "#"]);
    expect(groups[1]?.artists.map((item) => item.name)).toEqual([
      "Casey Reas",
      "Claire Silver",
    ]);
    expect(groups[0]?.artists.map((item) => item.name)).toEqual([
      "Anna Ridler",
    ]);
  });
});

describe("organizationsOf", () => {
  it("keeps only organizations, A to Z", () => {
    const result = organizationsOf(locale, [
      artist("Magnum Photos", { isOrganization: true }),
      artist("Casey Reas"),
      artist("Art Blocks", { isOrganization: true }),
    ]);
    expect(result.map((item) => item.name)).toEqual([
      "Art Blocks",
      "Magnum Photos",
    ]);
  });
});

describe("works by status", () => {
  const works = [
    work("a", "A"),
    work("b", "B", "coming"),
    work("c", "C", null),
    work("d", "D", "proposed"),
    work("e", "E", "coming"),
  ];

  it("splits works into the Collection, Coming, Proposed and the rest", () => {
    const groups = groupWorksByStatus(works);
    // Only an accession puts a work in the Collection: a work with no
    // status (an open call's selection) is listed apart.
    expect(groups.main.map((item) => item.id)).toEqual(["a"]);
    expect(groups.coming.map((item) => item.id)).toEqual(["b", "e"]);
    expect(groups.proposed.map((item) => item.id)).toEqual(["d"]);
    expect(groups.other.map((item) => item.id)).toEqual(["c"]);
  });

  it("counts held and coming works for the index", () => {
    const holdings = holdingsOf(artist("X", { works }));
    expect(holdings).toEqual({ held: 1, coming: 2 });
    expect(holdingsLine(locale, holdings)).toBe("1 work · 2 coming");
    expect(holdingsLine(locale, { held: 3, coming: 0 })).toBe("3 works");
    expect(holdingsLine(locale, { held: 0, coming: 0 })).toBe("");
  });
});

describe("fitDescription", () => {
  it("takes the fullest candidate within 160 characters", () => {
    const short = "a".repeat(120);
    const long = "b".repeat(150);
    const tooLong = "c".repeat(170);
    expect(fitDescription([short, long, tooLong], "tail")).toBe(long);
  });

  it("adds the closing sentence when the text is short and room allows", () => {
    expect(fitDescription(["Short."], "Tail.")).toBe("Short. Tail.");
  });

  it("falls back to the shortest candidate when none fits", () => {
    const result = fitDescription(["x".repeat(200), "y".repeat(180)], "Tail.");
    expect(result).toBe("y".repeat(180));
  });
});

describe("artistDescription", () => {
  it("names the count, the artist and works, with dates when they fit", () => {
    const description = artistDescription(
      locale,
      artist("Casey Reas", {
        nationalityAndDates: "American, born 1972",
        works: [
          work("1", "CENTURY #31"),
          work("2", "Process 18"),
          work("3", "Untitled Film Still"),
        ],
      })
    );
    expect(
      description.startsWith(
        "Casey Reas, American, born 1972. 3 works by Casey Reas in the 6529 Network Museum, including CENTURY #31"
      )
    ).toBe(true);
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("uses the singular for one work", () => {
    const description = artistDescription(
      locale,
      artist("Anna Ridler", { works: [work("1", "Mosaic Virus")] })
    );
    expect(description).toContain(
      "One work by Anna Ridler in the 6529 Network Museum: Mosaic Virus."
    );
  });

  it("describes coming works when the Museum holds none yet", () => {
    const description = artistDescription(
      locale,
      artist("Tyler Hobbs", {
        works: [
          work("1", "Fidenza #1", "coming"),
          work("2", "Fidenza #2", "coming"),
        ],
      })
    );
    expect(description).toContain(
      "2 works by Tyler Hobbs are coming to the 6529 Network Museum"
    );
  });

  it("speaks of works from an organization", () => {
    const description = artistDescription(
      locale,
      artist("Magnum Photos", {
        isOrganization: true,
        works: [work("1", "A"), work("2", "B")],
      })
    );
    expect(description).toContain("2 works from Magnum Photos");
  });

  it("stays within 160 characters for long titles", () => {
    const description = artistDescription(
      locale,
      artist("Someone With A Long Name", {
        nationalityAndDates:
          "British-American, born 1950 in Manchester, England",
        works: [
          work("1", "A very long title that goes on and on for quite a while"),
          work("2", "Another very long title that goes on and on as well"),
          work("3", "A third title"),
        ],
      })
    );
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });
});

describe("artistJsonLd", () => {
  it("is a Person for an artist and an Organization for an organization", () => {
    expect(artistJsonLd(artist("Casey Reas"))).toMatchObject({
      "@type": "Person",
      name: "Casey Reas",
    });
    expect(
      artistJsonLd(artist("Art Blocks", { isOrganization: true }))["@type"]
    ).toBe("Organization");
    expect(String(artistJsonLd(artist("Casey Reas"))["url"])).toMatch(
      /\/museum\/network\/artists\/casey-reas$/u
    );
  });
});
