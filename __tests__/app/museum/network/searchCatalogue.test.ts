import { act, render } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import {
  normalizeSearchText,
  searchCatalogue,
  searchQueryOf,
  type SearchableCatalogue,
} from "@/app/museum/network/search/searchCatalogue";

const link = (label: string, href = `/x/${label}`) => ({ label, href });

const catalogue = {
  works: [
    {
      href: "/museum/network/works/w2",
      title: "Untitled (Field)",
      artists: [link("Casey Reas")],
      date: "2021",
      objectNumber: "6529NM.2026.001.02",
    },
    {
      href: "/museum/network/works/w1",
      title: "CENTURY #31",
      artists: [link("Casey Reas")],
      date: "2022",
      objectNumber: "6529NM.2026.001.01",
    },
    {
      href: "/museum/network/works/w3",
      title: "Century",
      artists: [link("Zoë Example")],
      date: null,
      objectNumber: null,
    },
  ],
  artists: [
    {
      href: "/museum/network/artists/casey-reas",
      name: "Casey Reas",
      isOrganization: false,
      nationalityAndDates: "American, born 1972",
    },
    {
      href: "/museum/network/organizations/art-blocks",
      name: "Art Blocks",
      isOrganization: true,
      nationalityAndDates: null,
    },
  ],
  acquisitions: [
    {
      href: "/museum/network/acquisitions/century",
      title: "CENTURY gift",
      accessionNumber: "6529NM.2026.001",
    },
  ],
  series: [
    {
      href: "/museum/network/series/century",
      title: "CENTURY",
      artists: [link("Casey Reas")],
    },
  ],
  decisions: [
    { href: "/museum/network/decisions/12", title: "Accept the CENTURY gift" },
  ],
  policies: [
    { href: "/museum/network/policies/rights", title: "Rights policy" },
  ],
  essays: [{ href: "/museum/network/essays/on-century", title: "On Century" }],
  aboutTexts: [
    { href: "/museum/network/about/open-museum", title: "The Open Museum" },
  ],
} as unknown as SearchableCatalogue;

describe("searchCatalogue", () => {
  it("localizes generated decision titles without changing search matches or original titles", async () => {
    await loadLocaleMessages("fr-FR");
    const decisions = ["2026-08-04", null].map((date, index) => ({
      ...catalogue.decisions[0]!,
      title: "internal-id",
      href: "/museum/network/decisions/" + index,
      date,
      titled: false,
    }));
    const source = { ...catalogue, decisions };
    const hits = searchCatalogue(source, "Decision")[0]?.hits ?? [];
    expect(hits.map((hit) => hit.href)).toEqual(
      decisions.map((item) => item.href)
    );
    const [dated, undated] = hits.map((hit) => render(hit.title).container);
    expect(dated?.textContent).toBe("Decision of 4 August 2026");
    try {
      act(() => saveLanguagePreference("fr-FR"));
      expect(dated?.textContent).toBe("Décision du 4 août 2026");
      expect(undated?.textContent).toBe("Décision non datée");
      expect(searchCatalogue(catalogue, "accept")[0]?.hits[0]?.title).toBe(
        "Accept the CENTURY gift"
      );
      expect(searchCatalogue(source, "internal-id")).toEqual([]);
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("returns nothing for an empty query", () => {
    expect(searchCatalogue(catalogue, "")).toEqual([]);
    expect(searchCatalogue(catalogue, "   ")).toEqual([]);
  });

  it("groups hits by kind, in the page's order, leaving out empty groups", () => {
    const groups = searchCatalogue(catalogue, "century");
    expect(groups.map((group) => group.kind)).toEqual([
      "works",
      "acquisitions",
      "series",
      "decisions",
      "essays",
    ]);
  });

  it("ranks an exact title first, then a title that starts with the query", () => {
    const works = searchCatalogue(catalogue, "Century")[0];
    expect(works?.hits.map((hit) => hit.href)).toEqual([
      "/museum/network/works/w3",
      "/museum/network/works/w1",
    ]);
  });

  it("finds works by artist and by object number", () => {
    const byArtist = searchCatalogue(catalogue, "reas");
    expect(byArtist.map((group) => group.kind)).toEqual([
      "works",
      "artists",
      "series",
    ]);
    expect(byArtist[0]?.hits).toHaveLength(2);
    expect(byArtist[0]?.hits[0]).toEqual({
      href: "/museum/network/works/w2",
      title: "Untitled (Field)",
      detail: "Casey Reas, 2021",
    });
    const byNumber = searchCatalogue(catalogue, "2026.001.01");
    expect(byNumber[0]?.hits.map((hit) => hit.href)).toEqual([
      "/museum/network/works/w1",
    ]);
  });

  it("needs every word and ignores case and accents", () => {
    expect(searchCatalogue(catalogue, "casey century")[0]?.hits).toHaveLength(
      1
    );
    expect(searchCatalogue(catalogue, "ZOE")[0]?.hits[0]?.href).toBe(
      "/museum/network/works/w3"
    );
    expect(searchCatalogue(catalogue, "casey banana")).toEqual([]);
  });

  it("finds the texts on how the Museum works, under About", () => {
    expect(searchCatalogue(catalogue, "open museum")).toEqual([
      {
        kind: "about",
        hits: [
          {
            href: "/museum/network/about/open-museum",
            title: "The Open Museum",
            detail: null,
          },
        ],
      },
    ]);
  });

  it("lists organizations apart from artists", () => {
    const groups = searchCatalogue(catalogue, "art blocks");
    expect(groups).toEqual([
      {
        kind: "organizations",
        hits: [
          {
            href: "/museum/network/organizations/art-blocks",
            title: "Art Blocks",
            detail: null,
          },
        ],
      },
    ]);
  });
});

describe("search helpers", () => {
  it("normalizes case, accents and spaces", () => {
    expect(normalizeSearchText("  Café   RÉ ")).toBe("cafe re");
  });

  it("reads the first q value, trimmed and bounded", () => {
    expect(searchQueryOf(undefined)).toBe("");
    expect(searchQueryOf(" reas ")).toBe("reas");
    expect(searchQueryOf(["one", "two"])).toBe("one");
    expect(searchQueryOf("x".repeat(500))).toHaveLength(200);
  });
});
