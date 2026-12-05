jest.mock("@/hooks/useConsolidationPolicy", () => ({
  useConsolidationPolicy: () => ({
    limits: { maxWallets: 4, ungatedMaxWallets: 3 },
    policy: {
      activationMs: Date.parse("2026-10-12T00:00:00Z"),
      signingOpensMs: Date.parse("2026-10-12T00:10:00Z"),
    },
  }),
}));
import TDHConsolidationDesignPage from "@/app/network/tdh/consolidation/design/page.client";
import { generateMetadata } from "@/app/network/tdh/consolidation/design/page";
import { render, screen, within } from "@testing-library/react";
import { setIdentityFreezeAt } from "@/__tests__/helpers/identityFreeze";

let mockChainIdentityEnabled = true;
jest.mock("@/lib/chain-identity/config", () => ({
  ...jest.requireActual("@/lib/chain-identity/config"),
  isChainIdentityEnabled: () => mockChainIdentityEnabled,
}));

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        NEXT_PUBLIC_IDENTITY_FREEZE_AT: (
          globalThis as { __identityFreezeAt?: string }
        ).__identityFreezeAt,
      };
    },
  };
});

jest.mock("@/components/about/AboutContentsDropdown", () => ({
  AboutContentsDropdown: () => <div data-testid="contents-dropdown" />,
}));

jest.mock("@/contexts/TitleContext", () => ({
  useSetTitle: jest.fn(),
}));

describe("TDHConsolidationDesignPage", () => {
  it("renders the rules, the analysis tables and the simulator", () => {
    render(<TDHConsolidationDesignPage />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "How wallet consolidation works",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "The rules" })
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/October 12, 2026 at 00:00 UTC/).length
    ).toBeGreaterThan(0);

    const matrix = screen.getByRole("table", {
      name: /Whether an outside wallet can be added/,
    });
    const meshRow = within(matrix).getByRole("row", {
      name: /Every pair links both ways/,
    });
    expect(
      within(meshRow)
        .getAllByRole("cell")
        .map((cell) => cell.textContent)
    ).toEqual(["No", "No", "No", "Yes"]);

    expect(
      screen.getByRole("button", { name: "D signs last" })
    ).toBeInTheDocument();
  });

  it("points collectors back to the guide and the guided setup", () => {
    render(<TDHConsolidationDesignPage />);

    expect(
      screen.getByRole("link", { name: "Read the collector's guide" })
    ).toHaveAttribute("href", "/network/tdh/consolidation");
    expect(
      screen.getByRole("link", { name: "Open the guided setup" })
    ).toHaveAttribute("href", "/safe-collecting/build-consolidation");
  });

  it("links every on-page navigation item to a section", () => {
    render(<TDHConsolidationDesignPage />);
    const nav = screen.getByRole("navigation", { name: "On this page" });
    for (const link of within(nav).getAllByRole("link")) {
      const id = link.getAttribute("href")?.slice(1) ?? "";
      expect(document.getElementById(id)).not.toBeNull();
    }
  });

  it("uses its own canonical path in its metadata", () => {
    const metadata = generateMetadata();
    expect(metadata.title).toContain("How wallet consolidation works");
    expect(JSON.stringify(metadata)).toContain(
      "/network/tdh/consolidation/design"
    );
  });

  describe("after 6529 moved off NFTDelegation", () => {
    beforeEach(() => {
      jest.useFakeTimers();
      setIdentityFreezeAt("2026-11-29T00:00:00Z");
      jest.setSystemTime(Date.parse("2026-12-05T12:00:00Z"));
    });

    afterEach(() => {
      jest.useRealTimers();
      setIdentityFreezeAt(undefined);
      mockChainIdentityEnabled = true;
    });

    it("says inside the add-wallet section that the registrations no longer count", () => {
      render(<TDHConsolidationDesignPage />);
      const section = document.getElementById("consolidation-add");
      expect(section).not.toBeNull();
      expect(section).toHaveTextContent(
        "Since the freeze on November 29, 2026, these registrations on NFTDelegation no longer count for 6529."
      );
      expect(
        within(section as HTMLElement).getByRole("link", {
          name: "Add wallets to your identity",
        })
      ).toHaveAttribute("href", "/network/identity");
    });

    it("drops the identity link from the add-wallet note when the chain flows are off", () => {
      mockChainIdentityEnabled = false;
      render(<TDHConsolidationDesignPage />);
      const section = document.getElementById("consolidation-add");
      expect(section).toHaveTextContent(
        "Since the freeze on November 29, 2026, these registrations on NFTDelegation no longer count for 6529."
      );
      expect(
        within(section as HTMLElement).queryByRole("link", {
          name: "Add wallets to your identity",
        })
      ).not.toBeInTheDocument();
    });

    it("shows the notice and describes consolidations on the 6529 Network", () => {
      render(<TDHConsolidationDesignPage />);
      expect(
        screen.getByRole("region", {
          name: "NFTDelegation and the 6529 Network",
        })
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Consolidations are the wallets of one identity on the 6529 Network. Until the freeze on November 29, 2026 they were registered on the NFTDelegation contract, and 6529 grouped the wallets from those registrations."
        )
      ).toBeInTheDocument();
    });
  });

  it("keeps the NFTDelegation rules description without a move", () => {
    render(<TDHConsolidationDesignPage />);
    expect(
      screen.getByText(
        "Consolidations are registered on the NFTDelegation contract. 6529 reads those registrations and groups the wallets."
      )
    ).toBeInTheDocument();
  });
});
