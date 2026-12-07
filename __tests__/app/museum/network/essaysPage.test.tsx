import { render, screen, within } from "@testing-library/react";
import EssaysPage from "@/app/museum/network/essays/page";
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

function text(title: string, path: string): CatalogueText {
  subjects += 1;
  return {
    title,
    markdown: `# ${title}\n\nThe first sentence of ${title}.`,
    kind: null,
    // Every study's record gives the same date; the list shows none.
    published: "2026-08-04",
    path,
    essaySection: null,
    summary: null,
    proof: { subjectId: `0x${subjects}`, versionCount: 1 },
  } as unknown as CatalogueText;
}

function essay(slug: string, title: string, path: string): CatalogueEssay {
  const body = text(title, path);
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
        "Acquisition narrative: Conflict at Its Edges",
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

  it("says each Collection text's kind and shows no dates", async () => {
    render(await EssaysPage());
    const collection = screen
      .getByRole("heading", { level: 2, name: "Essays on the Collection" })
      .closest("section") as HTMLElement;
    const rows = within(collection).getAllByRole("listitem");
    expect(
      rows.map((row) => [
        within(row).getByRole("link").textContent,
        row.querySelector("p")?.textContent,
      ])
    ).toEqual([
      ["Conflict at Its Edges", "Acquisition story"],
      ["Conflict at Its Edges", "Essay"],
    ]);
    expect(screen.queryByText(/4 August 2026/u)).toBeNull();
    expect(screen.queryByText(/Part of/u)).toBeNull();
  });
});
