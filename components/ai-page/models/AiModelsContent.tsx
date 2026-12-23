"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import AiModelCard from "./AiModelCard";
import type { ModelCardData } from "./modelCardData";
import Link from "next/link";

import { formatNumber } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import ValidatorFold from "@/components/validator-page/ValidatorFold";
import { LINK } from "@/components/validator-page/validatorStyles";
import AiPageFrame, { AI_MUTED } from "../AiPageFrame";
import InlineText from "../InlineText";
import { formatGB } from "./formatGB";
import AiModelsView, {
  type AiModelsSection,
  type AiModelsText,
} from "./AiModelsView";

const sectionKeys: Readonly<
  Partial<Record<string, readonly [MessageKey, MessageKey]>>
> = {
  "chat-small": [
    "ai.models.sections.chatSmall.title",
    "ai.models.sections.chatSmall.line",
  ],
  "chat-medium": [
    "ai.models.sections.chatMedium.title",
    "ai.models.sections.chatMedium.line",
  ],
  "chat-large": [
    "ai.models.sections.chatLarge.title",
    "ai.models.sections.chatLarge.line",
  ],
  "chat-very-large": [
    "ai.models.sections.chatVeryLarge.title",
    "ai.models.sections.chatVeryLarge.line",
  ],
  coding: ["ai.models.sections.coding.title", "ai.models.sections.coding.line"],
  vision: ["ai.models.sections.vision.title", "ai.models.sections.vision.line"],
  documents: [
    "ai.models.sections.documents.title",
    "ai.models.sections.documents.line",
  ],
  security: [
    "ai.models.sections.security.title",
    "ai.models.sections.security.line",
  ],
  uncensored: [
    "ai.models.sections.uncensored.title",
    "ai.models.sections.uncensored.line",
  ],
  "speech-to-text": [
    "ai.models.sections.speechToText.title",
    "ai.models.sections.speechToText.line",
  ],
  "text-to-speech": [
    "ai.models.sections.textToSpeech.title",
    "ai.models.sections.textToSpeech.line",
  ],
  "image-generation": [
    "ai.models.sections.imageGeneration.title",
    "ai.models.sections.imageGeneration.line",
  ],
  "video-generation": [
    "ai.models.sections.videoGeneration.title",
    "ai.models.sections.videoGeneration.line",
  ],
  embeddings: [
    "ai.models.sections.embeddings.title",
    "ai.models.sections.embeddings.line",
  ],
  "audio-music": [
    "ai.models.sections.audioMusic.title",
    "ai.models.sections.audioMusic.line",
  ],
  "computer-vision": [
    "ai.models.sections.computerVision.title",
    "ai.models.sections.computerVision.line",
  ],
  robotics: [
    "ai.models.sections.robotics.title",
    "ai.models.sections.robotics.line",
  ],
  "text-tools": [
    "ai.models.sections.textTools.title",
    "ai.models.sections.textTools.line",
  ],
  other: ["ai.models.sections.other.title", "ai.models.sections.other.line"],
};
export type AiSectionData = Omit<AiModelsSection, "count" | "rows"> & {
  readonly runnable: number;
  readonly rows: readonly (Omit<
    AiModelsSection["rows"][number],
    "size" | "memory"
  > & {
    readonly size: number;
    readonly memory: number;
    readonly bytes: number;
  })[];
};
function choices(locale: MessageLocale, which: "reads" | "makes") {
  return {
    label: t(locale, `ai.models.filter.${which}`),
    choices: {
      any: t(locale, `ai.models.filter.${which}.any`),
      text: t(locale, `ai.models.filter.${which}.text`),
      image: t(locale, `ai.models.filter.${which}.image`),
      audio: t(locale, `ai.models.filter.${which}.audio`),
    },
  };
}

