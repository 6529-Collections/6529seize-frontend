"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import "@/i18n/namespaces/stream-sepolia";

const labels = {
  notice: "streamSepolia.notice",
  back: "stream.dev.title",
  eyebrow: "streamSepolia.eyebrow",
} as const;

export default function StreamToolsLabel({
  label,
}: {
  readonly label: keyof typeof labels;
}) {
  const locale = useBrowserLocale();
  return t(locale, labels[label]);
}
