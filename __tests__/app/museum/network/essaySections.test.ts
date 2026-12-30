import {
  essaySectionOf,
  essaySections,
  studyInstitution,
  withinUnlessNamed,
} from "@/app/museum/network/essays/essayList";
import { isAcquisitionStory } from "@/lib/museum/catalogue/textHomes";
import type {
  CatalogueAcquisition,
  CatalogueEssay,
  CatalogueSeries,
  CatalogueText,
  EssaySection,
} from "@/lib/museum/catalogue/types";

let subjects = 0;

function text(
  title: string,
  path: string | null,
  options: {
    readonly section?: EssaySection | null;
    readonly summary?: string | null;
  } = {}
): CatalogueText {
  subjects += 1;
  return {
    title,
    markdown: `# ${title}\n\nThe first sentence of ${title}. The second.`,
    kind: null,
    published: null,
    path,
    essaySection: options.section ?? null,
    summary: options.summary ?? null,
    proof: { subjectId: `0x${subjects}`, versionCount: 1 },
  } as unknown as CatalogueText;
}

function essay(slug: string, body: CatalogueText): CatalogueEssay {
  return {
    slug,
    href: `/museum/network/essays/${slug}`,
    title: body.title,
    text: body,
    about: [],
    proof: body.proof,
  };
}

function acquisition(
  slug: string,
  texts: readonly CatalogueText[],
  recordTexts: readonly (CatalogueText | null)[] = []
): CatalogueAcquisition {
  return {
    slug,
    href: `/museum/network/acquisitions/${slug}`,
    title: `Acquisition ${slug}`,
    texts,
    records: recordTexts.map((item) => ({ label: "Record", text: item })),
  } as unknown as CatalogueAcquisition;
}

function series(slug: string, body: CatalogueText | null): CatalogueSeries {
  return {
    slug,
    href: `/museum/network/series/${slug}`,
    title: `Series ${slug}`,
    essay: body,
  } as unknown as CatalogueSeries;
}

const PRACTICE = "records/institutional-practice";

describe("studyInstitution", () => {
  it("names the institution before the dash", () => {
    expect(
      studyInstitution("ACMI — Collecting and Preserving Screen Culture")
    ).toBe("ACMI");
    expect(studyInstitution("Tate")).toBe("Tate");
    expect(studyInstitution("ZKM | Center for Art and Media")).toBe(
      "ZKM | Center for Art and Media"
    );
  });
});

describe("essaySectionOf", () => {
  it("takes the section the record names over the path", () => {
    expect(
      essaySectionOf(
        text("A study", `${PRACTICE}/profiles/tate.md`, { section: "guide" })
      )
    ).toBe("guide");
  });

  it("puts an essay with no mark and no known path among the guides", () => {
    expect(essaySectionOf(text("Notes", "docs/notes.md"))).toBe("guide");
    expect(essaySectionOf(text("Untitled", null))).toBe("guide");
  });
});