function viewText(locale: MessageLocale): AiModelsText {
  return {
    label: t(locale, "ai.models.filter.label"),
    search: t(locale, "ai.models.filter.search"),
    runs: t(locale, "ai.models.filter.runs"),
    reads: choices(locale, "reads"),
    makes: choices(locale, "makes"),
    memory: t(locale, "ai.models.filter.memory"),
    anySize: t(locale, "ai.models.filter.anySize"),
    upTo: [8, 16, 24, 48, 80].map((size) =>
      t(locale, "ai.models.filter.upTo", {
        size: formatGB(size, undefined, locale),
      })
    ),
    memoryHint: t(locale, "ai.models.filter.memoryHint"),
    sort: t(locale, "ai.models.sort.label"),
    sorts: {
      memory: t(locale, "ai.models.sort.memory"),
      newest: t(locale, "ai.models.sort.newest"),
      name: t(locale, "ai.models.sort.name"),
    },
    view: t(locale, "ai.models.view.label"),
    views: {
      cards: t(locale, "ai.models.view.cards"),
      table: t(locale, "ai.models.view.table"),
    },
    section: t(locale, "ai.models.filter.section"),
    sections: t(locale, "ai.models.jump"),
    count: t(locale, "ai.models.filter.count", {
      shown: "{shown}",
      total: "{total}",
    }),
    clear: t(locale, "ai.models.filter.clear"),
    none: t(locale, "ai.models.filter.none"),
    legend: t(locale, "ai.models.legend"),
    filters: t(locale, "ai.models.filter.title"),
    filtersCount: t(locale, "ai.models.filter.button", { count: "{count}" }),
    showCount: t(locale, "ai.models.filter.show", { shown: "{shown}" }),
    table: {
      model: t(locale, "ai.models.table.model"),
      maker: t(locale, "ai.models.table.maker"),
      size: t(locale, "ai.models.table.size"),
      memory: t(locale, "ai.models.table.memory"),
      memoryShort: t(locale, "ai.models.table.memoryShort"),
      memoryNote: t(locale, "ai.models.table.memoryNote"),
      inApp: t(locale, "ai.models.table.inApp"),
      inAppShort: t(locale, "ai.models.table.inAppShort"),
      yes: t(locale, "ai.models.card.inApp"),
      no: t(locale, "ai.models.card.notYet"),
      open: t(locale, "ai.models.table.open"),
    },
  };
}

function sectionCount(locale: MessageLocale, section: AiSectionData): string {
  return section.runnable > 0
    ? t(locale, "ai.models.section.count", {
        models: formatNumber(locale, section.rows.length),
        runnable: formatNumber(locale, section.runnable),
      })
    : t(locale, "ai.models.section.countNone", {
        models: formatNumber(locale, section.rows.length),
      });
}

export default function AiModelsContent({
  version,
  counts,
  sections,
  cards,
}: {
  readonly version: string | undefined;
  readonly counts: {
    readonly models: number;
    readonly modelsRunnableToday: number;
  };
  readonly sections: readonly AiSectionData[];
  readonly cards: readonly ModelCardData[];
}) {
  const locale = useBrowserLocale();
  const localizedCards = Object.fromEntries(
    cards.map((model) => [
      model.id,
      <AiModelCard key={model.id} model={model} locale={locale} />,
    ])
  );
  const translated = sections.map((section) => {
    const keys = sectionKeys[section.id];
    return {
      id: section.id,
      title: keys ? t(locale, keys[0]) : section.title,
      line: keys ? t(locale, keys[1]) : section.line,
      count: sectionCount(locale, section),
      rows: section.rows.map((row) => ({
        ...row,
        size: formatGB(row.size, row.bytes, locale),
        memory: formatGB(row.memory, undefined, locale),
      })),
    };
  });
  return (
    <AiPageFrame
      locale={locale}
      current="models"
      wide
      eyebrow={t(locale, "ai.models.eyebrow")}
      version={version}
      title={t(locale, "ai.models.title")}
      lead={t(locale, "ai.models.lead", {
        models: formatNumber(locale, counts.models),
        runnable: formatNumber(locale, counts.modelsRunnableToday),
      })}
    >
      <div className="tw-mt-6">
        <ValidatorFold
          id="how-to-read"
          title={t(locale, "ai.models.howToRead")}
          small
        >
          <ul className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-pl-5">
            {(
              [
                "ai.models.howToRead.today",
                "ai.models.howToRead.memory",
                "ai.models.howToRead.scores",
                "ai.models.howToRead.measured",
                "ai.models.howToRead.order",
              ] as const
            ).map((key) => (
              <li key={key} className={`${AI_MUTED} marker:tw-text-iron-600`}>
                <InlineText text={t(locale, key)} />
              </li>
            ))}
          </ul>
        </ValidatorFold>
        <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-leading-6">
          <Link href="/ai/models/pinned" className={LINK}>
            {t(locale, "ai.models.pinnedLink")}
          </Link>
        </p>
      </div>
      <div className="tw-mt-8 tw-min-w-0">
        <AiModelsView
          sections={translated}
          cards={localizedCards}
          locale={locale}
          text={viewText(locale)}
        />
      </div>
    </AiPageFrame>
  );
}
