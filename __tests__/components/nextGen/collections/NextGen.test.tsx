import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import NextGen, {
  DistributionLink,
} from "@/components/nextGen/collections/NextGen";
import { NextgenView } from "@/types/enums";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionHeader",
  () => ({
    __esModule: true,
    NextGenCountdown: () => <div data-testid="countdown" />,
    NextGenMintCounts: () => <div data-testid="counts" />,
    NextGenPhases: () => <div data-testid="phases" />,
  })
);
jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionArtist",
  () => ({ __esModule: true, default: () => <div data-testid="artist" /> })
);
jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionSlideshow",
  () => ({ __esModule: true, default: () => <div data-testid="slideshow" /> })
);

jest.mock("@/components/nextGen/nextgen_helpers", () => ({
  __esModule: true,
  formatNameForUrl: (n: string) => n.toLowerCase(),
  getStatusFromDates: jest.fn(),
}));

const collection: any = {
  banner: "banner",
  name: "Cool Art",
  artist: "Alice",
  artist_address: "0x1",
  total_supply: 10,
  mint_count: 2,
  allowlist_start: 0,
  allowlist_end: 0,
  public_start: 0,
  public_end: 0,
};

describe("NextGen component", () => {
  it.each([
    [
      "en-US",
      "NextGen is an on-chain generative art NFT contract. It is also a tool to support the ambitious aspirations of the 6529 community in the areas of art experimentation and decentralized social organization.",
    ],
    [
      "en-GB",
      "NextGen is an on-chain generative art NFT contract. It is also a tool to support the ambitious aspirations of the 6529 community in the areas of art experimentation and decentralised social organisation.",
    ],
  ] as const)(
    "uses %s spelling only in the NextGen summary",
    (locale, summary) => {
      render(
        <RouteLanguageContext.Provider value={locale}>
          <NextGen
            collection={{
              ...collection,
              name: "Network Organization",
              artist: "Decentralized",
            }}
            setView={jest.fn()}
          />
        </RouteLanguageContext.Provider>
      );
      expect(screen.getByText(summary, { exact: true })).toBeVisible();
      expect(
        screen.getByRole("heading", { level: 1, name: "Network Organization" })
      ).toBeVisible();
      expect(
        screen.getByRole("link", { name: "by Decentralized" })
      ).toHaveAttribute("href", "/0x1");
    }
  );

  it("calls setView when Learn More clicked", async () => {
    window.scrollTo = jest.fn();
    const setView = jest.fn();
    render(<NextGen collection={collection} setView={setView} />);
    await userEvent.click(screen.getByText("Learn More"));
    expect(setView).toHaveBeenCalledWith(NextgenView.ABOUT);
  });
});

describe("DistributionLink", () => {
  const {
    getStatusFromDates,
  } = require("@/components/nextGen/nextgen_helpers");
  it("renders link when status upcoming", () => {
    getStatusFromDates
      .mockReturnValueOnce("UPCOMING")
      .mockReturnValueOnce("COMPLETE");
    render(<DistributionLink collection={collection} />);
    expect(screen.getByText("Distribution Plan")).toBeInTheDocument();
  });

  it("uses the large tertiary treatment when emphasized", () => {
    getStatusFromDates
      .mockReturnValueOnce("UPCOMING")
      .mockReturnValueOnce("COMPLETE");
    render(<DistributionLink collection={collection} emphasized />);

    expect(screen.getByRole("link", { name: "Distribution Plan" })).toHaveClass(
      "tw-border-iron-800",
      "tw-bg-iron-950",
      "tw-text-iron-100",
      "tw-min-h-11"
    );
  });

  it("renders nothing when complete", () => {
    getStatusFromDates.mockReturnValue("COMPLETE");
    const { container } = render(<DistributionLink collection={collection} />);
    expect(container.firstChild).toBeNull();
  });
});
