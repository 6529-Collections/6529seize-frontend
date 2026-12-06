import { render, screen, within } from "@testing-library/react";
import AboutTextPage, {
  generateMetadata,
} from "@/app/museum/network/about/[slug]/page";
import MuseumAboutPage from "@/app/museum/network/about/page";
import MuseumStandardsPage from "@/app/museum/network/about/standards/page";
import {
  aboutTextDescription,
  howTheMuseumWorks,
  standardLinks,
} from "@/app/museum/network/about/aboutTexts";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueAboutText,
} from "@/lib/museum/catalogue/types";

jest.mock("next/server", () => ({ connection: jest.fn(async () => {}) }));
jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));

const proof = {
  subjectId: "0x01",
  recordType: "PRV_DOCUMENT",
  kind: "report",
  versionCount: 1,
  sequence: 1,
  releaseId: null,
  digest: null,
  cid: null,
  transactionHash: null,
  blockNumber: null,
};

function aboutText(
  slug: string,
  title: string,
  documentClass: CatalogueAboutText["documentClass"]
): CatalogueAboutText {
  return {
    slug,
    href: `/museum/network/about/${slug}`,
    title,
    documentClass,
    text: {
      title,
      markdown: `# ${title}\n\nThe Museum keeps every record on chain. More follows.\n\n## Scope\n\nThe scope.`,
      kind: "report",
      published: "2026-11-29T14:00:00Z",
      path: `docs/${slug}.md`,
      proof,
    },
    proof,
  } as CatalogueAboutText;
}

const aboutTexts = [
  aboutText("open-museum", "The Open Museum", "institutionalStatement"),
  aboutText("bagit", "BagIt", "museumStandard"),
  aboutText(
    "founding-and-operating-principles",
    "Founding and Operating Principles",
    "foundingNote"
  ),
  aboutText("caip-19", "CAIP-19", "museumStandard"),
];

function catalogue(texts: readonly CatalogueAboutText[]): Catalogue {
  return {
    source: {
      source: "fixture",
      chainId: 11155111,
      registryAddress: null,
      blockNumber: null,
      blockTimestamp: null,
      records: 4,
      verified: 4,
      releases: 3,
      loadedAt: "2026-11-29T00:00:00Z",
      custodyAccount: null,
    },
    counts: {
      works: 0,
      worksInCollection: 0,
      worksComing: 0,
      artists: 0,
      acquisitions: 0,
      decisions: 0,
      texts: 4,
      records: 4,
    },
    artists: [],
    acquisitions: [],
    policies: [],
    aboutTexts: texts,
    aboutTextBySlug: (slug: string) =>
      texts.find((item) => item.slug === slug) ?? null,
    hrefForPath: () => null,
    hrefForSourceFile: () => null,
  } as unknown as Catalogue;
}

function ready(texts: readonly CatalogueAboutText[] = aboutTexts) {
  jest
    .mocked(getCatalogue)
    .mockResolvedValue({ status: "ready", catalogue: catalogue(texts) });
}

beforeEach(() => ready());

describe("About texts", () => {
  it("gives one line per kind of text, the standards on a page of their own", () => {
    expect(
      howTheMuseumWorks({ aboutTexts, policies: [] }).map((group) => [
        group.key,
        group.links.map((link) => link.href),
      ])
    ).toEqual([
      [
        "foundingNote",
        ["/museum/network/about/founding-and-operating-principles"],
      ],
      ["statements", ["/museum/network/about/open-museum"]],
      ["standards", ["/museum/network/about/standards"]],
    ]);
    expect(standardLinks(aboutTexts).map((link) => link.label)).toEqual([
      "BagIt",
      "CAIP-19",
    ]);
    expect(howTheMuseumWorks({ aboutTexts: [], policies: [] })).toEqual([]);
  });

  it("describes a text from its opening, in at most 160 characters", () => {
    const description = aboutTextDescription(aboutTexts[0]!);
    expect(description).toBe(
      "The Open Museum, published by the 6529 Network Museum. The Museum keeps every record on chain."
    );
    expect(description.length).toBeLessThanOrEqual(160);
  });
});

