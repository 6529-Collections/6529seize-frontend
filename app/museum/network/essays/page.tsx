import { ChevronDownIcon } from "@heroicons/react/20/solid";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { FOCUS_RING, LIST_LINK } from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { ReactNode } from "react";
import {
  ReadingHeader,
  ReadingPage,
  ReadingUnavailable,
} from "../_reading/ReadingParts";
import { essaySections, type EssayEntry, type EssayKind } from "./essayList";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.essays.title"),
  description: t(locale, "museum.catalogue.essays.description"),
  path: museumRoutes.essays,
});

const KIND_KEYS: Readonly<Record<EssayKind, MessageKey>> = {
  essay: "museum.catalogue.essays.kind.essay",
  acquisition: "museum.catalogue.essays.kind.acquisition",
};

/**
 * The studies' disclosure, in the Museum's quiet button style (QUIET_BUTTON)
 * at full width: a bordered row with its label inset and the chevron at the
 * end, so it reads as a control at rest.
 */
const STUDIES_TOGGLE = `tw-flex tw-min-h-12 tw-w-full tw-cursor-pointer tw-list-none tw-items-center tw-justify-between tw-gap-3 tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-black/60 tw-px-4 tw-py-2 tw-text-base tw-font-semibold tw-text-iron-100 hover:tw-border-iron-400 hover:tw-text-white [&::-webkit-details-marker]:tw-hidden ${FOCUS_RING}`;

/**
 * One essay: its title, then what kind of text it is and the page it is part
 * of (each only where there is one), then its summary. No entry shows a date.
 */
function EssayItem({ entry }: Readonly<{ entry: EssayEntry }>) {
  const kind = entry.kind === null ? null : t(locale, KIND_KEYS[entry.kind]);
  const within =
    entry.within === null
      ? null
      : t(locale, "museum.catalogue.essays.within", { page: entry.within });
  return (
    <li className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-6">
      <h3 className="tw-m-0 tw-text-lg tw-font-semibold tw-leading-7 sm:tw-text-xl sm:tw-leading-8">
        <Link href={entry.href} prefetch={false} className={LIST_LINK}>
          {entry.title}
        </Link>
      </h3>
      {kind === null && within === null ? null : (
        <p className="tw-m-0 tw-mt-1 tw-flex tw-flex-wrap tw-gap-x-4 tw-text-sm tw-leading-6 tw-text-iron-400">
          {kind === null ? null : (
            <span className="tw-font-medium tw-text-iron-300">{kind}</span>
          )}
          {within === null ? null : <span>{within}</span>}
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

type SectionName = "collection" | "guides" | "research";

/** The page's sections in order: the Collection's essays first, research last. */
const SECTION_ORDER: readonly SectionName[] = [
  "collection",
  "guides",
  "research",
];

const SECTION_TITLE_KEYS: Readonly<Record<SectionName, MessageKey>> = {
  collection: "museum.catalogue.essays.collection",
  guides: "museum.catalogue.essays.guides",
  research: "museum.catalogue.essays.research",
};

/** A section heading's id: `essays-collection`, `essays-guides`, `essays-research`. */
const sectionId = (name: SectionName) => `essays-${name}`;

interface SectionLink {
  /** The section heading's id, without `#`. */
  readonly id: string;
  readonly label: string;
}

/** Links to the page's sections, under the title: one line, wrapping on a phone. */
function SectionIndex({
  sections,
}: Readonly<{ sections: readonly SectionLink[] }>) {
  if (sections.length < 2) return null;
  return (
    <nav
      aria-label={t(locale, "museum.catalogue.work.contents")}
      className="tw-mt-4"
    >
      <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-items-center tw-gap-x-3 tw-p-0 tw-text-sm">
        {sections.map((section, index) => (
          <li key={section.id} className="tw-flex tw-items-center tw-gap-x-3">
            {index === 0 ? null : (
              <span aria-hidden="true" className="tw-text-iron-600">
                ·
              </span>
            )}
            <a
              href={`#${section.id}`}
              className={`tw-inline-flex tw-min-h-11 tw-items-center ${LIST_LINK}`}
            >
              {section.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A section of the page: its heading, one line on what it holds, its essays. */
function EssaySection({
  name,
  purpose,
  children,
}: Readonly<{
  name: SectionName;
  purpose: string;
  children: ReactNode;
}>) {
  const id = sectionId(name);
  return (
    <section aria-labelledby={id} className="tw-mt-14 first:tw-mt-0">
      {/*
        Below sm, 20 px: the 30 px page title stays half again as large, and
        the entries' titles drop to 18 px under it.
      */}
      <h2
        id={id}
        className="tw-m-0 tw-scroll-mt-24 tw-text-xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl"
      >
        {t(locale, SECTION_TITLE_KEYS[name])}
      </h2>
      <p className="tw-m-0 tw-mb-4 tw-mt-3 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
        {purpose}
      </p>
      {children}
    </section>
  );
}

/**
 * The studies of other institutions, last and closed. The label says what a
 * press does: "Show the 27 studies" closed, "Hide the 27 studies" open.
 */
function StudiesDisclosure({
  studies,
  count,
}: Readonly<{ studies: readonly EssayEntry[]; count: string }>) {
  return (
    <details className="tw-group tw-mt-4 tw-max-w-4xl">
      <summary className={STUDIES_TOGGLE}>
        <span className="group-open:tw-hidden">
          {t(locale, "museum.catalogue.essays.showStudies", { count })}
        </span>
        <span className="tw-hidden group-open:tw-inline">
          {t(locale, "museum.catalogue.essays.hideStudies", { count })}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="tw-size-5 tw-shrink-0 tw-text-primary-300 tw-transition-transform tw-duration-200 group-open:tw-rotate-180 motion-reduce:tw-transition-none"
        />
      </summary>
      <div className="tw-mt-4">
        <EssayList entries={studies} />
      </div>
    </details>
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
  // A field of practice and the other research essays stand in view; the
  // disclosure holds exactly the studies its label counts.
  const researchEssays =
    research.intro === null
      ? research.more
      : [research.intro, ...research.more];
  const shown: Readonly<Record<SectionName, boolean>> = {
    collection: collection.length > 0,
    guides: guides.length > 0,
    research: researchEssays.length + research.studies.length > 0,
  };
  const index: SectionLink[] = SECTION_ORDER.filter((name) => shown[name]).map(
    (name) => ({
      id: sectionId(name),
      label: t(locale, SECTION_TITLE_KEYS[name]),
    })
  );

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
      <ReadingHeader title={title}>
        <SectionIndex sections={index} />
      </ReadingHeader>
      {shown.collection ? (
        <EssaySection
          name="collection"
          purpose={t(locale, "museum.catalogue.essays.collectionPurpose")}
        >
          <EssayList entries={collection} />
        </EssaySection>
      ) : null}
      {shown.guides ? (
        <EssaySection
          name="guides"
          purpose={t(locale, "museum.catalogue.essays.guidesPurpose")}
        >
          <EssayList entries={guides} />
        </EssaySection>
      ) : null}
      {shown.research ? (
        <EssaySection
          name="research"
          purpose={t(locale, "museum.catalogue.essays.researchPurpose", {
            count: studyCount,
          })}
        >
          {researchEssays.length === 0 ? null : (
            <EssayList entries={researchEssays} />
          )}
          {research.studies.length === 0 ? null : (
            <StudiesDisclosure studies={research.studies} count={studyCount} />
          )}
        </EssaySection>
      ) : null}
    </ReadingPage>
  );
}
