import { render, screen } from "@testing-library/react";
import { MuseumFooter } from "@/components/museum/catalogue/MuseumFooter";
import type { CatalogueSource } from "@/lib/museum/catalogue/types";

const REGISTRY = "0xD21b24aE64D82685B0752db11Fe6af473999A55C";
const SUCCESSOR = "0x1111111111111111111111111111111111111111";

const source: CatalogueSource = {
  source: "chain",
  chainId: 11155111,
  registryAddress: REGISTRY,
  blockNumber: 9_000_000,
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

  it("names the successor a frozen registry's owner declared, with its explorer link", () => {
    render(<MuseumFooter source={source} successor={SUCCESSOR} />);
    const link = screen.getByRole("link", { name: SUCCESSOR });
    expect(link).toHaveAttribute(
      "href",
      `https://sepolia.etherscan.io/address/${SUCCESSOR}`
    );
    expect(link.closest("p")).toHaveTextContent(
      `The registry is frozen, so no new records can be published to it. Its owner has named the contract at ${SUCCESSOR} as its successor.`
    );
  });

  it("says when the pages come from a saved copy", () => {
    render(<MuseumFooter source={{ ...source, source: "fixture" }} />);
    expect(
      screen.getByText("Shown from a saved copy of the registry's records.")
    ).toBeInTheDocument();
  });
});
