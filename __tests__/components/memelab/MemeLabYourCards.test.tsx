import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { memeLabCard } from "@/__tests__/fixtures/memeLabFixtures";
import { MemeLabYourCardsPanel } from "@/components/memelab/MemeLabYourCards";
import { toMemeLabNft } from "@/services/api/meme-lab-card";
import { render, screen } from "@testing-library/react";

jest.mock("@/hooks/useDeviceInfo", () => () => ({ isMobileDevice: false }));
jest.mock("@/components/latest-activity/LatestActivityRow", () => () => null);
jest.mock("@/components/nft-transfer/TransferSingle", () => ({
  TransferSingleActions: ({ max }: { readonly max: number }) => (
    <span data-testid="transfer-limit">{max}</span>
  ),
}));

it.each([
  ["en-US", "x1234"],
  ["de-DE", "x1.234"],
] as const)(
  "formats the card balance in %s without changing the transfer limit",
  (locale, balance) => {
    render(
      <RouteLanguageContext.Provider value={locale}>
        <MemeLabYourCardsPanel
          nft={toMemeLabNft(memeLabCard({ supply: 2000 }))}
          nftBalance={1234}
        />
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByText(balance)).toBeInTheDocument();
    expect(screen.getByTestId("transfer-limit")).toHaveTextContent(/^1234$/);
  }
);
