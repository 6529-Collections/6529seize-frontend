import { render, screen } from "@testing-library/react";
import StandaloneMintPageTopBar from "@/components/manifold-minting/StandaloneMintPageTopBar";
import { loadLocaleMessages } from "@/i18n/messages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "de-DE",
}));
jest.mock("@/components/wallet-connect-balance/WalletConnectBalance", () => ({
  __esModule: true,
  default: () => <button type="button">Wallet</button>,
}));

it("keeps the brand, localized mint heading and wallet controls together", async () => {
  await loadLocaleMessages("de-DE");
  render(<StandaloneMintPageTopBar />);
  expect(screen.getByRole("img", { name: "6529" })).toHaveAttribute(
    "src",
    "/6529.svg"
  );
  expect(
    screen.getByText("The Memes von 6529 – Mint-Seite")
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Wallet" })).toBeEnabled();
});
