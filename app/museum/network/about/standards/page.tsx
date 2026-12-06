import type { Metadata } from "next";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import {
  LinkList,
  ReadingHeader,
  ReadingPage,
  ReadingUnavailable,
} from "../../_reading/ReadingParts";
import { standardLinks } from "../aboutTexts";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.about.standards.title"),
  description: t(locale, "museum.catalogue.about.standards.description"),
  path: museumRoutes.aboutStandards,
});

/** The Museum's standards, A to Z, each on its own page under About. */
export default async function MuseumStandardsPage() {
  await connection();
  const title = t(locale, "museum.catalogue.about.standards.title");
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return (
      <ReadingUnavailable
        title={title}
        retryHref={museumRoutes.aboutStandards}
      />
    );
  }
  const links = standardLinks(state.catalogue.aboutTexts);
  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.about.title"),
            href: museumRoutes.about,
          },
          { label: title, href: museumRoutes.aboutStandards },
        ]}
      />
      <ReadingHeader title={title}>
        <p className="tw-m-0 tw-mt-5 tw-text-lg tw-leading-8 tw-text-iron-200">
          {t(locale, "museum.catalogue.about.standards.intro")}
        </p>
      </ReadingHeader>
      <LinkList links={links} linkClassName={LIST_LINK} />
    </ReadingPage>
  );
}
