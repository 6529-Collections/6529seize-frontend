import { act, render, screen, within } from "@testing-library/react";
import AboutFAQ from "@/components/about/AboutFAQ";
import AboutNakamotoThreshold from "@/components/about/AboutNakamotoThreshold";
import AboutApply from "@/components/about/AboutApply";
import AboutDataDecentral from "@/components/about/AboutDataDecentral";
import AboutContactUs from "@/components/about/AboutContactUs";
import { ABOUT_FAQ_MESSAGES } from "@/i18n/namespaces/about-faq";
import { ABOUT_NAKAMOTO_THRESHOLD_MESSAGES } from "@/i18n/namespaces/about-nakamoto-threshold";
import { ABOUT_APPLY_MESSAGES } from "@/i18n/namespaces/about-apply";
import { ABOUT_DATA_DECENTRALIZATION_MESSAGES } from "@/i18n/namespaces/about-data-decentralization";
import { ABOUT_CONTACT_MESSAGES } from "@/i18n/namespaces/about-contact";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import { renderServerThenHydrate } from "../../utils/timeZoneHydration";

let mockIsIos = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isIos: mockIsIos }),
}));
afterEach(() => {
  jest.restoreAllMocks();
  mockIsIos = false;
});

const source = {
  ...ABOUT_FAQ_MESSAGES,
  ...ABOUT_NAKAMOTO_THRESHOLD_MESSAGES,
  ...ABOUT_APPLY_MESSAGES,
  ...ABOUT_DATA_DECENTRALIZATION_MESSAGES,
  ...ABOUT_CONTACT_MESSAGES,
};
const placeholders = (s: string) => s.match(/\{\w+\}/g)?.sort() ?? [];
it.each(MESSAGE_LOCALES)(
  "registers About text and retains inline placeholders in %s",
  (locale) => {
    for (const [name, text] of Object.entries(source)) {
      const key = name as MessageKey;
      const translated = t(locale, key);
      if (locale !== "en-GB")
        expect([key, getMessageLocale(locale, key)]).toEqual([key, locale]);
      expect(translated.trim()).not.toBe("");
      expect([key, placeholders(translated)]).toEqual([
        key,
        placeholders(text),
      ]);
    }
  }
);

const articles = [
  {
    Page: AboutFAQ,
    region: "about.faq.faqPageTitle",
    sample: "about.faq.networkStateDescription",
    headings: [
      "about.faq.gettingStartedHeading",
      "about.faq.whatAreWaves",
      "about.faq.whatIsMyProfile",
      "about.faq.faqHowSystemWorks",
      "about.faq.faqWhyMemesMatter",
      "about.faq.faqWhatAreMemes",
      "about.faq.whyCollectMemeCards",
      "about.faq.howMemeDropsWork",
      "about.faq.doMemeCardsHaveUtility",
      "about.faq.participateBeyondCollecting",
      "about.faq.longTermVision",
      "about.faq.howEverythingFitsTogetherHeading",
      "about.faq.whatAreGradientsHeading",
      "about.faq.whatIsNextGenHeading",
      "about.faq.whatAreReMemesHeading",
      "about.faq.whatIsMemeLabHeading",
      "about.faq.bonusTrack",
      "about.faq.whatIsAWallet",
    ],
    images: ["about.faq.profileViewImageAlt"],
  },
  {
    Page: AboutNakamotoThreshold,
    region: "about.nakamotoThreshold.nakamotoThreshold",
    sample: "about.nakamotoThreshold.memeCardFourRarePepeHomage",
    headings: [
      "about.nakamotoThreshold.editionSizesMatter",
      "about.nakamotoThreshold.testingThresholdHeading",
      "about.nakamotoThreshold.considerOptionsHeading",
      "about.nakamotoThreshold.maintainingCommitment",
      "about.nakamotoThreshold.managingTradeoffsHeading",
      "about.nakamotoThreshold.implementationPathwaysHeading",
      "about.nakamotoThreshold.decisionTimeHeading",
      "about.nakamotoThreshold.countTheCostsHeading",
      "about.nakamotoThreshold.biggerPlansHeading",
      "about.nakamotoThreshold.researchWhatHeading",
      "about.nakamotoThreshold.evaluatingOutcomeHeading",
      "about.nakamotoThreshold.goodDecisionMakingHardHeading",
      "about.nakamotoThreshold.stackingGoodsHeading",
    ],
    images: [
      "about.nakamotoThreshold.memeCardFour",
      "about.nakamotoThreshold.firstRarePepe",
      "about.nakamotoThreshold.ethereumDecision2016Alt",
    ],
  },
  {
    Page: AboutApply,
    region: "about.apply.heading",
    sample: "about.apply.twoEligibilityWaysToSubmit",
    headings: [],
    images: [],
  },
  {
    Page: AboutDataDecentral,
    region: "about.dataDecentralization.dataDecentralizationHeading",
    sample: "about.dataDecentralization.goalDecentralizedApplications",
    headings: [
      "about.dataDecentralization.onChainEthereumHeading",
      "about.dataDecentralization.arweaveDecentralizedStorageHeading",
      "about.dataDecentralization.openSeaApiHeading",
      "about.dataDecentralization.internalDatabaseHeading",
      "about.dataDecentralization.internalCalculations",
      "about.dataDecentralization.compiledData",
    ],
    images: [],
  },
  {
    Page: AboutContactUs,
    region: "about.contact.contactUsHeading",
    sample: "about.contact.alternativeContactMethodsHeading",
    headings: [],
    images: [],
  },
] as const;
it.each(articles)(
  "renders translated copy, headings and alt text for $region",
  ({ Page, region, sample, headings, images }) => {
    const locale = "de-DE";
    jest.spyOn(navigator, "languages", "get").mockReturnValue([locale]);
    render(<Page />);
    const article = screen.getByRole("article");
    expect(article).toHaveAttribute("lang", getMessageLocale(locale, region));
    expect(article.textContent).toContain(t(locale, sample));
    const visible = within(article)
      .getAllByRole("heading")
      .map((n) => n.textContent);
    for (const title of headings) expect(visible).toContain(t(locale, title));
    for (const alt of images)
      expect(within(article).getByAltText(t(locale, alt))).toBeInTheDocument();
    expect(article).not.toHaveTextContent(
      /\{(?:link|part|break|schedule|icon)\d+\}/
    );
  }
);

