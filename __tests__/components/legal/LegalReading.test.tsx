import originalClauses from "@/i18n/messages/legalOriginalClauses.en-US.json";
import { createHash } from "node:crypto";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import {
  loadLocaleMessages,
  getMessageLocale,
  t,
  type MessageKey,
} from "@/i18n/messages";
import { renderServerThenHydrate } from "../../utils/timeZoneHydration";
import { LEGAL_TERMS_MESSAGES } from "@/i18n/namespaces/legal-terms";
import { LEGAL_PRIVACY_MESSAGES } from "@/i18n/namespaces/legal-privacy";
import { LEGAL_COOKIES_MESSAGES } from "@/i18n/namespaces/legal-cookies";
import { LEGAL_COPYRIGHT_MESSAGES } from "@/i18n/namespaces/legal-copyright";
import { LEGAL_DISPUTE_MESSAGES } from "@/i18n/namespaces/legal-dispute";
import { LEGAL_LICENSE_MESSAGES } from "@/i18n/namespaces/legal-license";
import { LEGAL_SUBMISSION_MESSAGES } from "@/i18n/namespaces/legal-submission";
import { LEGAL_READER_MESSAGES } from "@/i18n/namespaces/legal-reader";
import AboutTermsOfService from "@/components/about/AboutTermsOfService";
import AboutPrivacyPolicy from "@/components/about/AboutPrivacyPolicy";
import AboutCookiePolicy from "@/components/about/AboutCookiePolicy";
import AboutCopyright from "@/components/about/AboutCopyright";
import DisputeResolutionPage from "@/app/dispute-resolution/page.client";
import AboutLicense from "@/components/about/AboutLicense";
it("keeps the verbatim policy file limited to the six published clauses", () => {
  expect(Object.keys(originalClauses).sort()).toEqual([
    "legal.cookies.performance.description",
    "legal.dispute.intro.clause2",
    "legal.eula.houseRules2.p3",
    "legal.privacy.use.clause5",
    "legal.terms.externalPlatforms.clause2",
    "legal.terms.release.clause2",
  ]);
});

it.each([
  {
    Page: AboutTermsOfService,
    name: "AboutTermsOfService",
    hash: "040af52836b4ca0de07c5dd4580bd52b61bb560edc13475db904404a21952480",
  },
  {
    Page: AboutPrivacyPolicy,
    name: "AboutPrivacyPolicy",
    hash: "3f2b25be4b64643b7cb08fa4da9ce01af8493c93419c76e13203ed510fea35d7",
  },
  {
    Page: AboutCopyright,
    name: "AboutCopyright",
    hash: "7c196d90111d1c7d032fa1e4230f0d5a7828f35cfcf8b9fc521a8e9a8f3227ba",
  },
  {
    Page: AboutLicense,
    name: "AboutLicense",
    hash: "48dd9927c5810a24d506e3d08eaef16722d99cd4d5082610b05121b460067a22",
  },
  {
    Page: DisputeResolutionPage,
    name: "DisputeResolutionPage",
    hash: "8685e9a286c324c984551d5ff786291f424a3c3aace6128bd770c703ea2adab7",
  },
])("renders the full English text of $name unchanged", ({ Page, hash }) => {
  jest.spyOn(navigator, "languages", "get").mockReturnValue(["en-US"]);
  const { container } = render(<Page />);
  expect(
    createHash("sha256")
      .update(container.textContent ?? "")
      .digest("hex")
  ).toEqual(hash);
});
const source = {
  ...LEGAL_TERMS_MESSAGES,
  ...LEGAL_PRIVACY_MESSAGES,
  ...LEGAL_COOKIES_MESSAGES,
  ...LEGAL_COPYRIGHT_MESSAGES,
  ...LEGAL_DISPUTE_MESSAGES,
  ...LEGAL_LICENSE_MESSAGES,
  ...LEGAL_SUBMISSION_MESSAGES,
  ...LEGAL_READER_MESSAGES,
};

jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: () => ({
    showCookieConsent: false,
    performanceConsent: false,
    consent: jest.fn(),
    reject: jest.fn(),
  }),
}));

