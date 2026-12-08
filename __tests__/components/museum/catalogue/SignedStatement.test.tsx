import { fireEvent, render, screen, within } from "@testing-library/react";
import deed from "@/__tests__/fixtures/museum-signed-statements/deed-of-gift.json";
import { SignedStatement } from "@/components/museum/catalogue/SignedStatement";
import type {
  CatalogueSignedStatement,
  CatalogueSource,
} from "@/lib/museum/catalogue/types";

const source: CatalogueSource = {
  source: "fixture",
  chainId: 11155111,
  registryAddress: "0x10e1000000000000000000000000000000bc03",
  blockNumber: 9_000_000,
  blockHash: null,
  blockTimestamp: null,
  records: 600,
  verified: 600,
  releases: 3,
  openReleases: [],
  loadedAt: "2026-11-29T12:00:00.000Z",
  custodyAccount: null,
};

const statement: CatalogueSignedStatement = {
  title: deed.instrument,
  instrument: "deed_of_gift",
  message: deed.message_utf8,
  signature: deed.signature as `0x${string}`,
  scheme: "eip191",
  signer: deed.signer_address as `0x${string}`,
  signerNames: ["social.punk6529.eth", "social.6529.eth"],
  signedOn: deed.signed_on,
  publishedAt: [{ label: "etherscan.io", href: "https://etherscan.io/" }],
  lots: deed.lots,
  proof: {
    subjectId: `0x${"ab".repeat(32)}`,
    recordType: "PRV_DOCUMENT",
    kind: "title_document",
    versionCount: 1,
    version: 1,
    sequence: 600,
    releaseId: 3,
    digest: `0x${"cd".repeat(32)}`,
    cid: null,
    transactionHash: null,
    blockNumber: null,
  },
};

describe("SignedStatement", () => {
  it("shows the signed text, signer, date and lots from the record", () => {
    const { container } = render(
      <SignedStatement
        statement={statement}
        source={source}
        headingLevel={3}
        lotHrefs={{ "6529NM.2026.002": "/museum/network/acquisitions/x" }}
      />
    );
    expect(
      screen.getByRole("heading", { level: 3, name: deed.instrument })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 4, name: "Sources" })
    ).toBeInTheDocument();
    const text = screen.getByRole("region", { name: "Signed text" });
    expect(text.querySelector("blockquote")?.textContent).toBe(
      deed.message_utf8
    );
    expect(screen.getByText("social.punk6529.eth")).toBeInTheDocument();
    expect(
      screen.getByText(`Ethereum address ${deed.signer_address}`)
    ).toBeInTheDocument();
    expect(screen.getByText("29 November 2026")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "6529NM.2026.002" })
    ).toHaveAttribute("href", "/museum/network/acquisitions/x");
    expect(screen.getByText("6529NM.2026.007")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "etherscan.io" })).toHaveAttribute(
      "href",
      "https://etherscan.io/"
    );
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("verifies the signature in the browser and says it matches", async () => {
    const fetchSpy = jest.fn();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    try {
      render(<SignedStatement statement={statement} source={source} />);
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent("");
      fireEvent.click(screen.getByRole("button", { name: "Verify signature" }));
      expect(
        await within(status).findByText(
          `The signature matches ${deed.signer_address}.`
        )
      ).toBeInTheDocument();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("names the recovered address when the text does not match", async () => {
    render(
      <SignedStatement
        statement={{
          ...statement,
          message: statement.message.replace("7 works", "8 works"),
        }}
        source={source}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Verify signature" }));
    expect(
      await within(screen.getByRole("status")).findByText(
        /^The signature does not match the recorded signer\. It was made by 0x[0-9a-fA-F]{40}\.$/u
      )
    ).toBeInTheDocument();
  });
});
