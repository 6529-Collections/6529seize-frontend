"use client";

import "@/i18n/namespaces/validator-guide";
import "@/i18n/namespaces/chain-identity";
import identityMessages from "@/i18n/messages/chainIdentity.en-US.json";
import type { ReactNode } from "react";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber } from "@/i18n/format";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import source from "@/i18n/messages/validatorGuide.en-US.json";

const captions = {
  eyebrow: "validatorGuide.reading.eyebrow",
  guide: "validatorGuide.reading.guide",
  issues: "validator.guide.issues",
  issuesTitle: "validatorGuide.reading.issuesTitle",
  contents: "validatorGuide.reading.contents",
  diagram: "validatorGuide.reading.diagram",
} as const;

// Match the authored English exactly. An edit must not display a translation
// of the previous wording, and the original text still owns each anchor.
type ReadingKey = Extract<
  keyof typeof source,
  `validatorGuide.reading.${string}`
>;
const handleKeys = [
  "chainIdentity.onboarding.ready",
  "chainIdentity.onboarding.active",
] as const;
const byText = new Map<string, ReadingKey | (typeof handleKeys)[number]>();
for (const key of handleKeys) byText.set(identityMessages[key], key);
for (const id of Object.keys(source)) {
  if (id.startsWith("validatorGuide.reading.")) {
    const key = id as ReadingKey;
    byText.set(source[key], key);
  }
}

function sameSlots(text: string, translated: string) {
  const names = (value: string) =>
    (value.match(/\{\w+\}/g) ?? []).sort().join("");
  return names(text) === names(translated);
}

export function GuideText({
  text,
  slots,
}: {
  readonly text: string;
  readonly slots?: Readonly<Record<string, ReactNode>> | undefined;
}) {
  const locale = useBrowserLocale();
  const key = byText.get(text);
  if (!key) return <span lang="en-US">{text}</span>;
  const lang = getMessageLocale(locale, key);
  const translated = t(lang, key);
  if (!slots) return <span lang={lang}>{translated}</span>;

  // A broken translation must never hide a link or duplicate an instruction.
  const safeLang = sameSlots(text, translated) ? lang : "en-US";
  return <span lang={safeLang}>{tRich<ReactNode>(safeLang, key, slots)}</span>;
}

export function GuideCaption({
  captionKey,
}: {
  readonly captionKey: keyof typeof captions;
}) {
  const locale = useBrowserLocale();
  const key = captions[captionKey];
  return <span lang={getMessageLocale(locale, key)}>{t(locale, key)}</span>;
}

export function GuideMarker({
  kind,
  index,
}: {
  readonly kind: "step" | "path" | "startPath";
  readonly index: number;
}) {
  const locale = useBrowserLocale();
  const key = `validatorGuide.reading.${kind}` as const;
  const lang = getMessageLocale(locale, key);
  const label =
    kind === "step"
      ? t(locale, key, { number: formatNumber(lang, index + 1) })
      : t(locale, key, { letter: String.fromCodePoint(65 + index) });
  return <span lang={lang}>{label}</span>;
}

export function GuideNeighbor({
  direction,
  title,
}: {
  readonly direction: "previous" | "next";
  readonly title: string;
}) {
  const locale = useBrowserLocale();
  const key = `validatorGuide.reading.${direction}` as const;
  const page = byText.get(title);
  const lang =
    page && getMessageLocale(locale, page) === locale
      ? getMessageLocale(locale, key)
      : "en-US";
  const label = page ? t(lang, page) : title;
  return <span lang={lang}>{t(lang, key, { page: label })}</span>;
}
