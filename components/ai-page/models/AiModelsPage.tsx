import {
  getAiModelCounts,
  getAiModelFacets,
  getAiModelSections,
  type AiModelSection,
} from "@/lib/ai-page/models";
import AiModelCard from "./AiModelCard";
import AiModelsContent, { type AiSectionData } from "./AiModelsContent";
function viewSection(section: AiModelSection): AiSectionData {
  return {
    id: section.id,
    title: section.title,
    line: section.line,
    runnable: section.runnable,
    rows: section.models.map((model) => {
      const smallest = model.variants.reduce((a, b) =>
        b.memoryGB < a.memoryGB ? b : a
      );
      return {
        id: model.id,
        name: model.name,
        maker: model.publisher,
        size: smallest.sizeGB,
        bytes: smallest.bytes,
        memory: smallest.memoryGB,
        facets: getAiModelFacets(model),
      };
    }),
  };
}

/**
 * /ai/models: every model in the 6529 AI registry by section, with a
 * search, filters, an order, and a table to compare them.
 */
export default function AiModelsPage({
  version,
}: {
  /** The newest release's version, for the eyebrow. */
  readonly version: string | undefined;
}) {
  const counts = getAiModelCounts();
  const sections = getAiModelSections();
  const cards = Object.fromEntries(
    sections.flatMap((section) =>
      section.models.map((model) => [
        model.id,
        <AiModelCard key={model.id} model={model} />,
      ])
    )
  );
  return (
    <AiModelsContent
      version={version}
      counts={{
        models: counts.models,
        modelsRunnableToday: counts.modelsRunnableToday,
      }}
      sections={sections.map(viewSection)}
      cards={cards}
    />
  );
}
