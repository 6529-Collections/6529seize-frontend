import { render, screen } from "@testing-library/react";
import { MuseumFooter } from "@/components/museum/catalogue/MuseumFooter";
import type { CatalogueSource } from "@/lib/museum/catalogue/types";

const REGISTRY = "0xD21b24aE64D82685B0752db11Fe6af473999A55C";
const SUCCESSOR = "0x1111111111111111111111111111111111111111";
const BLOCK_HASH =
  "0x0656169ed644949663fa665203803921da8c50f2b11c3e2b484baa11ed35fad1";

const source: CatalogueSource = {
  source: "chain",
  chainId: 11155111,
  registryAddress: REGISTRY,
  blockNumber: 9_000_000,
  blockHash: BLOCK_HASH,
  blockTimestamp: null,
  records: 3476,
  verified: 3476,
  releases: 5,
  openReleases: [],
  loadedAt: "2026-12-06T12:00:00.000Z",
  custodyAccount: null,
};

describe("MuseumFooter", () => {
  it("names the network and its explorer from the registry's network settings", () => {
    render(<MuseumFooter source={source} />);
    expect(
      screen.getByText(
        "The registry is a test contract on the Sepolia network, not on Ethereum mainnet."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "The registry contract on Sepolia Etherscan",
      })
    ).toHaveAttribute(
      "href",
      `https://sepolia.etherscan.io/address/${REGISTRY}`
    );
    expect(screen.queryByText(/frozen/u)).toBeNull();
  });

  it("shows the block's hash shortened, named by its visible text, linked to the block", () => {
    render(<MuseumFooter source={source} />);
    // The link's name is the text it shows, so a voice command can use it;
    // the full hash is its title.
    const link = screen.getByRole("link", { name: "0x0656…fad1" });
    expect(link).toHaveAttribute(
      "href",
      "https://sepolia.etherscan.io/block/9000000"
    );
    expect(link).toHaveAttribute("title", BLOCK_HASH);
    expect(link).toHaveTextContent("0x0656…fad1");
    expect(link.closest("p")).toHaveTextContent("Block hash 0x0656…fad1");
  });

  it("shows no block hash when the source has none", () => {
    render(<MuseumFooter source={{ ...source, blockHash: null }} />);
    expect(screen.queryByText(/Block hash/u)).toBeNull();
  });

  it("names the successor a frozen registry's owner declared, with its explorer link", () => {
    render(<MuseumFooter source={source} freeze={{ successor: SUCCESSOR }} />);
    const link = screen.getByRole("link", { name: SUCCESSOR });
    expect(link).toHaveAttribute(
      "href",
      `https://sepolia.etherscan.io/address/${SUCCESSOR}`
    );
    expect(link.closest("p")).toHaveTextContent(
      `The registry is frozen, so no new records can be published to it. Its owner has named the contract at ${SUCCESSOR} as its successor.`
    );
  });

  it("says a frozen registry that names no successor is frozen", () => {
    render(<MuseumFooter source={source} freeze={{ successor: null }} />);
    expect(
      screen.getByText("The registry is frozen and takes no new records.")
    ).toBeInTheDocument();
    expect(screen.queryByText(/successor/u)).toBeNull();
  });

  it("says when the pages come from a saved copy", () => {
    render(<MuseumFooter source={{ ...source, source: "fixture" }} />);
    expect(
      screen.getByText("Shown from a saved copy of the registry's records.")
    ).toBeInTheDocument();
  });
});
