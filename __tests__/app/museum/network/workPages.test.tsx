import { renderToStaticMarkup } from "react-dom/server";
import type {
  Catalogue,
  CatalogueArtist,
  CatalogueSeries,
  CatalogueWork,
  RecordProof,
} from "@/lib/museum/catalogue/types";

jest.mock("next/server", () => ({
  connection: jest.fn(async () => undefined),
}));
jest.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));

// Imported after the mocks so the pages read the fake catalogue.
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import MuseumCollectionPage from "@/app/museum/network/collection/page";
import MuseumWorkPage, {
  generateMetadata as workMetadata,
} from "@/app/museum/network/works/[workId]/page";
import MuseumSeriesPage from "@/app/museum/network/series/[slug]/page";

const proof = (id: string): RecordProof =>
  ({
    subjectId: `0x${id.padStart(64, "0")}`,
    recordType: "PRV_ENTITY",
    kind: null,
    versionCount: 1,
    sequence: 1,
    releaseId: 2,
    digest: null,
    cid: null,
    transactionHash: null,
    blockNumber: null,
  }) as RecordProof;

const reasLink = { label: "Casey Reas", href: "/museum/network/artists/casey-reas" };
const centuryLink = { label: "CENTURY", href: "/museum/network/series/century" };
const giftLink = {
  label: "The System in Seven States",
  href: "/museum/network/acquisitions/the-system-in-seven-states",
};

const century31 = {
  id: "6529NM-W-0001",
  href: "/museum/network/works/6529NM-W-0001",
  title: "CENTURY #31",
  artists: [reasLink],
  date: "2021",
  medium: "On-chain generative software",
  edition: { size: 1000, number: 31 },
  objectNumber: "6529NM.2026.001.01",
  creditLine: "Gift of punk6529, 2026",
  copyright: "© Casey Reas",
  status: "inCollection",
  acquisition: giftLink,
  series: [centuryLink],
  decision: null,
  path: "gift",
  pathFact: { path: "gift", voters: 45, contributors: null },
  image: null,
  liveView: "https://generator.artblocks.io/1/0xa7d8/100000031",
  token: { caip19: "eip155:1/erc721:0xa7d8/100000031", href: "https://etherscan.io/nft/0xa7d8/100000031" },
  label: null,
  extendedEntry: {
    title: "CENTURY #31",
    markdown: "# Casey Reas, CENTURY #31, 2021\n\nA field of lines.[^1]\n\n[^1]: Seen on the generator.\n\n## Revision history\n\n- v1",
    kind: "catalogue_entry",
    published: null,
    proof: proof("e"),
  },
  technicalNotes: [],
  rights: { status: "licensed", licence: "CC BY-NC 4.0" },
  records: [
    {
      label: "Condition report",
      date: "2026-08-02",
      proof: proof("c"),
      text: {
        title: "Condition review",
        markdown: "# Condition review\n\nStable.",
        kind: null,
        published: null,
        proof: proof("d"),
      },
    },
  ],
  proof: proof("1"),
} as unknown as CatalogueWork;

const keyWork = {
  ...century31,
  id: "6529NM-W-0008",
  href: "/museum/network/works/6529NM-W-0008",
  title: "Take the Key!",
  artists: [{ label: "GulYildiz", href: "/museum/network/artists/gulyildiz" }],
  date: null,
  medium: "Photograph",
  edition: null,
  objectNumber: null,
  creditLine: null,
  copyright: null,
  status: "coming",
  acquisition: { label: "Keys and Gates", href: "/museum/network/acquisitions/keys-and-gates" },
  series: [],
  pathFact: null,
  liveView: null,
  token: null,
  extendedEntry: null,
  rights: null,
  records: [],
} as unknown as CatalogueWork;

const reas = {
  slug: "casey-reas",
  href: reasLink.href,
  name: "Casey Reas",
  isOrganization: false,
  nationalityAndDates: "American, born 1972",
} as unknown as CatalogueArtist;

const century = {
  slug: "century",
  href: centuryLink.href,
  title: "CENTURY",
  artists: [reasLink],
  essay: null,
  works: [century31],
  proof: proof("5"),
} as unknown as CatalogueSeries;

