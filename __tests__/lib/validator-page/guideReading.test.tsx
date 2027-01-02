/** @jest-environment node */
import { renderToStaticMarkup } from "react-dom/server";

import ValidatorGuidePage from "@/components/validator-page/ValidatorGuidePage";
import { GuideText } from "@/components/validator-page/ValidatorGuideText";
import ValidatorMarkdown from "@/components/validator-page/ValidatorMarkdown";
import { renderGuideProse } from "@/components/validator-page/validatorGuideProse";
import source from "@/i18n/messages/validatorGuide.en-US.json";
import {
  VALIDATOR_GUIDE_PAGES,
  VALIDATOR_GUIDE_PATHS,
} from "@/lib/validator-page/content/guidePages";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "fr-FR",
}));

jest.mock("@/i18n/localeDictionaries", () => ({
  getLocaleDictionary: () => ({
    "validatorGuide.reading.prose.keepRunning.openValidatorSettingsFileDataFolder":
      "Dans le dossier de données du validateur, ouvrez son fichier de configuration, {code1}.",
    "validatorGuide.reading.prose.shared.releaseLabelsNotice":
      "Non testé. Les libellés sont ceux du code de la version 0.31.0.",
    "validatorGuide.reading.pages.change": "Changer d’ordinateur",
    "validatorGuide.reading.heading.purchase": "Que faut-il acheter ?",
    "validatorGuide.reading.heading.choosePath": "Choisissez un parcours",
    "validatorGuide.reading.startPath": "Commencer le parcours {letter}",
    "validatorGuide.reading.prose.start.timing": "Déjà installé ? {link1}.",
    "validatorGuide.reading.diagram.waitingTitle": "En attente d’activation",
    "validatorGuide.reading.heading.afterSetup": "Après la configuration",
    "validatorGuide.reading.prose.check.votes":
      "{label1}. Vérifiez les votes inclus.",
    "validatorGuide.reading.prose.identity.identityCanClaimChangeHandleOnce":
      "Une identité peut changer de pseudo tous les 30 jours.",
    "validatorGuide.reading.diagram": "Fonctionnement du validateur",
    "validatorGuide.reading.prose.keysAndPrivacy.openTerminal":
      "Ouvrez un terminal ({link1}).",
    "validatorGuide.reading.prose.keysAndPrivacy.type": "Saisissez sans code.",
    "validatorGuide.reading.prose.yourComputer.openDrag":
      "Ouvrez {code1}. Faites glisser {label2} vers {label3}.",
    "validatorGuide.reading.prose.keysAndPrivacy.system": "<b>Système</b>",
  }),
}));

function renderPage(slug: string) {
  const page = VALIDATOR_GUIDE_PAGES.find((item) => item.slug === slug);
  if (!page) throw new Error(`Missing guide page: ${slug}`);
  return renderToStaticMarkup(<ValidatorGuidePage page={page} />);
}

