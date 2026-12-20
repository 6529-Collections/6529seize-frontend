import { render, screen, within } from "@testing-library/react";
import ProvenanceDeployGuidePage, {
  metadata as guideMetadata,
} from "@/app/provenance/deploy/page";
import { metadata as explorerMetadata } from "@/app/provenance/explore/page";
import ProvenanceOverviewPage, {
  metadata as overviewMetadata,
} from "@/app/provenance/page";

jest.mock("@/app/provenance/deploy/wizard/_components/DeployWizard", () => ({
  __esModule: true,
  default: () => null,
}));

describe("/provenance", () => {
  it("names who it is for and links the Museum, the explorer and the sources", () => {
    render(<ProvenanceOverviewPage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "6529 Provenance" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /It is for museums, collections, artist catalogs and archives/u
      )
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "6529 Provenance" });
    expect(within(nav).getByRole("link", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(
      screen.getByRole("link", { name: "Visit the 6529 Network Museum" })
    ).toHaveAttribute("href", "/museum/network");
    // The Museum's registry is on Ethereum mainnet, and the link opens it there.
    expect(
      screen.getByText(/keeps its catalog in a registry on Ethereum mainnet\./u)
    ).toBeInTheDocument();
    const registryLinks = screen.getAllByRole("link", {
      name: "Read the Museum's registry",
    });
    expect(registryLinks).toHaveLength(2);
    for (const link of registryLinks) {
      expect(link).toHaveAttribute(
        "href",
        "/provenance/explore?chain=1&registry=0x03412407fB9B9c38fFBA1046712a6d8cd9D52707"
      );
    }
    expect(
      screen.getByText(/^The Museum's registry runs on Ethereum mainnet/u)
    ).toBeInTheDocument();
    expect(screen.queryByText(/plans to move/u)).toBeNull();
    expect(
      screen.getByRole("link", { name: "Contract source" })
    ).toHaveAttribute(
      "href",
      "https://github.com/6529-Collections/6529-provenance"
    );
    expect(screen.getByRole("link", { name: "Specification" })).toHaveAttribute(
      "href",
      "https://github.com/6529-Collections/6529-provenance/blob/main/docs/specification.md"
    );
    expect(
      screen.getByRole("link", { name: "Toolkit source" })
    ).toHaveAttribute(
      "href",
      "https://github.com/6529-Collections/6529-provenance-app"
    );
    expect(screen.getByText(/no audit is planned/u)).toBeInTheDocument();
    expect(String(overviewMetadata.title)).toContain("6529 Provenance");
  });
});

describe("/provenance/explore", () => {
  it("advertises the registry directory without changing its canonical URL", () => {
    expect(explorerMetadata.alternates?.canonical).toEqual(
      expect.stringMatching(/\/provenance\/explore$/u)
    );
    expect(explorerMetadata.alternates?.types).toMatchObject({
      "application/json": "/provenance/registries.v1.json",
    });
  });
});

describe("/provenance/deploy", () => {
  it("lists what a deployer needs, the steps and the measured gas", () => {
    render(<ProvenanceDeployGuidePage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Deploy a registry" })
    ).toBeInTheDocument();
    for (const need of [
      "An owner",
      "A network",
      "A wallet with coins for the fee",
      "A publisher key, if you want one",
      "IPFS pinning",
    ])
      expect(screen.getByText(need, { selector: "dt" })).toBeInTheDocument();
    const table = screen.getByRole("table", {
      name: "Gas used, by transaction",
    });
    const deploy = within(table).getByRole("row", {
      name: /Deploy the registry/u,
    });
    expect(within(deploy).getByText("5,226,726")).toBeInTheDocument();
    expect(within(deploy).getByText("37,015,619")).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "Open the deploy wizard" })[0]
    ).toHaveAttribute("href", "/provenance/deploy/wizard");
    const commands = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Commands for the second person",
    });
    expect(commands).toHaveAttribute("readonly");
    expect(commands.tabIndex).toBe(0);
    expect(commands.value).toMatch(
      /forge script script\/Deploy\.s\.sol --sig "predict/u
    );
    expect(String(guideMetadata.description)).toContain("from the wizard");
  });
});