afterEach(() => {
  jest.restoreAllMocks();
});

function params(text: string) {
  return text.match(/\{\w+\}/g)?.sort() ?? [];
}
it("keeps the reviewed US source text and punctuation intact", () => {
  jest.spyOn(navigator, "languages", "get").mockReturnValue(["en-US"]);
  render(<AboutPrivacyPolicy />);
  // This reviewed sentence stays in English in every reading copy.
  const clause = screen
    .getByText(t("en-US", "legal.privacy.euResidents.label19"))
    .closest("p")
    ?.querySelector('span[lang="en-US"]');
  expect(clause).toBeInTheDocument();
  const tuples = Object.entries(source);
  tuples.push([
    "legal.privacy.euResidents.clause20",
    clause?.textContent ?? "",
  ]);
  tuples.sort(([a], [b]) => (a < b ? -1 : Number(a > b)));
  const digest = createHash("sha256")
    .update(JSON.stringify(tuples))
    .digest("hex");
  expect(digest).toEqual(
    "0d485e3e183cd341621bbd97f754a65e11950869a9cc522f26251f135edfa481"
  );
});
it.each(MESSAGE_LOCALES)(
  "keeps complete legal copy and trusted placeholders in %s",
  (locale) => {
    const expectedLocale = locale === "en-GB" ? "en-US" : locale;
    for (const [name, english] of Object.entries(source)) {
      const key = name as MessageKey;
      const text = t(locale, key);
      if (locale !== "en-GB")
        expect([name, getMessageLocale(locale, key)]).toEqual([
          name,
          expectedLocale,
        ]);
      expect(text.trim()).not.toBe("");
      expect([name, params(text)]).toEqual([name, params(english)]);
      if (locale === "en-US") expect(text).toBe(english);
    }
  }
);

const documents = [
  {
    Page: AboutTermsOfService,
    heading: "Terms Of Service",
    sample: "legal.terms.sanctions.clause2",
    links: 13,
  },
  {
    Page: AboutPrivacyPolicy,
    heading: "Privacy Policy",
    sample: "legal.privacy.index.clause8",
    links: 5,
  },
  {
    Page: AboutCopyright,
    heading: "Copyright",
    sample: "legal.copyright.introduction.heading",
    links: 3,
  },
  {
    Page: AboutLicense,
    heading: "License",
    sample: "legal.license.memes.clause1",
    links: 2,
  },
  {
    Page: AboutCookiePolicy,
    heading: "Cookie Policy",
    sample: "legal.cookies.retention.description",
    links: 5,
  },
  {
    Page: DisputeResolutionPage,
    heading: "Dispute Resolution",
    sample: "legal.dispute.intro.clause1",
    links: 1,
  },
] as const;

it.each(documents)(
  "opens a reading aid for $heading and restores the English original",
  async ({ Page, heading, sample, links }) => {
    const user = userEvent.setup();
    jest.spyOn(navigator, "languages", "get").mockReturnValue(["de-DE"]);
    const { container } = render(<Page />);
    const title = screen.getByRole("heading", { name: heading, level: 1 });
    const documentRoot = title.closest("[lang]");
    expect(documentRoot).toHaveAttribute("lang", "en-US");
    const destinations = () =>
      Array.from(container.querySelectorAll("a"), (a) =>
        [
          a.getAttribute("href"),
          a.getAttribute("rel"),
          a.getAttribute("target"),
        ].join("|")
      ).sort();
    const original = container.textContent;
    const anchors = destinations();
    expect(anchors).toHaveLength(links);
    const reader = screen.getByTestId("legal-reader");
    expect(reader).toHaveAttribute("lang", "de-DE");
    const control = within(reader).getByRole("button", {
      name: t("de-DE", "legal.reader.showTranslation"),
    });
    control.focus();
    await user.keyboard("{Enter}");
    expect(control).toHaveFocus();
    expect(control).toHaveAccessibleName(
      t("de-DE", "legal.reader.showEnglish")
    );
    expect(within(reader).getByRole("status")).toHaveTextContent(
      t("de-DE", "legal.reader.notice")
    );
    expect(documentRoot).toHaveAttribute("lang", "de-DE");
    expect(container.textContent).toContain(t("de-DE", sample));
    expect(container.textContent).not.toMatch(
      /\{(?:link|part|date|phone|cookie)\d*\}/
    );
    expect(destinations()).toEqual(anchors);
    await user.keyboard(" ");
    expect(control).toHaveFocus();
    expect(documentRoot).toHaveAttribute("lang", "en-US");
    expect(container.textContent).toBe(original);
    expect(destinations()).toEqual(anchors);
  }
);

