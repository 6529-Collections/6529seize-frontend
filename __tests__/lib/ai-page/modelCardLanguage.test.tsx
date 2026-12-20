import { act, fireEvent, render, screen, within } from "@testing-library/react";
import AiModelsContent from "@/components/ai-page/models/AiModelsContent";
import { getModelCardData } from "@/components/ai-page/models/modelCardData";
import { formatGB } from "@/components/ai-page/models/formatGB";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { loadLocaleMessages, t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { getAiModelFacets, getAiModelSections } from "@/lib/ai-page/models";

afterEach(() => {
  act(() => saveLanguagePreference(null));
});

it("keeps a model open while its labels, controls and sizes follow the interface", async () => {
  const section = getAiModelSections().find(({ models }) => models.length > 0);
  const model = section?.models[0];
  const variant = model?.variants[0];
  if (!section || !model || !variant) throw new Error("Missing model fixture");
  const card = getModelCardData(model);
  saveLanguagePreference("en-US");
  render(
    <AiModelsContent
      version={undefined}
      counts={{ models: 1, modelsRunnableToday: Number(model.runsToday) }}
      cards={[card]}
      sections={[
        {
          id: section.id,
          title: section.title,
          line: section.line,
          runnable: Number(model.runsToday),
          rows: [
            {
              id: model.id,
              name: model.name,
              maker: model.publisher,
              size: variant.sizeGB,
              bytes: variant.bytes,
              memory: variant.memoryGB,
              facets: getAiModelFacets(model),
            },
          ],
        },
      ]}
    />
  );

  const article = screen.getByRole("article", { name: model.name });
  const details = within(article).getByRole("button", {
    name: `${t("en-US", "ai.models.card.details")} ${model.name}`,
  });
  fireEvent.click(details);
  for (const locale of MESSAGE_LOCALES) {
    await loadLocaleMessages(locale);
    act(() => saveLanguagePreference(locale));
    expect(article).toHaveAttribute("lang", locale);
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(details).toHaveAccessibleName(
      `${t(locale, "ai.models.card.hideDetails")} ${model.name}`
    );
    expect(article).toHaveTextContent(t(locale, "ai.models.card.license"));
    expect(article.textContent).toContain(
      formatGB(variant.sizeGB, variant.bytes, locale)
    );
    expect(within(article).getByText(card.line)).toHaveAttribute(
      "lang",
      "en-US"
    );
    expect(
      within(article).getByRole("link", { name: model.publisher })
    ).toHaveAttribute("href", model.source.url);
  }
});
