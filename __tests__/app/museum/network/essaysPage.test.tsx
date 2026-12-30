import { act, render, screen, within } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import EssaysPage from "@/app/museum/network/essays/page";
import { MuseumLanguage } from "@/components/museum/catalogue/MuseumLanguage";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueEssay,
  CatalogueText,
} from "@/lib/museum/catalogue/types";

jest.mock("next/server", () => ({ connection: jest.fn(async () => {}) }));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));

const PRACTICE = "records/institutional-practice";
const CONFLICT = "records/proposed-gifts/6529NM-PG-2026-001/public/scholarship";
let subjects = 0;

function text(
  title: string,
  path: string,
  essaySection: "collection" | null = null
): CatalogueText {
  subjects += 1;
  return {
    title,
    markdown: `# ${title}\n\nThe first sentence of ${title}.`,
    kind: null,
    // Every study's record gives the same date; the list shows none.
    published: "2026-08-04",
    path,
    essaySection,
    summary: null,
    proof: { subjectId: `0x${subjects}`, versionCount: 1 },
  } as unknown as CatalogueText;
}

function essay(
  slug: string,
  title: string,
  path: string,
  essaySection: "collection" | null = null
): CatalogueEssay {
  const body = text(title, path, essaySection);
  return {
    slug,
    href: `/museum/network/essays/${slug}`,
    title,
    text: body,
    about: [],
    proof: body.proof,
  };
}

function catalogue(): Catalogue {
  const conflict = {
    slug: "conflict-at-its-edges",
    href: "/museum/network/acquisitions/conflict-at-its-edges",
    title: "Conflict at Its Edges",
    texts: [
      text(
        "Acquisition narrative: A made-up gift",
        `${CONFLICT}/essays/acquisition-narrative.md`
      ),
      text(
        "Conflict at Its Edges",
        `${CONFLICT}/essays/conflict-at-its-edges.md`
      ),
    ],
    records: [],
  } as unknown as CatalogueAcquisition;
  return {
    essays: [
      // A story with a page of its own, marked for the Collection's essays.
      essay(
        "gift-and-acquisition",
        "A made-up gift story",
        "records/accessions/6529NM.2026.009/public/gift-and-acquisition.md",
        "collection"
      ),
      essay("tate", "Tate", `${PRACTICE}/profiles/tate.md`),
      essay("acmi", "ACMI", `${PRACTICE}/profiles/acmi.md`),
      essay(
        "a-field-of-practice",
        "A field of practice",
        `${PRACTICE}/a-field-of-practice.md`
      ),
      essay(
        "adjacent-chain-native-practice",
        "Adjacent practice",
        `${PRACTICE}/adjacent-chain-native-practice.md`
      ),
      essay(
        "rights-for-artists",
        "Rights for artists",
        `${PRACTICE}/rights-for-artists.md`
      ),
    ],
    acquisitions: [conflict],
    series: [],
  } as unknown as Catalogue;
}

beforeEach(() => {
  jest
    .mocked(getCatalogue)
    .mockResolvedValue({ status: "ready", catalogue: catalogue() });
});

describe("essays index", () => {
  it("translates the study prefix and preserves institution names and original titles", async () => {
    await loadLocaleMessages("de-DE");
    render(
      <MuseumLanguage className="museum">{await EssaysPage()}</MuseumLanguage>
    );
    const study = screen.getByRole("link", { name: "Study: ACMI" });
    try {
      act(() => saveLanguagePreference("de-DE"));
      expect(study).toHaveAccessibleName("Studie: ACMI");
      expect(study.closest("[lang]")).toHaveAttribute("lang", "de-DE");
      expect(study).toHaveAttribute("href", "/museum/network/essays/acmi");
      expect(screen.getByText("The first sentence of ACMI.")).toHaveAttribute(
        "lang",
        "en-US"
      );
      const essay = screen.getByRole("link", { name: "Adjacent practice" });
      expect(essay).toBeVisible();
      expect(essay).toHaveAttribute("lang", "en-US");
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("links each section from under the title", async () => {
    render(await EssaysPage());
    const contents = screen.getByRole("navigation", { name: "Contents" });
    const links = within(contents).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Essays on the Collection",
      "Guides",
      "Research",
    ]);
    for (const link of links) {
      const id = link.getAttribute("href")?.slice(1) ?? "";
      expect(document.getElementById(id)?.tagName).toBe("H2");
    }
  });

  it("keeps the research essays in view and only the studies behind the control", async () => {
    render(await EssaysPage());
    const control = screen.getByText("Show the 2 studies");
    const details = control.closest("details") as HTMLElement;
    expect(details.querySelector("summary")).toHaveTextContent(
      "Hide the 2 studies"
    );
    expect(
      within(details)
        .getAllByRole("link")
        .map((link) => link.textContent)
    ).toEqual(["Study: ACMI", "Study: Tate"]);
    for (const name of ["A field of practice", "Adjacent practice"]) {
      expect(details.contains(screen.getByRole("link", { name }))).toBe(false);
    }
  });

  it("lists essays only, with no kind of text and no dates", async () => {
    render(await EssaysPage());
    const collection = screen
      .getByRole("heading", { level: 2, name: "Essays on the Collection" })
      .closest("section") as HTMLElement;
    expect(collection).toHaveTextContent(
      "Essays on works in the Collection or coming to it."
    );
    const rows = within(collection).getAllByRole("listitem");
    // The acquisition narrative and the story with its own page are not
    // essays: their acquisition pages tell them.
    expect(
      rows.map((row) => [
        within(row).getByRole("link").textContent,
        within(row).getByRole("link").getAttribute("href"),
      ])
    ).toEqual([
      [
        "Conflict at Its Edges",
        "/museum/network/acquisitions/conflict-at-its-edges#text-2",
      ],
    ]);
    expect(screen.queryByText(/made-up gift/u)).toBeNull();
    expect(screen.queryByText("Acquisition story")).toBeNull();
    expect(screen.queryByText("Essay")).toBeNull();
    expect(screen.queryByText(/4 August 2026/u)).toBeNull();
    expect(screen.queryByText(/Part of/u)).toBeNull();
  });
});