it.each([true, false])(
  "hydrates the FAQ and preserves wallet focus and the purchasing gate when iOS is %s",
  async (isIos) => {
    mockIsIos = isIos;
    const prefs = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue(["ja-JP"]);
    const result = await renderServerThenHydrate(<AboutFAQ />, {
      serverTimeZone: "UTC",
      clientTimeZone: "UTC",
    });
    try {
      const market = "https://opensea.io/collection/6529-gradient";
      expect(result.serverHtml).toContain('lang="en-US"');
      expect(result.serverHtml).not.toContain(market);
      expect(result.serverHtml).toContain("October 2021");
      expect(result.recoverableErrors).toEqual([]);
      expect(result.hydrationConsoleErrors).toEqual([]);
      const article = within(result.container).getByRole("article");
      expect(article).toHaveAttribute("lang", "ja-JP");
      expect(article).toHaveTextContent("2021年10月");
      const anchor = article.querySelector<HTMLElement>("#what-is-a-wallet");
      expect(anchor).toHaveAttribute("tabindex", "-1");
      expect(
        article.querySelector('a[href="#what-is-a-wallet"]')
      ).toBeInTheDocument();
      anchor?.focus();
      prefs.mockReturnValue(["es-ES"]);
      act(() => {
        globalThis.dispatchEvent(new Event("languagechange"));
      });
      expect(article).toHaveAttribute("lang", "es-ES");
      expect(anchor).toHaveFocus();
      expect(article).toHaveTextContent("octubre de 2021");
      expect(article.querySelectorAll('a[href="' + market + '"]')).toHaveLength(
        isIos ? 0 : 1
      );
    } finally {
      await result.cleanup();
    }
  }
);

it("preserves contact links and the postal address after a browser language change", () => {
  const prefs = jest
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["en-US"]);
  render(<AboutContactUs />);
  const article = screen.getByRole("article");
  const destinations = () =>
    within(article)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"))
      .sort();
  const before = destinations();
  const address = article.querySelector("address")?.innerHTML;
  prefs.mockReturnValue(["zh-Hant"]);
  act(() => {
    globalThis.dispatchEvent(new Event("languagechange"));
  });
  expect(article).toHaveAttribute("lang", "zh-Hant");
  expect(destinations()).toEqual(before);
  expect(article.querySelector("address")?.innerHTML).toEqual(address);
});
it("keeps each UTC checkpoint paired with its full translated outcome", () => {
  jest.spyOn(navigator, "languages", "get").mockReturnValue(["fr-FR"]);
  render(<AboutApply />);
  const article = screen.getByRole("article");
  for (const key of [
    "about.apply.checkpoint.mint.wednesday",
    "about.apply.checkpoint.mint.friday",
    "about.apply.checkpoint.mint.monday",
  ] as const) {
    expect(article.textContent).toContain(t("fr-FR", key));
  }
  expect(article).not.toHaveTextContent(/minted (Monday|Wednesday|Friday)/);
});
