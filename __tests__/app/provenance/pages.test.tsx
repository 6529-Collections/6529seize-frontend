import { render, screen, within } from "@testing-library/react";
import ProvenanceDeployGuidePage, {
  metadata as guideMetadata,
} from "@/app/provenance/deploy/page";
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
        /It is for museums, collections, artist catalogues and archives/u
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
      "A publishing key, if you want one",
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
    expect(
      screen.getByText(/forge script script\/Deploy\.s\.sol --sig "predict/u)
    ).toBeInTheDocument();
    expect(String(guideMetadata.description)).toContain("deploy wizard");
  });
});
