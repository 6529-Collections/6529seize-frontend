import { compareLocalized } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import type {
  AboutTextClass,
  CatalogueAboutText,
  CatalogueLink,
} from "@/lib/museum/catalogue/types";
import { fitDescription, markdownExcerpt } from "../_reading/museumText";

const locale = DEFAULT_LOCALE;

/** About's groups of texts, in the order the page lists them. */
const GROUPS: readonly {
  documentClass: AboutTextClass;
  heading: MessageKey;
}[] = [
  {
    documentClass: "foundingNote",
    heading: "museum.catalogue.about.texts.foundingNote",
  },
  {
    documentClass: "institutionalStatement",
    heading: "museum.catalogue.about.texts.institutionalStatement",
  },
  {
    documentClass: "museumStandard",
    heading: "museum.catalogue.about.texts.museumStandard",
  },
];

export interface AboutTextGroup {
  readonly documentClass: AboutTextClass;
  readonly heading: MessageKey;
  readonly links: readonly CatalogueLink[];
}

/**
 * The texts on how the Museum works: the founding note, then statements,
 * then standards, each A to Z by title. Groups with no text are left out.
 */
export function aboutTextGroups(
  texts: readonly CatalogueAboutText[]
): AboutTextGroup[] {
  return GROUPS.map(({ documentClass, heading }) => ({
    documentClass,
    heading,
    links: texts
      .filter((text) => text.documentClass === documentClass)
      .sort((left, right) => compareLocalized(locale, left.title, right.title))
      .map((text) => ({ label: text.title, href: text.href })),
  })).filter((group) => group.links.length > 0);
}

/** A 110 to 160 character description of an About text, from its opening. */
export function aboutTextDescription(text: CatalogueAboutText): string {
  const lead = t(locale, "museum.catalogue.about.text.meta", {
    title: text.title,
  });
  const excerpt = markdownExcerpt(text.text.markdown);
  return fitDescription([
    excerpt === null ? null : `${lead} ${excerpt}`,
    excerpt,
    lead,
  ]);
}
