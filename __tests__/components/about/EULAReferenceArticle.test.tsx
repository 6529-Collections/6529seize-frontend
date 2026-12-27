import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EULAReferenceArticle from "@/components/about/EULAReferenceArticle";
import {
  referenceSections,
  type ReferenceLine,
} from "@/components/about/eulaReferenceSections";
import EULAModal from "@/components/eula/EULAModal";
import { CURRENT_EULA_VERSION } from "@/constants/constants";
import {
  DEFAULT_LOCALE,
  MESSAGE_LOCALES,
  type MessageLocale,
} from "@/i18n/locales";
import { loadLocaleMessages, t } from "@/i18n/messages";

// Pin the translated units and section designations independently of the catalogs.
const dollarSuffix = /\b100 \$\s/;
const usdSuffix = /\b100 USD\b/;
const liabilityAmounts: Partial<Record<MessageLocale, RegExp>> = {
  "bs-Latn-BA": usdSuffix,
  "ca-ES": dollarSuffix,
  "cs-CZ": dollarSuffix,
  "et-EE": /\b100 USA dollari\b/,
  "fa-IR": /\b100 دلار\s/,
  "fi-FI": dollarSuffix,
  "fr-FR": dollarSuffix,
  "hr-HR": usdSuffix,
  "hu-HU": dollarSuffix,
  "ja-JP": /\b100 ドル/,
  "lo-LA": /\b100 ໂດລາ\s/,
  "lt-LT": dollarSuffix,
  "lv-LV": /\b100 ASV dolāriem\b/,
  "mk-MK": dollarSuffix,
  "nb-NO": usdSuffix,
  "pl-PL": usdSuffix,
  "ro-RO": dollarSuffix,
  "sk-SK": usdSuffix,
  "sl-SI": dollarSuffix,
  "sq-AL": dollarSuffix,
  "sr-Cyrl-RS": usdSuffix,
  "sv-SE": usdSuffix,
  "tr-TR": dollarSuffix,
};

const releaseCitations: Partial<Record<MessageLocale, string>> = {
  ar: "المادة 1542",
  "ca-ES": "secció 1542",
  "fa-IR": "ماده 1542",
  "fr-FR": "article 1542",
  "he-IL": "סעיף 1542",
  "hu-HU": "1542. szakasza",
  "ja-JP": "第1542条",
  "ur-PK": "دفعہ 1542",
  "zh-Hant": "第 1542 條",
};

let mockLocale: MessageLocale = DEFAULT_LOCALE;
const mockConsent = jest.fn();

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));

jest.mock("@/components/eula/useEULAConsent", () => ({
  useEULAConsent: () => ({
    consent: mockConsent,
    isSaving: false,
    saveError: null,
  }),
}));

function english(line: ReferenceLine) {
  return typeof line === "string"
    ? line
    : t(DEFAULT_LOCALE, line.id, line.values);
}

function paragraphText(paragraph: Element) {
  const copy = paragraph.cloneNode(true) as Element;
  copy.querySelectorAll("br").forEach((br) => br.replaceWith(" "));
  return copy.textContent?.replaceAll(/\s+/g, " ").trim();
}

beforeEach(() => {
  mockConsent.mockClear();
  mockLocale = DEFAULT_LOCALE;
});

it("matches the original English clauses, their order and the minting disclosure location", () => {
  render(<EULAModal />);
  const agreement = screen.getByLabelText("End User License Agreement text");
  const clauses = Array.from(agreement.querySelectorAll("ol > li"));
  expect(clauses).toHaveLength(40);
  expect(
    clauses.map((clause) => ({
      paragraphs: Array.from(
        clause.querySelectorAll(":scope > p"),
        paragraphText
      ),
      minting: Boolean(clause.querySelector(":scope > details")),
    }))
  ).toEqual(
    referenceSections.map(({ heading, paragraphs, includesMinting }) => ({
      paragraphs: [
        english(heading),
        ...paragraphs.map((lines) => lines.map(english).join(" ")),
      ],
      minting: Boolean(includesMinting),
    }))
  );
});