it.each(
  (["fa-IR", "ar", "he-IL", "ur-PK"] as const).flatMap((locale) =>
    documents.map((entry) => ({ ...entry, locale }))
  )
)(
  "keeps $heading left-to-right until the $locale reading aid opens",
  async ({ Page, heading, sample, locale }) => {
    await loadLocaleMessages(locale);
    jest.spyOn(navigator, "languages", "get").mockReturnValue([locale]);
    const user = userEvent.setup();
    const { container } = render(<Page />);
    const documentRoot = screen
      .getByRole("heading", { name: heading, level: 1 })
      .closest("[lang]");
    const reader = screen.getByTestId("legal-reader");
    const toggle = within(reader).getByRole("button");
    expect(documentRoot).toHaveAttribute("dir", "ltr");
    expect(reader).toHaveAttribute("dir", "rtl");
    toggle.focus();
    await user.keyboard("{Enter}");
    expect(toggle).toHaveFocus();
    expect(documentRoot).toHaveAttribute("lang", locale);
    expect(documentRoot).toHaveAttribute("dir", "rtl");
    expect(container.textContent).toContain(t(locale, sample));
    if (Page === AboutPrivacyPolicy) {
      const originals = container.querySelectorAll('span[lang="en-US"]');
      expect(originals).toHaveLength(2);
      for (const text of originals) expect(text).toHaveAttribute("dir", "ltr");
    }
    await user.keyboard(" ");
    expect(toggle).toHaveFocus();
    expect(documentRoot).toHaveAttribute("lang", "en-US");
    expect(documentRoot).toHaveAttribute("dir", "ltr");
    expect(reader).toHaveAttribute("dir", "rtl");
  }
);

it("uses English on the server and resets the document for a new browser preference", async () => {
  const languages = jest
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["fr-FR"]);
  const result = await renderServerThenHydrate(<AboutTermsOfService />, {
    serverTimeZone: "UTC",
    clientTimeZone: "Pacific/Honolulu",
  });
  try {
    expect(result.serverHtml).toContain("Last Updated: November 6, 2026");
    expect(result.serverHtml).not.toContain("legal-reader");
    expect(result.recoverableErrors).toHaveLength(0);
    expect(result.hydrationConsoleErrors).toHaveLength(0);
    const article = within(result.container);
    const button = article.getByRole("button", {
      name: t("fr-FR", "legal.reader.showTranslation"),
    });
    await userEvent.click(button);
    const heading = article.getByRole("heading", { level: 1 });
    expect(heading.closest("[lang]")).toHaveAttribute("lang", "fr-FR");
    languages.mockReturnValue(["ja-JP"]);
    act(() => {
      globalThis.dispatchEvent(new Event("languagechange"));
    });
    expect(heading.closest("[lang]")).toHaveAttribute("lang", "en-US");
    expect(heading).toHaveTextContent("Terms Of Service");
    expect(button).toHaveAccessibleName(
      t("ja-JP", "legal.reader.showTranslation")
    );
    expect(button).toHaveFocus();
  } finally {
    await result.cleanup();
  }
});

it.each(["en-US", "en-GB", "zz-ZZ"])(
  "keeps the original available on its own in %s",
  (locale) => {
    jest.spyOn(navigator, "languages", "get").mockReturnValue([locale]);
    render(<AboutLicense />);
    expect(
      screen
        .getByRole("heading", { level: 1, name: "License" })
        .closest("[lang]")
    ).toHaveAttribute("lang", "en-US");
    expect(screen.queryByTestId("legal-reader")).not.toBeInTheDocument();
  }
);
