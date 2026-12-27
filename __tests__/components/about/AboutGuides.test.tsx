import { render, screen } from "@testing-library/react";

import WalletAuthenticationArticle from "@/app/about/tech/wallet-authentication/WalletAuthenticationArticle";
import AboutDocumentTitle from "@/components/about/AboutDocumentTitle";
import AboutMinting from "@/components/about/AboutMinting";
import AboutTech from "@/components/about/tech/AboutTech";
import {
  TECH_WEEKLY_PR_REPORT,
  getTechReportTotal,
} from "@/components/about/tech/reports";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { AboutSection } from "@/types/enums";

jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: jest.fn() }));
jest.mock("@/components/about/AboutSubscriptionsProfileButton", () => ({
  __esModule: true,
  default: () => null,
}));

const locale = "de-DE";

describe("About guides in the selected language", () => {
  beforeEach(() => {
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
  });

  it("updates the minting guide, navigation and review date on a language change", () => {
    jest
      .mocked(useBrowserLocale)
      .mockReturnValueOnce("en-US")
      .mockReturnValue("fr-FR");
    const { rerender, container } = render(<AboutMinting />);
    expect(screen.getByRole("article")).toHaveAttribute("lang", "en-US");

    rerender(<AboutMinting />);
    expect(screen.getByRole("article")).toHaveAttribute("lang", "fr-FR");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Minter The Memes"
    );
    expect(
      screen.getByRole("navigation", { name: "Sections de la page de frappe" })
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Minter la dernière Meme Card" })
    ).toHaveAttribute("href", "/the-memes/mint");
    expect(
      screen.getByRole("link", {
        name: "Voir le calendrier des mints",
      })
    ).toHaveAttribute("href", "/meme-calendar");
    expect(container.querySelector("[data-reviewed-at]")).toHaveTextContent(
      "août 2026"
    );
  });

  it("localizes Tech controls and counts while identifying English reports", () => {
    render(<AboutTech />);
    const title = screen.getByRole("heading", {
      level: 1,
      name: "Technik-Updates",
    });
    expect(title.closest("article")).toHaveAttribute("lang", locale);
    const note = screen.getByRole("link", {
      name: "Wallet-Authentifizierung aktualisieren",
    });
    expect(note).toHaveAttribute("href", "/about/tech/wallet-authentication");
    expect(note).toHaveAccessibleDescription(
      t(locale, "about.tech.index.walletAuthenticationDescription")
    );
    const report = TECH_WEEKLY_PR_REPORT;
    expect(
      screen.getByRole("link", { name: report.title }).closest("[lang]")
    ).toHaveAttribute("lang", "en-US");
    expect(
      screen.getByText(formatInteger(locale, getTechReportTotal(report)))
    ).toHaveAttribute("lang", locale);
    expect(
      screen.getByRole("link", {
        name: t(locale, "about.tech.index.openLatestReport"),
      })
    ).toHaveAttribute("href", `/about/tech/${report.slug}`);
  });

  it("uses translated wallet prompts and preserves the guide links", () => {
    render(<WalletAuthenticationArticle />);
    expect(screen.getByRole("article")).toHaveAttribute("lang", locale);
    expect(useSetTitle).toHaveBeenCalledWith(
      "Aktualisierung der Wallet-Authentifizierung"
    );
    expect(
      screen.getByRole("link", { name: "Zurück zu Technik" })
    ).toHaveAttribute("href", "/about/tech");
    expect(
      screen.getByRole("link", {
        name: t(locale, "about.tech.walletAuth.builders.link"),
      })
    ).toHaveAttribute("href", "/tools/api/authentication");
    expect(
      screen.getByText(
        t(locale, "about.tech.walletAuth.whatToDo.upgrade", {
          prompt: t(locale, "about.tech.walletAuth.whatToDo.prompt"),
        })
      )
    ).toBeVisible();
    expect(
      screen.getByText(
        t(locale, "about.tech.walletAuth.whatToDo.reminder", {
          action: t(locale, "about.tech.walletAuth.whatToDo.reminderAction"),
        })
      )
    ).toBeVisible();
  });

  it.each([
    [AboutSection.TECH, "Technik | Über"],
    [AboutSection.MINTING, "Prägen | Über"],
    [AboutSection.LICENSE, "License | About"],
  ] as const)("sets the %s document title", (section, title) => {
    render(<AboutDocumentTitle section={section} />);
    expect(useSetTitle).toHaveBeenLastCalledWith(title);
  });

  it("marks the English wallet article when its translation falls back", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("en-GB");
    render(<WalletAuthenticationArticle />);
    expect(screen.getByRole("article")).toHaveAttribute("lang", "en-US");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Wallet Authentication Update"
    );
  });
});