it("leaves the reference outside the agreement and inert behind a pending modal", async () => {
  mockLocale = "fr-FR";
  await loadLocaleMessages(mockLocale);
  const user = userEvent.setup();
  const { container, rerender } = render(
    <div>
      <EULAReferenceArticle />
    </div>
  );
  const article = screen.getByRole("article");
  await user.click(within(article).getByRole("button"));
  expect(within(article).getAllByRole("listitem")).toHaveLength(40);
  rerender(
    <div>
      <EULAReferenceArticle />
      <EULAModal />
    </div>
  );
  expect(container).toContainElement(article);
  expect(container.inert).toBe(true);
  expect(container).toHaveAttribute("aria-hidden", "true");
  const dialog = screen.getByRole("dialog");
  expect(dialog).not.toContainElement(article);
  const agree = within(dialog).getByRole("button", {
    name: t(mockLocale, "eula.modal.agree"),
  });
  expect(agree).toBeDisabled();
  expect(mockConsent).not.toHaveBeenCalled();
});

it.each(["en-US", "en-GB"] as const)(
  "does not offer a translation for %s",
  (locale) => {
    mockLocale = locale;
    render(<EULAReferenceArticle />);
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  }
);

it.each(MESSAGE_LOCALES.filter((locale) => !locale.startsWith("en-")))(
  "offers a separate, complete reference in %s",
  async (locale) => {
    await loadLocaleMessages(locale);
    mockLocale = locale;
    render(<EULAReferenceArticle />);
    const article = screen.getByRole("article", {
      name: t(locale, "eula.modal.title"),
    });
    expect(article).toHaveAttribute("lang", locale);
    const reader = within(article);
    expect(
      reader.getByText(
        t(locale, "eula.modal.lastUpdated", { version: CURRENT_EULA_VERSION })
      )
    ).toBeVisible();
    expect(reader.getByText(t(locale, "legal.reader.notice"))).toBeVisible();
    expect(
      reader.getByText(
        t(locale, "legal.eula.reference.notice", { app: "6529 Mobile" })
      )
    ).toBeVisible();
    const title = t(locale, "eula.modal.title");
    const button = reader.getByRole("button", {
      name: `${t(locale, "legal.reader.showTranslation")} ${title}`,
    });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(reader.queryByRole("list")).not.toBeInTheDocument();
    const user = userEvent.setup();
    button.focus();
    await user.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAccessibleName(
      `${t(locale, "legal.eula.reference.hide")} ${title}`
    );
    expect(button).toHaveFocus();
    expect(reader.getAllByRole("listitem")).toHaveLength(40);
    const sanctions = reader
      .getByRole("heading", {
        name: t(locale, "legal.terms.sanctions.heading"),
      })
      .closest("li");
    expect(
      Array.from(
        sanctions?.querySelectorAll(":scope > p") ?? [],
        (p) => p.textContent
      )
    ).toEqual([
      t(locale, "legal.eula.sanctions.p1"),
      t(locale, "legal.terms.sanctions.clause2"),
      t(locale, "legal.terms.sanctions.clause5"),
    ]);
    expect(article).not.toHaveTextContent(/\{(?:fixed\d+|link1|app|version)\}/);
    expect(article).toHaveTextContent("6529 Collection LLC");
    expect(article).toHaveTextContent("#28");
    expect(article).toHaveTextContent("#30");
    const liability = reader.getByText(
      t(locale, "legal.terms.liability.clause1"),
      {
        selector: "p",
        // Preserve the nonbreaking space before the Lithuanian currency symbol.
        collapseWhitespace: false,
      }
    );
    expect(liability).toHaveTextContent(
      liabilityAmounts[locale] ?? /[\s-]\$100\b/
    );
    expect(liability.textContent?.match(/\d+/g)).toEqual(["6529", "100"]);
    const release = reader.getByText(t(locale, "legal.terms.release.clause2"), {
      selector: "p",
    });
    expect(release).toHaveTextContent(releaseCitations[locale] ?? "§ 1542");
    expect(release.textContent?.match(/\d+/g)).toEqual(["1542"]);
    expect(article.querySelector("a, form, input, dialog")).toBeNull();
    await user.click(
      reader.getByText(t(locale, "eula.modal.readMintingTerms"))
    );
    expect(
      reader.getByText(t(locale, "about.minting.phases.phase0.title"))
    ).toBeVisible();
    button.focus();
    await user.keyboard(" ");
    expect(button).toHaveFocus();
    expect(reader.queryByRole("list")).not.toBeInTheDocument();
    expect(mockConsent).not.toHaveBeenCalled();
  }
);
