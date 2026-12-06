import {
  essayKindOf,
  essaySectionOf,
  essaySections,
  studyTitle,
  withinUnlessNamed,
} from "@/app/museum/network/essays/essayList";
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

describe("studyTitle", () => {
  it("names the institution before the dash", () => {
    expect(studyTitle("ACMI — Collecting and Preserving Screen Culture")).toBe(
      "Study: ACMI"
    );
    expect(studyTitle("Tate")).toBe("Study: Tate");
    expect(studyTitle("ZKM | Center for Art and Media")).toBe(
      "Study: ZKM | Center for Art and Media"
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
      "The purchase of Chromie Squiggle #6529",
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

    expect(sections.collection.map((entry) => entry.href)).toEqual([
      "/museum/network/acquisitions/keys-and-gates#text-2",
      "/museum/network/acquisitions/squiggle#record-3",
    ]);
    expect(sections.collection[0]).toMatchObject({
      title: "Access, Control, and Exit",
      within: "Acquisition keys-and-gates",
      summary: "The first sentence of Access, Control, and Exit.",
      kind: "essay",
    });
    expect(sections.collection[1]?.kind).toBe("acquisition");
    // No entry carries a date.
    for (const entry of [
      ...sections.collection,
      ...sections.guides,
      ...sections.research.studies,
      ...sections.research.more,
    ]) {
      expect(entry).not.toHaveProperty("published");
    }
    expect(sections.guides.every((entry) => entry.kind === null)).toBe(true);
    expect(sections.guides.map((entry) => entry.title)).toEqual([
      "Rights for artists",
      "Rights for collectors",
      "Rights in digital art",
      "The Collection in Museum Standards",
    ]);
    expect(sections.research.intro?.title).toBe("A field of practice");
    // The studies, and only the studies, are what the disclosure counts.
    expect(sections.research.studies.map((entry) => entry.title)).toEqual([
      "Study: ACMI",
      "Study: Tate",
    ]);
    expect(sections.research.studies[0]?.href).toBe(
      "/museum/network/essays/acmi"
    );
    expect(sections.research.more.map((entry) => entry.title)).toEqual([
      "Adjacent practice",
    ]);
  });

  it("says each Collection text's kind and drops a title's own document label", () => {
    const narrative = text(
      "Acquisition narrative: Conflict at Its Edges",
      "records/proposed-gifts/6529NM-PG-2026-001/public/scholarship/essays/acquisition-narrative.md"
    );
    const works = text(
      "Conflict at Its Edges",
      "records/proposed-gifts/6529NM-PG-2026-001/public/scholarship/essays/conflict-at-its-edges.md"
    );
    const gift = text(
      "A Gift of the Assembly Collection",
      "records/accessions/6529NM.2026.007/public/gift-and-acquisition.md"
    );
    const photographs = text(
      "Six photographs from Amazônia",
      "records/accessions/6529NM.2026.005/public/forest-water-and-community.md",
      { section: "collection" }
    );
    const conflict = {
      ...acquisition("conflict", [narrative, works]),
      title: "Conflict at Its Edges",
    } as CatalogueAcquisition;
    const assembly = {
      ...acquisition("assembly", [gift]),
      title: "The Assembly Collection",
    } as CatalogueAcquisition;
    const amazonia = {
      ...acquisition("amazonia", [photographs]),
      title: "Amazônia: Forest, Water, and Community",
    } as CatalogueAcquisition;
    const sections = essaySections({
      essays: [],
      acquisitions: [conflict, assembly, amazonia],
      series: [],
    });
    expect(
      sections.collection.map(({ title, kind, within }) => ({
        title,
        kind,
        within,
      }))
    ).toEqual([
      // A to Z by title; two of one title keep their order.
      {
        title: "A Gift of the Assembly Collection",
        kind: "acquisition",
        within: null,
      },
      { title: "Conflict at Its Edges", kind: "acquisition", within: null },
      { title: "Conflict at Its Edges", kind: "essay", within: null },
      {
        title: "Six photographs from Amazônia",
        kind: "essay",
        within: "Amazônia: Forest, Water, and Community",
      },
    ]);
  });
});

describe("essayKindOf", () => {
  it("tells an acquisition story from an essay on the works by its path", () => {
    for (const path of [
      "records/accessions/6529NM.2026.003/public/gift-and-acquisition.md",
      "records/accessions/6529NM.2026.004/public/community-funded-acquisition.md",
      "records/accessions/6529NM.2026.005/public/acquisition-narrative.md",
    ]) {
      expect(essayKindOf(path)).toBe("acquisition");
    }
    for (const path of [
      "records/accessions/6529NM.2026.001/public/casey-reas-collection-essay.md",
      "records/programs/6529NM-AP-01/public/curatorial-essay.md",
      null,
    ]) {
      expect(essayKindOf(path)).toBe("essay");
    }
  });
});

describe("withinUnlessNamed", () => {
  it("leaves out the page an essay's title already names", () => {
    for (const [title, page] of [
      [
        "A Gift of Themes and Variations #210",
        "A Gift of Themes and Variations #210",
      ],
      [
        "The System in Seven States: Casey Reas in the 6529 Network Museum",
        "The System in Seven States",
      ],
      ["A Gift of the Assembly Collection", "The Assembly Collection"],
      [
        "MAX PAIN #4188/7394: A Community-Funded Acquisition",
        "A Community-Funded Acquisition of MAX PAIN #4188/7394",
      ],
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
        "A gift of six Amazônia photographs",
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
    const narrative = text(
      "Acquisition narrative",
      "records/proposed-gifts/1/public/scholarship/essays/acquisition-narrative.md"
    );
    const sections = essaySections({
      essays: [],
      acquisitions: [
        acquisition("a", [narrative]),
        acquisition("b", [narrative]),
      ],
      series: [],
    });
    expect(sections.collection).toHaveLength(1);
  });
});