describe("essaySections", () => {
  it("groups by where the texts sit until the records mark them", () => {
    const curatorial = text(
      "Access, Control, and Exit",
      "records/programs/6529NM-AP-01/public/curatorial-essay.md"
    );
    const readme = text(
      "Keys and Gates",
      "records/programs/6529NM-AP-01/public/README.md"
    );
    const purchase = text(
      "A made-up purchase story",
      "records/accessions/6529NM.2026.006/public/community-funded-acquisition.md"
    );
    const certificate = text(
      "Accession certificate",
      "records/accessions/6529NM.2026.006/public/accession-certificate.md"
    );
    const sections = essaySections({
      essays: [
        essay("tate", text("Tate", `${PRACTICE}/profiles/tate.md`)),
        essay(
          "acmi",
          text(
            "ACMI — Collecting and Preserving Screen Culture",
            `${PRACTICE}/profiles/acmi.md`
          )
        ),
        essay(
          "a-field-of-practice",
          text("A field of practice", `${PRACTICE}/a-field-of-practice.md`)
        ),
        essay(
          "adjacent",
          text(
            "Adjacent practice",
            `${PRACTICE}/adjacent-chain-native-practice.md`
          )
        ),
        essay(
          "standards",
          text(
            "The Collection in Museum Standards",
            "records/essays/public/the-collection-in-museum-standards.md"
          )
        ),
        essay(
          "rights-and-licenses",
          text("Rights in digital art", `${PRACTICE}/rights-and-licenses.md`)
        ),
        essay(
          "rights-for-collectors",
          text("Rights for collectors", `${PRACTICE}/rights-for-collectors.md`)
        ),
        essay(
          "rights-for-artists",
          text("Rights for artists", `${PRACTICE}/rights-for-artists.md`)
        ),
      ],
      acquisitions: [
        acquisition("keys-and-gates", [readme, curatorial]),
        acquisition("squiggle", [], [certificate, null, purchase]),
      ],
      series: [
        series("century", text("CENTURY", "records/projects/century.md")),
      ],
    });

    // The purchase story is not an essay; its acquisition's page tells it.
    expect(sections.collection.map((entry) => entry.href)).toEqual([
      "/museum/network/acquisitions/keys-and-gates#text-2",
    ]);
    expect(sections.collection[0]).toEqual({
      key: curatorial.proof.subjectId,
      title: "Access, Control, and Exit",
      href: "/museum/network/acquisitions/keys-and-gates#text-2",
      summary: "The first sentence of Access, Control, and Exit.",
      within: "Acquisition keys-and-gates",
    });
    // No entry carries a date or a kind of text.
    for (const entry of [
      ...sections.collection,
      ...sections.guides,
      ...sections.research.studies,
      ...sections.research.more,
    ]) {
      expect(entry).not.toHaveProperty("published");
      expect(entry).not.toHaveProperty("kind");
    }
    expect(sections.guides.map((entry) => entry.title)).toEqual([
      "Rights for artists",
      "Rights for collectors",
      "Rights in digital art",
      "The Collection in Museum Standards",
    ]);
    expect(sections.research.intro?.title).toBe("A field of practice");
    // The studies, and only the studies, are what the disclosure counts.
    expect(
      sections.research.studies.map(({ title, study }) => ({ title, study }))
    ).toEqual([
      { title: "ACMI", study: true },
      { title: "Tate", study: true },
    ]);
    expect(sections.research.studies[0]?.href).toBe(
      "/museum/network/essays/acmi"
    );
    expect(sections.research.more.map((entry) => entry.title)).toEqual([
      "Adjacent practice",
    ]);
  });

  it("lists no story of how works came, whatever section its record names", () => {
    const narrative = text(
      "Acquisition narrative: A made-up gift",
      "records/proposed-gifts/6529NM-PG-2026-001/public/scholarship/essays/acquisition-narrative.md"
    );
    const works = text(
      "Conflict at Its Edges",
      "records/proposed-gifts/6529NM-PG-2026-001/public/scholarship/essays/conflict-at-its-edges.md"
    );
    const gift = text(
      "A made-up gift story",
      "records/accessions/6529NM.2026.007/public/gift-and-acquisition.md",
      { section: "collection" }
    );
    const kept = text(
      "A made-up purchase story",
      "records/accessions/6529NM.2026.004/public/community-funded-acquisition.md",
      { section: "collection" }
    );
    const ownPage = text(
      "A made-up story with its own page",
      "records/accessions/6529NM.2026.009/public/gift-and-acquisition.md",
      { section: "collection" }
    );
    const photographs = text(
      "Six photographs from Amazônia",
      "records/accessions/6529NM.2026.005/public/forest-water-and-community.md",
      { section: "collection" }
    );
    const sections = essaySections({
      essays: [essay("a-story", ownPage)],
      acquisitions: [
        acquisition("conflict", [narrative, works]),
        acquisition("assembly", [gift], [kept]),
        {
          ...acquisition("amazonia", [photographs]),
          title: "Amazônia: Forest, Water, and Community",
        } as CatalogueAcquisition,
      ],
      series: [],
    });
    expect(
      sections.collection.map(({ title, within }) => ({ title, within }))
    ).toEqual([
      { title: "Conflict at Its Edges", within: "Acquisition conflict" },
      {
        title: "Six photographs from Amazônia",
        within: "Amazônia: Forest, Water, and Community",
      },
    ]);
    expect(sections.guides).toEqual([]);
    expect(sections.research.more).toEqual([]);
  });
});

