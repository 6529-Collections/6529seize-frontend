import { render, screen, within } from "@testing-library/react";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueText,
  RecordProof,
} from "@/lib/museum/catalogue/types";

jest.mock("next/server", () => ({
  connection: jest.fn(async () => undefined),
}));
jest.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));

// Imported after the mocks so the page reads the fake catalogue.
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import MuseumAcquisitionPage from "@/app/museum/network/acquisitions/[slug]/page";

const proof = (id: string): RecordProof =>
  ({
    subjectId: `0x${id.padStart(64, "0")}`,
    recordType: "PRV_DOCUMENT",
    kind: null,
    versionCount: 1,
    version: 1,
    sequence: 1,
    releaseId: 3,
    digest: null,
    cid: null,
    transactionHash: null,
    blockNumber: null,
  }) as RecordProof;

function text(id: string, path: string, markdown: string): CatalogueText {
  return {
    title: /^# (.+)$/mu.exec(markdown)?.[1] ?? id,
    markdown,
    kind: null,
    published: null,
    path,
    essaySection: null,
    summary: null,
    proof: proof(id),
  };
}

const LOT = "records/accessions/6529NM.2026.009/public";

/** A made-up gift whose story is kept as a text with its own title and a note. */
const story = text(
  "a",
  `${LOT}/gift-and-acquisition.md`,
  "# A Gift of Made-up Works\n\nThe donor gave the works to the Museum.[^1]\n\n[^1]: The deed of gift records it.\n"
);
const chronology = text(
  "b",
  `${LOT}/source-chronology.md`,
  "# Source and chronology\n\nWhere the works were before.\n"
);

const acquisition = {
  slug: "made-up-works",
  href: "/museum/network/acquisitions/made-up-works",
  title: "Made-up Works",
  accessionNumber: "6529NM.2026.009",
  status: "inCollection",
  path: "gift",
  source: null,
  decisions: [],
  steps: [],
  funding: null,
  works: [],
  artists: [],
  texts: [chronology],
  stories: [story],
  statements: [],
  records: [],
  date: "2026-11-29",
  proof: proof("1"),
} as unknown as CatalogueAcquisition;

const catalogue = {
  source: {
    source: "fixture",
    chainId: 11155111,
    registryAddress: null,
    blockNumber: null,
    blockHash: null,
    blockTimestamp: null,
    records: 3,
    verified: 3,
    releases: 1,
    openReleases: [],
    loadedAt: "2026-11-29T00:00:00Z",
    custodyAccount: null,
  },
  acquisitions: [acquisition],
  decisions: [],
  acquisitionBySlug: (slug: string) =>
    slug === acquisition.slug ? acquisition : null,
  standardsFor: () => null,
} as unknown as Catalogue;

beforeEach(() => {
  jest.mocked(getCatalogue).mockResolvedValue({ status: "ready", catalogue });
});

async function renderPage() {
  render(
    await MuseumAcquisitionPage({
      params: Promise.resolve({ slug: acquisition.slug }),
    })
  );
}

describe("Acquisition page", () => {
  it("tells how the works came in a section of its own, which a link can open", async () => {
    await renderPage();
    const heading = screen.getByRole("heading", {
      level: 2,
      name: "How it came to the Museum",
    });
    expect(heading).toHaveAttribute("id", "how-it-came");
    const section = heading.closest("section") as HTMLElement;
    expect(section).toHaveAttribute("aria-labelledby", "how-it-came");
    expect(
      within(section).getByText(/The donor gave the works to the Museum\./u)
    ).toBeInTheDocument();
  });

  it("shows no title of the story's own: the page's title is the only H1", async () => {
    await renderPage();
    expect(
      screen
        .getAllByRole("heading", { level: 1 })
        .map((item) => item.textContent)
    ).toEqual(["Made-up Works"]);
    expect(screen.queryByText(/A Gift of Made-up Works/u)).toBeNull();
    // Not shown again as a text of the page.
    expect(document.getElementById("text-2")).toBeNull();
  });

  it("keeps the story's notes, numbered where the text places them", async () => {
    await renderPage();
    const section = screen
      .getByRole("heading", { level: 2, name: "How it came to the Museum" })
      .closest("section") as HTMLElement;
    const note = document.getElementById("note-how-it-came-1-1");
    expect(note).not.toBeNull();
    expect(section.contains(note)).toBe(true);
    expect(note).toHaveTextContent("The deed of gift records it.");
    expect(
      section.querySelector('a[href="#note-how-it-came-1-1"]')
    ).not.toBeNull();
  });

  it("shows the page's other texts under their own titles, and the story's record under the section's name", async () => {
    await renderPage();
    expect(
      screen.getByRole("heading", { level: 2, name: "Source and chronology" })
    ).toHaveAttribute("id", "text-1");
    const record = screen
      .getByRole("heading", { level: 2, name: "Record" })
      .closest("section") as HTMLElement;
    expect(
      within(record)
        .getAllByRole("heading", { level: 3 })
        .map((item) => item.textContent)
    ).toEqual(["How it came to the Museum", "Source and chronology"]);
  });

  it("has no story section when the records keep no story", async () => {
    jest.mocked(getCatalogue).mockResolvedValue({
      status: "ready",
      catalogue: {
        ...catalogue,
        acquisitionBySlug: () => ({ ...acquisition, stories: [] }),
      } as unknown as Catalogue,
    });
    await renderPage();
    expect(document.getElementById("how-it-came")).toBeNull();
    expect(screen.queryByText("How it came to the Museum")).toBeNull();
  });
});
