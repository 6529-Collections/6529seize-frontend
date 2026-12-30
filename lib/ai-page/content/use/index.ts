import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { getAiUseApi } from "./api";
import { p } from "./blocks";
import { getAiUseEnd } from "./end";
import { getAiUsePage } from "./page";
import type { AiUseBlock, AiUseSection } from "./types";

export type { AiUseBlock } from "./types";

// How to use 6529 AI for real, from 6529 AI's own walk-through of release
// candidate 1 (its use.md): the install on each system, the page, the API
// and the command line, with real pictures and real command output. The
// walk-through's parts about the 6529 AI network are left out, as on the
// other pages. Text may hold **bold** for what the screen shows, *italic*,
// `code`, and [links](/ai).

export function getAiUseLead(locale: MessageLocale): string {
  return t(locale, "ai.use.intro.lead1");
}

export function getAiUseIntro(locale: MessageLocale): readonly AiUseBlock[] {
  return [
    p(
      t(locale, "ai.use.intro.paragraph1", {
        code1: "127.0.0.1",
        link2: "[" + t(locale, "ai.use.intro.paragraph1Link2") + "](/ai/guide)",
      })
    ),
    p(t(locale, "ai.use.intro.paragraph2")),
  ];
}

/** Where the pictures and output come from, under the last section. */
export function getAiUseFootnote(locale: MessageLocale): string {
  return t(locale, "ai.use.intro.footnote1");
}

export function getAiUseSections(
  locale: MessageLocale
): readonly AiUseSection[] {
  return [
    ...getAiUsePage(locale),
    ...getAiUseApi(locale),
    ...getAiUseEnd(locale),
  ];
}
