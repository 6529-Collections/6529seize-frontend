jest.mock("@/hooks/useConsolidationPolicy", () => ({
  useConsolidationPolicy: () => ({
    limits: { maxWallets: 4, ungatedMaxWallets: 3 },
    policy: {
      activationMs: Date.parse("2026-10-12T00:00:00Z"),
      signingOpensMs: Date.parse("2026-10-12T00:10:00Z"),
    },
  }),
}));
import TDHConsolidationPage from "@/app/network/tdh/consolidation/page.client";
import { generateMetadata } from "@/app/network/tdh/consolidation/page";
import { render, screen } from "@testing-library/react";
import { setIdentityFreezeAt } from "@/__tests__/helpers/identityFreeze";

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

let mockNetwork = false;
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  ...jest.requireActual("@/hooks/useIdentityMovePhase"),
  useChainIdentityActive: () => mockNetwork,
}));

describe("TDHConsolidationPage (collector's guide)", () => {
  it("leads with the benefit and the guided setup", () => {
    render(<TDHConsolidationPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Combine your wallets" })
    ).toBeInTheDocument();
    const setupLinks = screen.getAllByRole("link", {
      name: /Start guided setup/,
    });
    expect(setupLinks.length).toBeGreaterThan(0);
    for (const link of setupLinks) {
      expect(link).toHaveAttribute(
        "href",
        "/safe-collecting/build-consolidation"
      );
    }
    expect(
      screen.getByRole("figure", {
        name: "Up to four of your wallets count as one collector",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/The fourth requires fresh links from October 12, 2026/)
    ).toBeInTheDocument();
  });

  it("explains the benefits, the wallet roles and the steps in plain words", () => {
    render(<TDHConsolidationPage />);

    for (const heading of [
      "Your vault stays cold",
      "Your TDH adds up",
      "Sets count across wallets",
      "Keep the TDH of old wallets",
      "List your wallets",
      "Follow the signing steps",
    ]) {
      expect(
        screen.getByRole("heading", { level: 3, name: heading })
      ).toBeInTheDocument();
    }
    expect(screen.getAllByText("Transaction wallet").length).toBeGreaterThan(0);
    expect(screen.queryByText(/use case 999/)).not.toBeInTheDocument();
    expect(screen.queryByText(/batchDelegations/)).not.toBeInTheDocument();
  });

  it("links to the technical design page", () => {
    render(<TDHConsolidationPage />);

    expect(
      screen.getByRole("link", { name: /Read how it works/ })
    ).toHaveAttribute("href", "/network/tdh/consolidation/design");
  });

  it("describes the guide in its metadata", () => {
    const metadata = generateMetadata();
    expect(metadata.title).toContain("Combine your wallets");
    expect(JSON.stringify(metadata)).toContain("/network/tdh/consolidation");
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
    });

    it("shows the NFTDelegation notice above the guide", () => {
      render(<TDHConsolidationPage />);
      expect(
        screen.getByRole("region", {
          name: "NFTDelegation and the 6529 Network",
        })
      ).toHaveTextContent("6529 has moved off NFTDelegation.");
    });
  });
});

describe("TDHConsolidationPage on the 6529 Network", () => {
  beforeEach(() => {
    mockNetwork = true;
  });

  afterEach(() => {
    mockNetwork = false;
  });

  it("adds wallets to the identity instead of the guided setup", () => {
    render(<TDHConsolidationPage />);
    for (const link of screen.getAllByRole("link", {
      name: /Add wallets to your identity/,
    })) {
      expect(link).toHaveAttribute("href", "/network/identity");
    }
    expect(
      screen.queryByRole("link", { name: /Start guided setup/ })
    ).toBeNull();
    expect(
      screen.getByRole("heading", { level: 3, name: "Add each wallet" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /^Lost or hacked wallet: on 6529\.io only that wallet can sign itself out\./
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByText("What happens if I sign in the wrong order?")
    ).toBeNull();
  });
});
