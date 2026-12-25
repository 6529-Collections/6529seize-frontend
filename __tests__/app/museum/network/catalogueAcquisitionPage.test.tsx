import { act, render, screen, within } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import MuseumAcquisitionPage from "@/app/museum/network/acquisitions/[slug]/page";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueSignedStatement,
  CatalogueSource,
  RecordProof,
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
// The signed text and its check are SignedStatement's own tests; here only
// the section's title is.
jest.mock("@/components/museum/catalogue/SignedStatement", () => ({
  SignedStatement: () => null,
}));

const source: CatalogueSource = {
  source: "fixture",
  chainId: 11155111,
  registryAddress: null,
  blockNumber: null,
  blockHash: null,
  blockTimestamp: null,
  records: 600,
  verified: 600,
  releases: 3,
  openReleases: [],
  loadedAt: "2026-12-06T00:00:00.000Z",
  custodyAccount: null,
};

const proof = {
  subjectId: `0x${"01".repeat(32)}`,
  recordType: "PRV_ENTITY",
  kind: null,
  versionCount: 1,
  version: 1,
  sequence: 1,
  releaseId: 3,
  digest: null,
  cid: null,
  transactionHash: null,
  blockNumber: null,
} as RecordProof;

function acquisition(
  slug: string,
  overrides: Partial<CatalogueAcquisition>
): CatalogueAcquisition {
  return {
    slug,
    href: `/museum/network/acquisitions/${slug}`,
    title: `Acquisition ${slug}`,
    accessionNumber: null,
    status: null,
    path: null,
    source: null,
    decisions: [],
    steps: [],
    funding: null,
    works: [],
    artists: [],
    texts: [],
    stories: [],
    statements: [],
    records: [],
    date: null,
    entry: null,
    proof,
    ...overrides,
  };
}

function statement(
  title: string,
  instrument: string
): CatalogueSignedStatement {
  return {
    title,
    instrument,
    message: "I give these works to the 6529 Network Museum.",
    signature: `0x${"11".repeat(65)}`,
    scheme: "eip191",
    signer: `0x${"d0".repeat(20)}`,
    signerNames: [],
    signedOn: null,
    publishedAt: [],
    lots: [],
    proof,
  };
}

/** Funding without any fact, for an acquisition to add its own to. */
const NO_FUNDING = {
  contributors: null,
  totalWei: null,
  priceWei: null,
  funders: [],
  fundedWei: null,
  memeCard: null,
} as const;

const ACQUISITIONS = [
  // Lot 6529NM.2026.006, Chromie Squiggle #6529, with the registry's
  // amounts: 2.513665 ETH of Meme Card proceeds, a donor's 0.5 ETH from an
  // account with no page, and a 3.01 ETH price. "Partner" is made up: a
  // funder with a page and no recorded amount.
  acquisition("chromie-squiggle-6529", {
    accessionNumber: "6529NM.2026.006",
    path: "memeCardFunding",
    funding: {
      ...NO_FUNDING,
      totalWei: "2513665000000000000",
      priceWei: "3010000000000000000",
      funders: [
        { label: "Donor", href: null, amountWei: "500000000000000000" },
        {
          label: "Partner",
          href: "/museum/network/organizations/partner",
          amountWei: null,
        },
      ],
      fundedWei: "3013665000000000000",
    },
  }),
  acquisition("open-call", {
    path: "openCall",
    funding: { ...NO_FUNDING, priceWei: "123456000000000000" },
  }),
  acquisition("deed", {
    statements: [statement("Transfer of title", "deed_of_gift")],
  }),
  acquisition("donor-statement", {
    statements: [
      statement("Donor, Deed of gift reference", "signed_statement"),
    ],
  }),
];

function catalogue(): Catalogue {
  return {
    source,
    decisions: [],
    acquisitions: ACQUISITIONS,
    acquisitionBySlug: (slug: string) =>
      ACQUISITIONS.find((item) => item.slug === slug) ?? null,
    standardsFor: () => null,
  } as unknown as Catalogue;
}

beforeEach(() => {
  jest
    .mocked(getCatalogue)
    .mockResolvedValue({ status: "ready", catalogue: catalogue() });
});

async function renderPage(slug: string) {
  render(await MuseumAcquisitionPage({ params: Promise.resolve({ slug }) }));
}

/** The Funding section's rows, as label and value, in order. */
function fundingRows(): [string, string][] {
  const funding = screen.getByRole("region", { name: "Funding" });
  return [...funding.querySelectorAll("dt")].map((term) => [
    term.textContent ?? "",
    term.nextElementSibling?.textContent ?? "",
  ]);
}

describe("acquisition page: Funding", () => {
  it("distinguishes the funding source from the acquired work in German", async () => {
    await loadLocaleMessages("de-DE");
    await renderPage("chromie-squiggle-6529");
    expect(screen.getByText("Meme Card purchase")).toBeVisible();
    try {
      act(() => saveLanguagePreference("de-DE"));
      expect(screen.getByText("Erwerbsmethode")).toBeVisible();
      expect(
        screen.queryByText("Kauf einer Meme Card")
      ).not.toBeInTheDocument();
      // The method and the funding breakdown must agree.
      expect(screen.getAllByText("Erlöse aus Meme Cards")).toHaveLength(2);
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("lists every funder, a page or not, then the total, then the price, in full", async () => {
    await renderPage("chromie-squiggle-6529");
    expect(fundingRows()).toEqual([
      ["Meme Card proceeds", "2.513665 ETH"],
      ["Funders", "Donor (0.5 ETH), Partner"],
      ["Total funding", "3.013665 ETH"],
      ["Price", "3.01 ETH"],
    ]);
    const funding = screen.getByRole("region", { name: "Funding" });
    // The donor has no page, so its name is text, not a link.
    expect(within(funding).queryByRole("link", { name: "Donor" })).toBeNull();
    expect(
      within(funding).getByRole("link", { name: "Partner" })
    ).toHaveAttribute("href", "/museum/network/organizations/partner");
  });

  it("gives what the artists were paid in full, as the other funding rows are", async () => {
    await renderPage("open-call");
    // Rounded to four places this would read 0.1235 ETH.
    expect(fundingRows()).toEqual([["Paid to the artists", "0.123456 ETH"]]);
  });
});

describe("acquisition page: signed statements", () => {
  it("titles the section Deed of gift by the statement's instrument", async () => {
    await renderPage("deed");
    expect(
      screen.getByRole("heading", { level: 2, name: "Deed of gift" })
    ).toBeInTheDocument();
  });

  it("keeps Signed statements for a statement whose title names a deed of gift", async () => {
    await renderPage("donor-statement");
    expect(
      screen.getByRole("heading", { level: 2, name: "Signed statements" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Deed of gift" })
    ).toBeNull();
  });
});