describe("About text page", () => {
  it("shows the text under About, with its contents and its record", async () => {
    render(
      await AboutTextPage({ params: Promise.resolve({ slug: "open-museum" }) })
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "The Open Museum" })
    ).toBeInTheDocument();
    const trail = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(
      within(trail)
        .getAllByRole("link")
        .map((link) => link.textContent)
    ).toEqual(["6529 Network Museum", "About"]);
    expect(trail).toHaveTextContent("The Open Museum");
    expect(
      screen.getByText("The Museum keeps every record on chain. More follows.")
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Scope" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Record" })).toBeInTheDocument();
    expect(screen.queryByText("Essay")).toBeNull();
  });

  it("titles the page by the text, with its own address", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "bagit" }),
    });
    expect(String(metadata.title)).toContain("BagIt");
    expect(metadata.description).toContain(
      "BagIt, published by the 6529 Network Museum. The Museum keeps every record on chain."
    );
    expect(metadata.alternates?.canonical).toContain(
      "/museum/network/about/bagit"
    );
  });

  it("answers an unknown text with not found", async () => {
    await expect(
      AboutTextPage({ params: Promise.resolve({ slug: "missing" }) })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("says the registry could not be read, and keeps the page out of search", async () => {
    jest
      .mocked(getCatalogue)
      .mockResolvedValue({ status: "unavailable", errorCode: "rpc" });
    render(
      await AboutTextPage({ params: Promise.resolve({ slug: "open-museum" }) })
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Try again");
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "open-museum" }),
    });
    expect(metadata.robots).toMatchObject({ index: false });
  });
});

describe("About page", () => {
  it("opens on the idea, then the invitation, then the practical layer", async () => {
    render(await MuseumAboutPage());
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "The museum of the network",
      })
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
    ).toEqual([
      "Art of the network",
      "The museum of the network",
      "Chosen by the network",
      "Paid for by the network",
      "Held for the network, forever",
      "Kept on the network",
      "Any front door",
      "The Collection today",
      "How works come in",
      "Take part",
      "Using the images",
      "Check it yourself",
      "How the Museum works",
      "Corrections and contact",
    ]);
    const quote = screen.getByText(/most democratic one/u).closest("figure");
    expect(quote).toHaveTextContent("punk6529");
    expect(
      screen.getByText(
        "0 works in the Collection and 0 coming, by 0 artists, from 0 acquisitions and 0 decisions."
      )
    ).toBeInTheDocument();
  });

  it("links each kind of text under How the Museum works", async () => {
    render(await MuseumAboutPage());
    const heading = screen.getByRole("heading", {
      level: 2,
      name: "How the Museum works",
    });
    const section = heading.closest("section") as HTMLElement;
    expect(
      within(section)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"))
    ).toEqual([
      "/museum/network/about/founding-and-operating-principles",
      "/museum/network/about/open-museum",
      "/museum/network/about/standards",
    ]);
    expect(section).toHaveTextContent("Founding note.");
    expect(section).toHaveTextContent("Standards.");
  });

  it("says the signers could not be read when the records name no Safe", async () => {
    render(await MuseumAboutPage());
    expect(
      screen.getByText("The signers could not be read from Ethereum.")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      "/museum/network/about"
    );
  });

  it("leaves the section out when the records file no text under About", async () => {
    ready([]);
    render(await MuseumAboutPage());
    expect(
      screen.queryByRole("heading", { name: "How the Museum works" })
    ).toBeNull();
    expect(
      screen.getByRole("heading", { level: 2, name: "Corrections and contact" })
    ).toBeInTheDocument();
  });
});

describe("Standards page", () => {
  it("lists the standards A to Z under About", async () => {
    render(await MuseumStandardsPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Standards" })
    ).toBeInTheDocument();
    const trail = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(trail).toHaveTextContent("About");
    expect(
      screen
        .getAllByRole("link")
        .filter((link) => link.closest("nav") === null)
        .map((link) => link.getAttribute("href"))
    ).toEqual(["/museum/network/about/bagit", "/museum/network/about/caip-19"]);
  });
});
