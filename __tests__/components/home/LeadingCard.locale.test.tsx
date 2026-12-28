import { render, screen } from "@testing-library/react";
import { LeadingCard } from "@/components/home/next-mint-leading/LeadingCard";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { MessageLocale } from "@/i18n/locales";

let mockLocale: MessageLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));
jest.mock("@/hooks/useDeviceInfo", () => () => ({ hasTouchScreen: false }));
jest.mock("@/hooks/useMediaQuery", () => ({ useMediaQuery: () => false }));
jest.mock("@/helpers/waves/drop.helpers", () => ({}));
jest.mock("@/helpers/navigation.helpers", () => ({
  getWaveRoute: () => "/waves/example?drop=work",
}));
jest.mock("@/components/drops/media/MediaTypeBadge", () => () => null);
jest.mock(
  "@/components/drops/view/item/content/media/MediaDisplay",
  () => () => null
);
jest.mock("@/components/home/next-mint-leading/ComingUpArtistCredits", () => ({
  ComingUpArtistCredits: () => null,
}));

const drop = {
  id: "work",
  wave: { id: "example" },
  metadata: [] as ExtendedDrop["metadata"],
  parts: [] as ExtendedDrop["parts"],
  rating: 12345.5,
  title: null,
} as ExtendedDrop;

it.each([
  ["en-US", 1, "LEADING", "Untitled"],
  ["en-GB", 2, "2nd PLACE", "Untitled"],
  ["fr-FR", 2, "2ᵉ place", "Sans titre"],
  ["ja-JP", 3, "第3位", "無題"],
] as const)(
  "renders the place and fallback title in %s",
  (locale, rank, label, title) => {
    mockLocale = locale;
    render(<LeadingCard drop={drop} rank={rank} />);
    expect(screen.getByText(label)).toBeVisible();
    expect(screen.getByRole("link", { name: title })).toHaveAttribute(
      "href",
      "/waves/example?drop=work"
    );
  }
);

it("formats votes while preserving an artist's title", () => {
  mockLocale = "fr-FR";
  render(<LeadingCard drop={{ ...drop, title: "The Sea" }} rank={1} />);
  expect(screen.getByText("En tête")).toBeVisible();
  expect(screen.getByText("12 345,5 TDH")).toBeVisible();
  expect(screen.getByRole("link", { name: "The Sea" })).toBeVisible();
});
