/**
 * @jest-environment jsdom
 */

import AboutIndexPage from "@/app/about/page";
import { t, getMessageLocale } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";

const mockSetTitle = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/contexts/TitleContext", () => ({
  useSetTitle: () => mockSetTitle,
}));

let mockIsIos = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isIos: mockIsIos }),
}));

jest.mock("@/components/app-wallets/AppWalletsContext", () => ({
  useAppWallets: () => ({ appWalletsSupported: false }),
}));

let country = "US";
jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: () => ({ country }),
  useOptionalCookieConsent: () => ({ country }),
}));

describe("About index page", () => {
  beforeEach(() => {
    mockIsIos = false;
    country = "US";
    mockSetTitle.mockClear();
  });

  it("labels the index and links in the rendered language", () => {
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["ja-JP"]);
    try {
      render(<AboutIndexPage />);
      const heading = screen.getByRole("heading", {
        level: 1,
        name: t("ja-JP", "about.index.title"),
      });
      expect(heading).toHaveAttribute(
        "lang",
        getMessageLocale("ja-JP", "about.index.title")
      );
      const lang = getMessageLocale("ja-JP", "about.contents.pages.apps");
      const page = t(lang, "about.contents.pages.apps");
      const link = screen.getByRole("link", {
        name: t(lang, "about.index.cardAriaLabel", { page }),
      });
      expect(link).toHaveAttribute("href", "/about/6529-apps");
      expect(link).toHaveAttribute("lang", lang);
    } finally {
      languages.mockRestore();
    }
  });

  it("renders grouped About links at /about", () => {
    render(<AboutIndexPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "About 6529" })
    ).toBeInTheDocument();
    expect(screen.getAllByText("About 6529").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("link", { name: /open page: 6529 apps/i })
    ).toHaveAttribute("href", "/about/6529-apps");
    expect(screen.getByText("Collections & Minting")).toBeInTheDocument();
    expect(screen.getByText("Network & Reputation")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Safe Collecting" })
    ).toBeInTheDocument();
    expect(screen.getByText("Data & Developer Tools")).toBeInTheDocument();
    expect(screen.getByText("Legal")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /open page: about the memes/i })
    ).toHaveAttribute("href", "/about/the-memes");
    expect(screen.queryByRole("link", { name: /mission/i })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Open page: TDH" })
    ).toHaveAttribute("href", "/network/tdh");
    expect(screen.queryByRole("link", { name: /xtdh/i })).toBeNull();
    expect(
      screen.getByRole("link", { name: /open page: network health/i })
    ).toHaveAttribute("href", "/network/health");
    expect(
      screen.getByRole("link", { name: /open page: network definitions/i })
    ).toHaveAttribute("href", "/network/definitions");
    expect(
      screen.getByRole("link", { name: /open page: levels/i })
    ).toHaveAttribute("href", "/network/levels");
    expect(
      screen.getByRole("link", { name: /open page: network tdh stats/i })
    ).toHaveAttribute("href", "/network/health/network-tdh");
    expect(
      screen.getByRole("link", { name: /open page: network nerd/i })
    ).toHaveAttribute("href", "/network/nerd");
    expect(
      screen.queryByRole("link", { name: /open page: prenodes/i })
    ).not.toBeInTheDocument();
    expect(
      screen
        .getAllByRole("link", { hidden: true })
        .every((link) => link.getAttribute("href") !== "/network/prenodes")
    ).toBe(true);
  });

  it("does not render the sticky contents dropdown", () => {
    render(<AboutIndexPage />);

    expect(
      screen.queryByRole("button", {
        name: /open about contents navigation/i,
      })
    ).toBeNull();
  });

  it("keeps subscription links hidden for restricted iOS users", () => {
    mockIsIos = true;
    country = "DE";

    render(<AboutIndexPage />);

    expect(screen.queryByText("Subscription Minting")).toBeNull();
    expect(
      screen.queryByRole("link", { name: /prenodes/i })
    ).not.toBeInTheDocument();
  });
});
