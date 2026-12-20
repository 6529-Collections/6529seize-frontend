/** @jest-environment node */
import { renderToStaticMarkup } from "react-dom/server";
import AiUsePage from "@/components/ai-page/use/AiUsePage";
import ValidatorPasswordForm from "@/components/validator-page/ValidatorPasswordForm";
import { getAiUseSections, getAiUseIntro } from "@/lib/ai-page/content/use";
import { getAiGuideSystems } from "@/lib/ai-page/content/guide";
import { t } from "@/i18n/messages";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import "@/i18n/namespaces/ai-download";
import "@/i18n/namespaces/validator-files";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "es-ES",
}));

describe("Public release content", () => {
  it.each(MESSAGE_LOCALES)(
    "keeps section anchors, commands and installer examples for %s",
    (locale) => {
      const en = getAiUseSections("en-US");
      const sections = getAiUseSections(locale);
      expect(sections.map((s) => s.id)).toEqual(en.map((s) => s.id));
      const commandText = (list: typeof en) =>
        list.flatMap((s) =>
          s.blocks.flatMap((b) => (b.kind === "code" ? [b.code] : []))
        );
      expect(commandText(sections)).toEqual(commandText(en));
      const intro = getAiUseIntro(locale)[0];
      expect(intro?.kind === "p" && intro.text).toContain("](/ai/guide)");
      const getCode = (l: typeof locale) =>
        getAiGuideSystems(undefined, l).flatMap((system) =>
          system.steps.flatMap((step) => step.code?.map((c) => c.code) ?? [])
        );
      expect(getCode(locale)).toEqual(getCode("en-US"));
    }
  );
  it("uses translated titles while linking to the original section", () => {
    const heading = t("es-ES", "ai.use.signInToThePage.title1");
    expect(heading).not.toBe(t("en-US", "ai.use.signInToThePage.title1"));
    const html = renderToStaticMarkup(<AiUsePage version={undefined} />);
    expect(html).toContain('lang="es-ES"');
    expect(html).toContain(heading);
    expect(html).toContain('id="sign-in-to-the-page"');
    expect(html).toContain('href="#sign-in-to-the-page"');
  });
  it("localizes public validation and preserves the error association", () => {
    const html = renderToStaticMarkup(
      <ValidatorPasswordForm nextPath="/validator" notice="wrong" />
    );
    expect(html).toContain(t("es-ES", "validator.access.password"));
    expect(html).toContain(t("es-ES", "validator.access.wrong"));
    expect(html).toContain('aria-describedby="validator-password-notice"');
    expect(html).toContain('id="validator-password-notice"');
    expect(html).toContain('aria-invalid="true"');
  });
});