describe("validator guide reading language", () => {
  it("covers every page title, section and path fact", () => {
    const copy = new Set(
      Object.entries(source)
        .filter(([key]) => key.startsWith("validatorGuide.reading."))
        .map(([, value]) => value)
    );
    for (const page of VALIDATOR_GUIDE_PAGES) {
      expect(copy).toContain(page.title);
      expect(copy).toContain(page.navTitle);
      for (const match of page.markdown.matchAll(/^## (.+)$/gm)) {
        expect(copy).toContain(match[1]);
      }
    }
    for (const path of VALIDATOR_GUIDE_PATHS) {
      expect(copy).toContain(path.title);
      expect(copy).toContain(path.summary);
      for (const fact of path.facts) {
        expect(copy).toContain(fact.label);
        expect(copy).toContain(fact.value);
      }
    }
  });

  it("uses the same text for contents and headings without changing anchors", () => {
    const html = renderPage("home-box");
    expect(html).toContain('href="#what-to-buy"');
    expect(html).toContain('id="what-to-buy"');
    expect(html.split('lang="fr-FR">Que faut-il acheter ?')).toHaveLength(3);
  });

  it("keeps path letters, links and the accessible diagram caption", () => {
    const html = renderPage("");
    expect(html).toContain("Choisissez un parcours");
    expect(html).toContain("Fonctionnement du validateur");
    expect(html).toContain("Commencer le parcours A");
    expect(html).toContain('href="/validator/guide/your-computer"');
  });

  it("keeps the activation checklist reachable in a translated guide", () => {
    const start = renderPage("");
    for (const id of [
      "choose-your-path",
      "what-you-need",
      "before-you-start",
    ]) {
      expect(start).toContain(`id="${id}"`);
    }
    expect(start).toContain("Déjà installé ?");
    expect(start).toContain('href="/validator/guide/check#after-setup"');
    expect(start).toContain("En attente d’activation");
    const check = renderPage("check");
    expect(check).toContain('id="after-setup"');
    expect(check).toContain("Après la configuration");
    expect(check).toContain("Chain</strong>");
    expect(check).toContain("Vérifiez les votes inclus.");
  });

  it("distinguishes both handle rules when a translation predates Rule 21", () => {
    const html = renderPage("identity");
    expect(html).toContain('id="handles"');
    expect(html).not.toContain("tous les 30 jours");
    expect(html).toContain(
      'lang="en-US">Under Rule 20, you need 1,000 eligible TDH.'
    );
    expect(html).toContain("after 30 days in your identity");
    expect(html).toContain(
      "imported with your identity from 6529.io count right away"
    );
    expect(html).toContain("You can change your handle every 30 days.");
    expect(html).toContain(
      'lang="en-US">Under Rule 21, you can claim a test handle at any level.'
    );
    expect(html).toContain("T- followed by 8 to 13");
    expect(html).toContain("A regular handle needs Level 6");
    expect(html).toContain("Wallets count without a 30-day wait.");
    expect(html).toContain(
      "wait 7 days before changing it, even if you switch kinds"
    );
  });

  it("uses each translated inline link in just one host sentence", () => {
    const guide = VALIDATOR_GUIDE_PAGES.map((page) => page.markdown).join("\n");
    for (const [key, label] of Object.entries(source)) {
      if (!key.startsWith("validatorGuide.reading.prose.links.")) continue;
      expect(guide.split(`[${label}](`)).toHaveLength(2);
    }
  });

  it("keeps new English copy readable if the source changes", () => {
    expect(renderToStaticMarkup(<GuideText text="New heading" />)).toBe(
      '<span lang="en-US">New heading</span>'
    );
  });
});

describe("validator guide Markdown", () => {
  function render(markdown: string) {
    return renderToStaticMarkup(
      <ValidatorMarkdown markdown={markdown} renderProse={renderGuideProse} />
    );
  }

  it("keeps destinations, inline code and app controls in the original nodes", () => {
    const html = render(
      [
        "Open a terminal ([Help](#terminal)).",
        "",
        "- Open the `.dmg`. Drag **Example** to **Applications**.",
      ].join("\n")
    );
    expect(html).toContain("Ouvrez un terminal");
    expect(html).toContain('href="#terminal"');
    expect(html).toContain("Faites glisser");
    expect(html).toContain(".dmg</code>");
    expect(html).toContain("Example</strong>");
    expect(html).toContain("Applications</strong>");
  });

  it("reuses translated page names inside links without rewriting the target", () => {
    const html = render(
      "Open a terminal ([Change computers](/validator/guide/new-computer))."
    );
    expect(html).toContain("Ouvrez un terminal");
    expect(html).toMatch(
      /<a [^>]*href="\/validator\/guide\/new-computer"[^>]*><span lang="fr-FR">Changer d’ordinateur<\/span><\/a>/
    );
  });

  it("translates a tight list introduction without changing code or nested instructions", () => {
    const html = renderPage("keep-running");
    expect(html).toContain("Dans le dossier de données du validateur");
    expect(html).toContain("config.toml</code>");
    expect(html).toContain("Run as administrator</strong>");
    expect(html).toContain("File name</strong>");
    expect(html).toContain("accept_tor = false</code>");
  });

  it("keeps an edited list introduction in English with its nested steps", () => {
    const html = render("1. New step.\n   - **Open** the file.");
    expect(html).toContain("New step.");
    expect(html).toContain("Open</strong>");
    expect(html).not.toContain("Dans le dossier de données du validateur");
  });

  it.each(["new-computer", "several-computers", "ethereum-node"])(
    "keeps the untested-release caveat on %s",
    (slug) => {
      expect(renderPage(slug)).toContain(
        "Non testé. Les libellés sont ceux du code de la version 0.31.0."
      );
    }
  );

  it("keeps English when a translation loses a slot", () => {
    const html = render("Type `example`.");
    expect(html).toContain('lang="en-US">Type ');
    expect(html).toContain("example</code>");
    expect(html).not.toContain("Saisissez sans code.");
  });

  it("inserts table translations as text and leaves fenced code alone", () => {
    const html = render("| System |\n| --- |\n| File |\n\n```\nSystem\n```");
    expect(html).toContain("&lt;b&gt;Système&lt;/b&gt;");
    expect(html).toContain("System\n</code>");
  });
});
