/** @jest-environment node */
import { renderToStaticMarkup } from "react-dom/server";
import ValidatorDocPage from "@/components/validator-page/ValidatorDocPage";
import { GuideCaption } from "@/components/validator-page/ValidatorGuideText";
import { VALIDATOR_KNOWN_ISSUES_MARKDOWN } from "@/lib/validator-page/content/knownIssuesMarkdown";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "fr-FR",
}));

it("translates validator headings without renumbering the report or moving its anchors", () => {
  const html = renderToStaticMarkup(
    <ValidatorDocPage
      section="known-issues"
      eyebrow={<GuideCaption captionKey="issues" />}
      title={<GuideCaption captionKey="issuesTitle" />}
      markdown={VALIDATOR_KNOWN_ISSUES_MARKDOWN}
      withContents
    />
  );
  expect(html).toContain('lang="fr-FR">Problèmes connus de la version de test');
  expect(html).toContain('lang="fr-FR">Sur cette page');
  expect(html).toContain('href="#install-and-download"');
  expect(html).toContain('id="install-and-download"');
  expect(html.split("Installation et téléchargement")).toHaveLength(3);
  expect(html).toContain('start="23"');
  expect(html).toContain("/validator#upgrading");
  expect(html).toContain("WAITING_SOURCE");
});
