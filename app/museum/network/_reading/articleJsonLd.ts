import { absoluteSiteUrl } from "@/components/museum/catalogue/Breadcrumbs";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { isoDay } from "./museumText";

/** schema.org Article for an essay or a policy, published by the Museum. */
export function articleJsonLd({
  headline,
  path,
  description,
  published,
}: {
  readonly headline: string;
  readonly path: string;
  readonly description: string;
  readonly published: string | null;
}): Record<string, unknown> {
  const datePublished = isoDay(published);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline,
    description,
    url: absoluteSiteUrl(path),
    ...(datePublished === null ? {} : { datePublished }),
    publisher: {
      "@type": "Organization",
      name: t(DEFAULT_LOCALE, "museum.catalogue.shell.name"),
      url: absoluteSiteUrl(museumRoutes.home),
    },
  };
}
