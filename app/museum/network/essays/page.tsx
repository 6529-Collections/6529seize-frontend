import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { FOCUS_RING, LIST_LINK } from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { ReactNode } from "react";
import {
  ReadingHeader,
  ReadingPage,
  ReadingUnavailable,
} from "../_reading/ReadingParts";
import { essaySections, type EssayEntry } from "./essayList";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.essays.title"),
  description: t(locale, "museum.catalogue.essays.description"),
  path: museumRoutes.essays,
});

/**
 * One essay: its title, the page it is part of when it lives on an
 * acquisition or series page, the date it was published, and its summary.
 */
function EssayItem({ entry }: Readonly<{ entry: EssayEntry }>) {
  return (
    <li className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-6">
      <h3 className="tw-m-0 tw-text-xl tw-font-semibold tw-leading-8">
        <Link href={entry.href} prefetch={false} className={LIST_LINK}>
          {entry.title}
        </Link>
      </h3>
      {entry.within === null && entry.published === null ? null : (
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-400">
          {entry.within === null
            ? entry.published
            : t(locale, "museum.catalogue.essays.within", {
                page: entry.within,
              })}
        </p>
      )}
      {entry.summary === null ? null : (
        <p className="tw-m-0 tw-mt-2 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
          {entry.summary}
        </p>
      )}
    </li>
  );
}

function EssayList({ entries }: Readonly<{ entries: readonly EssayEntry[] }>) {
  return (
    <ol className="tw-m-0 tw-max-w-4xl tw-list-none tw-p-0">
      {entries.map((entry) => (
        <EssayItem key={entry.key} entry={entry} />
      ))}
    </ol>
  );
}

/** A section of the page: its heading, one line on what it holds, its essays. */
function EssaySection({
  id,
  title,
  purpose,
  children,
}: Readonly<{
  id: string;
  title: string;
  purpose: string;
  children: ReactNode;
}>) {
  return (
    <section aria-labelledby={id} className="tw-mt-14 first:tw-mt-0">
      <h2
        id={id}
        className="tw-m-0 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl"
      >
        {title}
      </h2>
      <p className="tw-m-0 tw-mb-4 tw-mt-3 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
        {purpose}
      </p>
      {children}
    </section>
  );
}

export default async function EssaysPage() {
  await connection();
  const title = t(locale, "museum.catalogue.essays.title");
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return <ReadingUnavailable title={title} retryHref={museumRoutes.essays} />;
  }
  const { collection, guides, research } = essaySections(state.catalogue);
  const studyCount = formatInteger(locale, research.studies.length);
  const hasResearch =
    research.intro !== null ||
    research.studies.length > 0 ||
    research.more.length > 0;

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
      {collection.length === 0 ? null : (
        <EssaySection
          id="essays-collection"
          title={t(locale, "museum.catalogue.essays.collection")}
          purpose={t(locale, "museum.catalogue.essays.collectionPurpose")}
        >
          <EssayList entries={collection} />
        </EssaySection>
      )}
      {guides.length === 0 ? null : (
        <EssaySection
          id="essays-guides"
          title={t(locale, "museum.catalogue.essays.guides")}
          purpose={t(locale, "museum.catalogue.essays.guidesPurpose")}
        >
          <EssayList entries={guides} />
        </EssaySection>
      )}
      {hasResearch ? (
        <EssaySection
          id="essays-research"
          title={t(locale, "museum.catalogue.essays.research")}
          purpose={t(locale, "museum.catalogue.essays.researchPurpose", {
            count: studyCount,
          })}
        >
          {research.intro === null ? null : (
            <EssayList entries={[research.intro]} />
          )}
          {research.studies.length + research.more.length === 0 ? null : (
            // Last and closed: the studies of other institutions are read
            // after the Museum's own essays and guides. A noun label and a
            // turning chevron read right open or closed.
            <details className="tw-group tw-max-w-4xl tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800">
              <summary
                className={`tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-gap-3 tw-py-4 tw-text-base tw-font-semibold tw-text-iron-100 hover:tw-text-iron-50 [&::-webkit-details-marker]:tw-hidden ${FOCUS_RING}`}
              >
                <span>
                  {t(locale, "museum.catalogue.essays.showStudies", {
                    count: studyCount,
                  })}
                </span>
                <span
                  aria-hidden="true"
                  className="tw-text-primary-300 tw-transition-transform tw-duration-200 group-open:tw-rotate-180 motion-reduce:tw-transition-none"
                >
                  ▾
                </span>
              </summary>
              <EssayList entries={[...research.studies, ...research.more]} />
            </details>
          )}
        </EssaySection>
      ) : null}
    </ReadingPage>
  );
}
