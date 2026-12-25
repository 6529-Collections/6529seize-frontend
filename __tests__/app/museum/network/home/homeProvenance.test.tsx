import { render, screen } from "@testing-library/react";
import deed from "@/__tests__/fixtures/museum-signed-statements/deed-of-gift.json";
import {
  HomeProvenance,
  signedStatementLink,
} from "@/app/museum/network/_home/HomeProvenance";
import type {
  CatalogueAcquisition,
  CatalogueSignedStatement,
  CatalogueSource,
} from "@/lib/museum/catalogue/types";

// The Verify button reads the registry in the browser; it is not under test.
jest.mock("@/app/museum/network/_home/HomeVerify", () => ({
  HomeVerify: () => null,
}));

const DONOR = "0x6DAA633C23615a29471dEaFae351727867E7dAD1";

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

function statement(
  title: string,
  instrument = "signed_statement"
): CatalogueSignedStatement {
  return {
    title,
    instrument,
    message: deed.message_utf8,
    signature: deed.signature as `0x${string}`,
    scheme: "eip191",
    signer: deed.signer_address as `0x${string}`,
    signerNames: [],
    signedOn: null,
    publishedAt: [],
    lots: [],
    proof: {
      subjectId: `0x${"ab".repeat(32)}`,
      recordType: "PRV_DOCUMENT",
      kind: "report",
      versionCount: 1,
      version: 1,
      sequence: 600,
      releaseId: 3,
      digest: null,
      cid: null,
      transactionHash: null,
      blockNumber: null,
    },
  };
}

function acquisition(
  slug: string,
  accessionNumber: string,
  statements: readonly CatalogueSignedStatement[]
): CatalogueAcquisition {
  return {
    slug,
    href: `/museum/network/acquisitions/${slug}`,
    accessionNumber,
    statements,
  } as unknown as CatalogueAcquisition;
}

const agentStatement = statement("Purchasing agent's statement");
const deedStatement = statement(deed.instrument, "deed_of_gift");

describe("signedStatementLink", () => {
  it("names the deed of gift's signer, checksummed, with its acquisition", () => {
    expect(
      signedStatementLink(
        [agentStatement, deedStatement],
        [
          acquisition("agent", "6529NM.2026.001", [agentStatement]),
          acquisition("gift", "6529NM.2026.002", [deedStatement]),
        ]
      )
    ).toEqual({
      href: "/museum/network/acquisitions/gift#statements",
      deedSigner: DONOR,
    });
  });

  it("names no signer when no statement is a deed of gift", () => {
    expect(
      signedStatementLink(
        [agentStatement],
        [acquisition("agent", "6529NM.2026.001", [agentStatement])]
      )
    ).toEqual({
      href: "/museum/network/acquisitions/agent#statements",
      deedSigner: null,
    });
    expect(signedStatementLink([], [])).toBeNull();
  });

  it("finds the deed by its record's instrument, not by words in its title", () => {
    // A donor's statement whose title names a deed of gift does not move
    // title; a deed whose title does not say so still does.
    const named = statement("Donor, Deed of Gift reference");
    const untitled = statement("Transfer of title", "deed_of_gift");
    expect(
      signedStatementLink(
        [named, untitled],
        [
          acquisition("named", "6529NM.2026.001", [named]),
          acquisition("untitled", "6529NM.2026.002", [untitled]),
        ]
      )
    ).toEqual({
      href: "/museum/network/acquisitions/untitled#statements",
      deedSigner: DONOR,
    });
  });
});

describe("HomeProvenance", () => {
  it("names Ethereum as the registry's network, with no test-network status", () => {
    render(<HomeProvenance source={source} statements={[]} acquisitions={[]} />);
    expect(
      screen.getByText(
        "The Museum's pages are built from its records on the 6529 Provenance registry, a contract on Ethereum, and from their bytes and images on IPFS."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/test network|Sepolia/u)).toBeNull();
    // The Today and Next status names the move to mainnet, so it is gone.
    expect(screen.queryByLabelText("Status")).toBeNull();
  });

  it("says who signed the deed of gift, and nothing the records do not tie to it", () => {
    render(
      <HomeProvenance
        source={source}
        statements={[deedStatement]}
        acquisitions={[acquisition("gift", "6529NM.2026.002", [deedStatement])]}
      />
    );
    const line = screen.getByText(
      (_, element) =>
        element?.tagName === "P" &&
        element.textContent?.startsWith("The Museum's record says") === true
    );
    expect(line.textContent).toBe(
      "The Museum's record says the Ethereum address 0x6DAA…dAD1 signed a deed of gift, and anyone can check the signature."
    );
    expect(screen.getByTitle(DONOR)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "check the signature" })
    ).toHaveAttribute("href", "/museum/network/acquisitions/gift#statements");
    expect(screen.queryByText(/key that held the works/u)).toBeNull();
  });
});
