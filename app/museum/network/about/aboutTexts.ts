import { compareLocalized } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type {
  AboutTextClass,
  Catalogue,
  CatalogueAboutText,
  CatalogueLink,
} from "@/lib/museum/catalogue/types";
import { fitDescription, markdownExcerpt } from "../_reading/museumText";

const locale = DEFAULT_LOCALE;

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

/** One line of "How the Museum works": a kind of text, what it holds, its links. */
export interface WorksGroup {
  readonly key: "foundingNote" | "policies" | "statements" | "standards";
  readonly term: MessageKey;
  readonly body: MessageKey;
  readonly links: readonly CatalogueLink[];
}

const byTitle = (left: { title: string }, right: { title: string }) =>
  compareLocalized(locale, left.title, right.title);

function linksOf(
  texts: readonly CatalogueAboutText[],
  documentClass: AboutTextClass
): CatalogueLink[] {
  return texts
    .filter((text) => text.documentClass === documentClass)
    .sort(byTitle)
    .map((text) => ({ label: text.title, href: text.href }));
}

/**
 * "How the Museum works", one line per kind of text: the founding note, the
 * policies a decision adopted, the statements, and the standards, which are
 * listed on a page of their own. A kind with no text is left out.
 */
export function howTheMuseumWorks(
  catalogue: Pick<Catalogue, "aboutTexts" | "policies">
): WorksGroup[] {
  const standards = linksOf(catalogue.aboutTexts, "museumStandard");
  const groups: WorksGroup[] = [
    {
      key: "foundingNote",
      term: "museum.catalogue.about.page.works.foundingNote.term",
      body: "museum.catalogue.about.page.works.foundingNote.body",
      links: linksOf(catalogue.aboutTexts, "foundingNote"),
    },
    {
      key: "policies",
      term: "museum.catalogue.about.page.works.policies.term",
      body: "museum.catalogue.about.page.works.policies.body",
      links: [...catalogue.policies]
        .sort(byTitle)
        .map((policy) => ({ label: policy.title, href: policy.href })),
    },
    {
      key: "statements",
      term: "museum.catalogue.about.page.works.statements.term",
      body: "museum.catalogue.about.page.works.statements.body",
      links: linksOf(catalogue.aboutTexts, "institutionalStatement"),
    },
    {
      key: "standards",
      term: "museum.catalogue.about.page.works.standards.term",
      body: "museum.catalogue.about.page.works.standards.body",
      links:
        standards.length === 0
          ? []
          : [
              {
                label: t(locale, "museum.catalogue.about.standards.title"),
                href: museumRoutes.aboutStandards,
              },
            ],
    },
  ];
  return groups.filter((group) => group.links.length > 0);
}

/** The standards, A to Z by title, for their own page. */
export function standardLinks(
  texts: readonly CatalogueAboutText[]
): CatalogueLink[] {
  return linksOf(texts, "museumStandard");
}
