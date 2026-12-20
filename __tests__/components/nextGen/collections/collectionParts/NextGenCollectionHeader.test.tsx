import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { t } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";
import React from "react";
import { useReadContract } from "wagmi";
import NextGenCollectionHeader, {
  NextGenBackToCollectionPageLink,
  NextGenMintCounts,
} from "@/components/nextGen/collections/collectionParts/NextGenCollectionHeader";
import { fetchUrl } from "@/services/6529api";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
jest.mock("@/hooks/useNftPurchasingVisibility", () => ({
  useNftPurchasingVisibility: jest.fn(() => ({
    hideNftPurchasing: false,
    shouldRedirect: false,
  })),
}));

jest.mock("@/services/6529api", () => ({
  fetchUrl: jest.fn(() => Promise.resolve({})),
}));
jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: jest.fn(() => ({
    showCookieConsent: false,
    country: "US",
    consent: jest.fn(),
    reject: jest.fn(),
  })),
}));

// Mock Next.js navigation hooks
jest.mock("next/navigation", () => ({
  usePathname: jest.fn(() => window.location.pathname),
}));

// Mock WagmiProvider and related hooks
jest.mock("wagmi", () => ({
  useReadContract: jest.fn(() => ({
    data: undefined,
    error: null,
    isLoading: false,
    isFetching: false,
    refetch: jest.fn(),
  })),
  useConfig: jest.fn(() => ({})),
}));

const collection: any = {
  id: 1,
  name: "My Collection",
  artist: "Artist",
  artist_address: "artist",
  mint_count: 0,
  total_supply: 10,
  allowlist_start: Math.floor(Date.now() / 1000) + 3600,
  allowlist_end: Math.floor(Date.now() / 1000) + 7200,
  public_start: Math.floor(Date.now() / 1000) + 10000,
  public_end: Math.floor(Date.now() / 1000) + 20000,
  image: "",
  banner: "",
  distribution_plan: "",
  website: "",
  licence: "",
  base_uri: "",
  library: "",
  dependency_script: "",
  artist_signature: "",
  final_supply_after_mint: 10,
  on_chain: false,
  merkle_root: "root",
  opensea_link: "",
  description: "",
};

describe("NextGenCollectionHeader", () => {
  it("localizes both phase labels and marketplace destinations while preserving collection names", () => {
    const opensea = "https://opensea.io/collection/example";
    render(
      <RouteLanguageContext.Provider value="fr-FR">
        <NextGenCollectionHeader
          collection={{
            ...collection,
            mint_count: collection.total_supply,
            opensea_link: opensea,
            allowlist_start: 1,
            allowlist_end: 2,
          }}
          show_links
        />
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByText(collection.name)).toBeInTheDocument();
    expect(
      screen.getByText(t("fr-FR", "nextgenGallery.phase.allowlistComplete"))
    ).toBeInTheDocument();
    expect(
      screen.getByText(t("fr-FR", "nextgenGallery.phase.publicUpcoming"))
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ouvrir OpenSea" })
    ).toHaveAttribute("href", opensea);
    expect(
      screen.getByRole("link", { name: "Ouvrir Magic Eden" })
    ).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("keeps polling unavailable and unminted counts, then stops at the confirmed total supply", () => {
    jest.mocked(useReadContract).mockClear();
    render(<NextGenMintCounts collection={collection} />);
    const interval =
      jest.mocked(useReadContract).mock.calls[0]?.[0]?.query?.refetchInterval;
    if (typeof interval !== "function") {
      throw new Error(
        "Mint supply polling must inspect the current query result"
      );
    }
    for (const [data, expected] of [
      [undefined, 10000],
      [BigInt(0), 10000],
      [BigInt(9), 10000],
      [BigInt(10), false],
    ]) {
      expect(Reflect.apply(interval, undefined, [{ state: { data } }])).toBe(
        expected
      );
    }
  });

  it("keeps an unavailable chain count distinct from zero", () => {
    const { container } = render(<NextGenMintCounts collection={collection} />);
    expect(screen.getByText("Mint count unavailable")).toBeInTheDocument();
    expect(container).not.toHaveTextContent("NaN");
    expect(container).not.toHaveTextContent("0 / 10 minted");
  });
  afterEach(() =>
    jest.mocked(useNftPurchasingVisibility).mockReturnValue({
      hideNftPurchasing: false,
      shouldRedirect: false,
      reservesNftPurchasingSpace: false,
    })
  );
  it("retains countdown information without a mint CTA on restricted iOS", () => {
    jest.mocked(useNftPurchasingVisibility).mockReturnValue({
      hideNftPurchasing: true,
      shouldRedirect: true,
      reservesNftPurchasingSpace: false,
    });
    const { container } = render(
      <NextGenCollectionHeader collection={collection} show_links />
    );
    expect(screen.getByText("Allowlist Starting")).toBeInTheDocument();
    expect(container.querySelector('a[href$="/mint"]')).toBeNull();
    expect(
      screen.queryByRole("link", { name: /^Open (OpenSea|Magic Eden|Blur)$/ })
    ).not.toBeInTheDocument();
  });
  it("renders back link text depending on path", () => {
    window.history.pushState({}, "", "/x/art");
    render(<NextGenBackToCollectionPageLink collection={collection} />);
    expect(
      screen.getByRole("link", { name: "Back to collection page" })
    ).toHaveAttribute("href", "/nextgen/collection/my-collection");
  });

  it("links collection overview pages back to their art view", () => {
    window.history.pushState({}, "", "/nextgen/collection/my-collection/about");
    render(<NextGenBackToCollectionPageLink collection={collection} />);

    expect(
      screen.getByRole("link", { name: "Back to collection art" })
    ).toHaveAttribute("href", "/nextgen/collection/my-collection/art");
  });

  it("shows countdown when mint window approaching", () => {
    render(
      <NextGenCollectionHeader
        collection={collection}
        show_links={false}
        collection_link={false}
      />
    );
    expect(screen.getByText(collection.name)).toBeInTheDocument();
    // countdown from allowlist_start should render
    expect(screen.getByText("Allowlist Starting")).toBeInTheDocument();
  });

  it("names the mint link while its details are loading", () => {
    (fetchUrl as jest.Mock).mockReturnValue(new Promise(() => {}));
    render(
      <NextGenCollectionHeader
        collection={collection}
        show_links
        collection_link={false}
      />
    );

    expect(
      screen.getByRole("link", { name: "Loading mint details" })
    ).toBeInTheDocument();
  });

  it("falls back to the default mint label when the allowlist type cannot load", async () => {
    (fetchUrl as jest.Mock).mockRejectedValue(
      new Error("HTTP error! status: 500")
    );
    render(
      <NextGenCollectionHeader
        collection={collection}
        show_links
        collection_link={false}
      />
    );

    const link = await screen.findByRole("link", { name: "MINT" });
    expect(link).toHaveAttribute(
      "href",
      "/nextgen/collection/my-collection/mint"
    );
    expect(
      screen.queryByRole("link", { name: "Loading mint details" })
    ).toBeNull();
  });

  it("aborts the allowlist request on unmount", () => {
    (fetchUrl as jest.Mock).mockReturnValue(new Promise(() => {}));
    const { unmount } = render(
      <NextGenCollectionHeader
        collection={collection}
        show_links
        collection_link={false}
      />
    );
    const [, init] = (fetchUrl as jest.Mock).mock.lastCall;
    expect(init.signal.aborted).toBe(false);

    unmount();
    expect(init.signal.aborted).toBe(true);
  });
});
