import { render, screen } from "@testing-library/react";
import NowMintingCountdownStatus from "@/components/home/now-minting/NowMintingCountdownStatus";

let mockLocale = "fr-FR";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));
jest.mock("@/components/meme-calendar/meme-calendar.helpers", () => ({
  getNextMintStart: () => new Date(2026, 5, 1, 12),
}));

beforeEach(() => {
  mockLocale = "fr-FR";
});

it("translates errors without suggesting a next drop", () => {
  render(<NowMintingCountdownStatus type="error" />);
  expect(screen.getByText("Erreur")).toBeVisible();
  expect(
    screen.getByText(
      "Impossible de charger les informations de mint. Réessayez plus tard."
    )
  ).toBeVisible();
  expect(screen.queryByText(/Prochain Drop/u)).not.toBeInTheDocument();
});

it("distinguishes an ended mint from a sellout and respects the next drop setting", () => {
  const { rerender } = render(<NowMintingCountdownStatus type="finalized" />);
  expect(screen.getByText("Mint terminé")).toBeVisible();
  expect(screen.getByText("Le mint de ce Drop est terminé.")).toBeVisible();
  expect(screen.getByText("Prochain Drop lundi 1 juin")).toBeVisible();

  rerender(<NowMintingCountdownStatus type="sold_out" hideNextDrop />);
  expect(screen.getByText("Mint terminé")).toBeVisible();
  expect(
    screen.getByText("Tous les exemplaires ont été mintés !")
  ).toBeVisible();
  expect(screen.queryByText(/Prochain Drop/u)).not.toBeInTheDocument();

  mockLocale = "en-US";
  rerender(<NowMintingCountdownStatus type="sold_out" />);
  expect(screen.getByText("Mint Complete")).toBeVisible();
  expect(screen.getByText("All editions have been minted.")).toBeVisible();
});

it("shows an absolute next drop date in Russian, not a time interval", () => {
  mockLocale = "ru-RU";
  render(<NowMintingCountdownStatus type="finalized" />);
  const date = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date(2026, 5, 1, 12));
  expect(screen.getByText("Следующий Drop — " + date)).toBeVisible();
});
