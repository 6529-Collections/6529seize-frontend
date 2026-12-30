import {
  getAiModelLine,
  getAiScore,
  getMeasuredHardware,
  getMeasuredNote,
  isOriginalModelScore,
  type AiModel,
} from "@/lib/ai-page/models";

/** Resolve registry details on the server. The browser only formats the card. */
export function getModelCardData(model: AiModel) {
  return {
    id: model.id,
    name: model.name,
    publisher: model.publisher,
    packagedBy: model.packagedBy,
    line: getAiModelLine(model),
    parameters: model.parameters?.text,
    contextLength: model.contextLength?.text,
    inputs: model.inputs,
    outputs: model.outputs,
    license: {
      name: model.license.name,
      class: model.license.class,
      summary: model.license.summary,
      url: model.license.url,
      territoriesExcluded: model.license.territoriesExcluded,
    },
    sourceUrl: model.source.url,
    refusalNote: model.refusalsRemoved?.note,
    runsToday: model.runsToday,
    today: {
      can: model.today.can,
      whyNot: model.today.whyNot,
      note: model.today.note,
    },
    variants: model.variants.map((variant) => ({
      entry: variant.entry,
      format: variant.format,
      quantization: variant.quantization,
      sizeGB: variant.sizeGB,
      bytes: variant.bytes,
      memoryGB: variant.memoryGB,
      runsToday: variant.runsToday,
      whyNot: variant.whyNot,
      part: variant.part,
    })),
    benchmarks: model.benchmarks.map((benchmark) => ({
      name: benchmark.name,
      source: benchmark.source,
      note: benchmark.note,
      score: getAiScore(benchmark),
      original: isOriginalModelScore(benchmark),
      lowerIsBetter: benchmark.lowerIsBetter,
    })),
    measured: model.measured.map((run) => ({
      date: run.date,
      hardware: getMeasuredHardware(run),
      note: getMeasuredNote(run),
      tokensPerSecond: run.tokensPerSecond,
      tokensPerSecondMin: run.tokensPerSecondMin,
      tokensPerSecondMax: run.tokensPerSecondMax,
      result: run.result,
    })),
  };
}

export type ModelCardData = ReturnType<typeof getModelCardData>;