describe("isAcquisitionStory", () => {
  it("tells a story of how works came from an essay on them by its path", () => {
    for (const path of [
      "records/accessions/6529NM.2026.003/public/gift-and-acquisition.md",
      "records/accessions/6529NM.2026.004/public/community-funded-acquisition.md",
      "records/accessions/6529NM.2026.005/public/acquisition-narrative.md",
    ]) {
      expect(isAcquisitionStory(path)).toBe(true);
    }
    for (const path of [
      "records/accessions/6529NM.2026.001/public/casey-reas-collection-essay.md",
      "records/programs/6529NM-AP-01/public/curatorial-essay.md",
      null,
    ]) {
      expect(isAcquisitionStory(path)).toBe(false);
    }
  });
});

describe("withinUnlessNamed", () => {
  it("leaves out the page an essay's title already names", () => {
    for (const [title, page] of [
      ["Themes and Variations #210", "Themes and Variations #210"],
      [
        "The System in Seven States: Casey Reas in the 6529 Network Museum",
        "The System in Seven States",
      ],
      ["Notes on the Assembly Collection", "The Assembly Collection"],
      ["MAX PAIN #4188/7394 and its edition", "MAX PAIN #4188/7394"],
    ] as const) {
      expect(withinUnlessNamed(title, page)).toBeNull();
    }
  });

  it("keeps a page the title does not name", () => {
    expect(
      withinUnlessNamed("Access, Control, and Exit", "Keys and Gates")
    ).toBe("Keys and Gates");
    expect(
      withinUnlessNamed(
        "Six photographs from Amazônia",
        "Amazônia: Forest, Water, and Community"
      )
    ).toBe("Amazônia: Forest, Water, and Community");
  });

  it("follows the records' marks and written summaries once they are there", () => {
    const marked = text("Why the work came", "records/x/notes.md", {
      section: "collection",
      summary: "How the Museum came to hold the work.",
    });
    const markedGuide = text(
      "A guide kept with an acquisition",
      "records/accessions/1/public/curatorial-essay.md",
      { section: "guide" }
    );
    const ownPage = text(
      "Rights for artists",
      `${PRACTICE}/rights-for-artists.md`,
      {
        section: "collection",
      }
    );
    const sections = essaySections({
      essays: [essay("rights-for-artists", ownPage)],
      acquisitions: [acquisition("gift", [marked, markedGuide])],
      series: [],
    });
    expect(sections.collection.map((entry) => entry.title)).toEqual([
      "Rights for artists",
      "Why the work came",
    ]);
    expect(sections.collection[1]?.summary).toBe(
      "How the Museum came to hold the work."
    );
    expect(sections.guides).toEqual([]);
  });

  it("lists a series essay where the series page holds it", () => {
    const project = text("MAX PAIN AND FRENS", "records/x/max.md", {
      section: "collection",
    });
    const sections = essaySections({
      essays: [],
      acquisitions: [],
      series: [series("max-pain-and-frens", project)],
    });
    expect(sections.collection).toEqual([
      expect.objectContaining({
        href: "/museum/network/series/max-pain-and-frens#about",
        within: "Series max-pain-and-frens",
      }),
    ]);
  });

  it("lists each text once", () => {
    const curatorial = text(
      "An essay on two acquisitions",
      "records/programs/1/public/curatorial-essay.md"
    );
    const sections = essaySections({
      essays: [],
      acquisitions: [
        acquisition("a", [curatorial]),
        acquisition("b", [curatorial]),
      ],
      series: [],
    });
    expect(sections.collection).toHaveLength(1);
  });
});
