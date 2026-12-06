import {
  essaySectionOf,
  essaySections,
  studyTitle,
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
    });
    expect(sections.guides.map((entry) => entry.title)).toEqual([
      "Rights for artists",
      "Rights for collectors",
      "Rights in digital art",
      "The Collection in Museum Standards",
    ]);
    expect(sections.research.intro?.title).toBe("A field of practice");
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
