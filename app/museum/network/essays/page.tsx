import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { CatalogueEssay } from "@/lib/museum/catalogue/types";
import {
  ReadingHeader,
  ReadingPage,
  ReadingUnavailable,
} from "../_reading/ReadingParts";
import { museumDate } from "../_reading/museumText";
import { essayExcerpt, sortEssays } from "./essayList";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.essays.title"),
  description: t(locale, "museum.catalogue.essays.description"),
  path: museumRoutes.essays,
});

/** One essay: its title, the date it was published, its first sentence. */
function EssayEntry({ essay }: Readonly<{ essay: CatalogueEssay }>) {
  const date = museumDate(essay.text.published);
  const excerpt = essayExcerpt(essay);
  return (
    <li className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-6">
      <h2 className="tw-m-0 tw-text-xl tw-font-semibold tw-leading-8">
        <Link href={essay.href} prefetch={false} className={LIST_LINK}>
          {essay.title}
        </Link>
      </h2>
      {date === null ? null : (
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-400">
          <time dateTime={essay.text.published ?? ""}>{date}</time>
        </p>
      )}
      {excerpt === null ? null : (
        <p className="tw-m-0 tw-mt-2 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
          {excerpt}
        </p>
      )}
    </li>
  );
}

export default async function EssaysPage() {
  await connection();
  const title = t(locale, "museum.catalogue.essays.title");
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return <ReadingUnavailable title={title} retryHref={museumRoutes.essays} />;
  }
  const essays = sortEssays(state.catalogue.essays);

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          { label: title, href: museumRoutes.essays },
        ]}
      />
      <ReadingHeader title={title} />
      {essays.length === 0 ? null : (
        <ol className="tw-m-0 tw-max-w-4xl tw-list-none tw-p-0">
          {essays.map((essay) => (
            <EssayEntry key={essay.slug} essay={essay} />
          ))}
        </ol>
      )}
    </ReadingPage>
  );
}
