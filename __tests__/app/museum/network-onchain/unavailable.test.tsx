// The page a visitor gets when the registry cannot be read: what happened in plain words, a retry
// that reloads the same route, and a way to the Museum site.
import { render, screen } from "@testing-library/react";
import { OnchainUnavailable } from "@/app/museum/network-onchain/_components/OnchainUnavailable";

describe("OnchainUnavailable", () => {
  it("says what happened without configuration details", () => {
    render(<OnchainUnavailable retryHref="/museum/network-onchain/texts" />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toMatch(
      /No record is shown, and nothing has changed\./u
    );
    expect(alert.textContent).not.toMatch(/RPC|gateway|address is not set/iu);
  });

  it("offers a retry of the same route and a way to the Museum site", () => {
    render(<OnchainUnavailable retryHref="/museum/network-onchain/texts" />);
    expect(
      screen.getByRole("link", { name: "Try again" }).getAttribute("href")
    ).toBe("/museum/network-onchain/texts");
    expect(
      screen
        .getByRole("link", { name: "Go to the 6529 Network Museum" })
        .getAttribute("href")
    ).toBe("/museum/network");
  });
});