const catalogue = {
  source: {
    source: "fixture",
    chainId: 11155111,
    registryAddress: null,
    blockNumber: null,
    blockTimestamp: null,
    records: 2,
    verified: 2,
    releases: 1,
    loadedAt: "2026-11-29T00:00:00Z",
  },
  works: [century31, keyWork],
  artists: [reas],
  series: [century],
  workById: (id: string) =>
    [century31, keyWork].find((item) => item.id === id) ?? null,
  artistBySlug: (slug: string) => (slug === "casey-reas" ? reas : null),
  organizationBySlug: () => null,
  seriesBySlug: (slug: string) => (slug === "century" ? century : null),
} as unknown as Catalogue;

beforeEach(() => {
  jest.mocked(getCatalogue).mockResolvedValue({ status: "ready", catalogue });
});

describe("Work page", () => {
  it("shows the work's tombstone, texts, links and record", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0001" }),
      })
    );
    expect(html).toContain("CENTURY #31</h1>, 2021");
    expect(html).toContain(">Casey Reas</a> (American, born 1972)");
    expect(html).toContain("Edition of 1,000; this work is number 31");
    expect(html).toContain("Object number 6529NM.2026.001.01");
    expect(html).toContain("© Casey Reas");
    expect(html).toContain('sandbox="allow-scripts"');
    expect(html).toContain("Generator page");
    expect(html).toContain("About the work");
    expect(html).toContain("A field of lines.");
    expect(html).not.toContain("Revision history");
    expect(html).not.toContain(">Label<");
    expect(html).toContain("Licensed under CC BY-NC 4.0");
    expect(html).toContain("Condition review, 2 August 2026");
    expect(html).toContain('"@type":"VisualArtwork"');
  });

  it("leaves out what the records do not give", async () => {
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0008" }),
      })
    );
    expect(html).toContain("Take the Key!</h1>");
    expect(html).not.toContain("About the work");
    expect(html).not.toContain("Object number");
    expect(html).not.toContain("Live view");
    expect(html).not.toContain("Rights");
  });

  it("answers an unknown work with not found, and titles a known one", async () => {
    await expect(
      MuseumWorkPage({ params: Promise.resolve({ workId: "nope" }) })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    const metadata = await workMetadata({
      params: Promise.resolve({ workId: "6529NM-W-0001" }),
    });
    expect(String(metadata.title)).toContain("CENTURY #31, Casey Reas");
  });

  it("offers a retry when the registry cannot be read", async () => {
    jest
      .mocked(getCatalogue)
      .mockResolvedValue({ status: "unavailable", errorCode: "rpc" });
    const html = renderToStaticMarkup(
      await MuseumWorkPage({
        params: Promise.resolve({ workId: "6529NM-W-0001" }),
      })
    );
    expect(html).toContain("Try again");
  });
});

describe("Collection and Series pages", () => {
  it("lists every work with its count and the filters the works support", async () => {
    const html = renderToStaticMarkup(
      await MuseumCollectionPage({ searchParams: Promise.resolve({}) })
    );
    expect(html).toContain(">Collection</h1>");
    expect(html).toContain("2 works");
    expect(html).toContain("All artists");
    expect(html).toContain("Only works coming to the Collection");
    expect(html).not.toContain("All series");
  });

  it("filters by the address", async () => {
    const html = renderToStaticMarkup(
      await MuseumCollectionPage({
        searchParams: Promise.resolve({ coming: "1" }),
      })
    );
    expect(html).toContain("1 of 2 works");
    expect(html).toContain("Take the Key!");
    expect(html).not.toContain("CENTURY #31");
  });

  it("shows a series with its works and record", async () => {
    const html = renderToStaticMarkup(
      await MuseumSeriesPage({ params: Promise.resolve({ slug: "century" }) })
    );
    expect(html).toContain(">CENTURY</h1>");
    expect(html).toContain("Works in the Collection");
    expect(html).toContain('"@type":"Collection"');
    expect(html).not.toContain("About the series");
  });
});
