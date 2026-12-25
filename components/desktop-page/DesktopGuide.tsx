"use client";

import type { ReactNode } from "react";

import ReleaseFigure from "@/components/release-section/ReleaseFigure";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/desktop-download";
import {
  getDesktopGuideLead,
  getDesktopGuideSections,
  type DesktopGuideSection,
} from "@/lib/desktop-releases/content";
import type { DesktopRelease } from "@/lib/desktop-releases/releases";
import DesktopDocPage from "./DesktopDocPage";

/** The guide, with screenshots after the sections that have one. */
export default function DesktopGuide({
  release,
}: {
  readonly release: DesktopRelease | undefined;
}) {
  const locale = useBrowserLocale();
  const figures: Partial<Record<DesktopGuideSection, ReactNode>> = {
    mac: (
      <ReleaseFigure
        src="/desktop/guide-first-launch-mac.webp"
        width={1024}
        height={440}
        alt={t(locale, "desktopPage.guide.figure.mac.alt")}
        caption={t(locale, "desktopPage.guide.figure.mac.caption")}
      />
    ),
    browserSigning: (
      <ReleaseFigure
        src="/desktop/guide-signature-request.webp"
        width={671}
        height={557}
        maxWidth={420}
        alt={t(locale, "desktopPage.guide.figure.signature.alt")}
        caption={t(locale, "desktopPage.guide.figure.signature.caption")}
      />
    ),
  };
  const source = getDesktopGuideSections(release);
  return (
    <DesktopDocPage
      section="guide"
      eyebrow={t(locale, "desktopPage.guide.eyebrow")}
      title={t(locale, "desktopPage.guide.title")}
      lead={getDesktopGuideLead(release, locale)}
      parts={getDesktopGuideSections(release, locale).map((entry, index) => ({
        markdown: entry.markdown,
        sourceMarkdown: source[index]?.markdown,
        after: figures[entry.id],
      }))}
    />
  );
}
