"use client";

import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { AboutSection } from "@/types/enums";
import { getAboutSectionDocumentTitle } from "./about.routes";

export default function AboutDocumentTitle({
  section,
}: {
  readonly section: AboutSection;
}) {
  const browserLocale = useBrowserLocale();
  const locale =
    section === AboutSection.MINTING || section === AboutSection.TECH
      ? browserLocale
      : DEFAULT_LOCALE;
  useSetTitle(
    t(locale, "about.contents.documentTitle", {
      section: getAboutSectionDocumentTitle(section, locale),
    })
  );
  return null;
}
