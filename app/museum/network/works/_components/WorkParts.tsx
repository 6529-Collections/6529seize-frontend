import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { RecordProof } from "@/components/museum/catalogue/RecordProof";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  CatalogueLink,
  CataloguePlatformProject,
  CatalogueRecordLine,
  CatalogueSource,
  RecordProof as Proof,
} from "@/lib/museum/catalogue/types";
import {
  formatCatalogueDate,
  platformProjectParts,
  recordLineLabel,
} from "../_lib/workFacts";
import { CatalogueTextBody, catalogueTextLayout } from "./CatalogueTextBody";

/**
 * Layout pieces the Work and Series pages share, in the visual language of
 * the on-chain Museum pages.
 */

const locale = DEFAULT_LOCALE;

const SECTION_HEADING =
  "tw-m-0 tw-mb-6 tw-scroll-mt-24 tw-break-words tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";

/**
 * Headings inside a section's text sit one step below the section heading:
 * a text's own headings never match the page's.
 */
const NESTED_HEADINGS =
  "[&_h3]:tw-scroll-mt-24 [&_h3]:tw-text-xl [&_h3]:tw-leading-snug [&_h4]:tw-scroll-mt-24 [&_h4]:tw-text-lg [&_h4]:tw-leading-snug";

/**
 * A titled section; the title is a noun in sentence case. A section of
 * work cards passes `nestedHeadings={false}` so card captions keep their
 * own size.
 */
export function Section({
  id,
  title,
  children,
  nestedHeadings = true,
}: Readonly<{
  id: string;
  title: string;
  children: ReactNode;
  nestedHeadings?: boolean;
}>) {
  return (
    <section aria-labelledby={id} className="tw-mb-14 tw-min-w-0">
      <h2 id={id} className={SECTION_HEADING}>
        {title}
      </h2>
      <div className={`tw-min-w-0 ${nestedHeadings ? NESTED_HEADINGS : ""}`}>
        {children}
      </div>
    </section>
  );
}

/**
 * The Record block's grid: the same label column as `RecordProof`, so every
 * Record row's value starts at one edge.
 */
const RECORD_GRID =
  "tw-m-0 tw-grid tw-grid-cols-1 tw-gap-x-6 tw-gap-y-1 tw-text-sm tw-leading-6 sm:tw-grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)] sm:tw-gap-y-2";

export interface Fact {
  readonly label: string;
  readonly value: ReactNode;
}

function FactList({ facts }: Readonly<{ facts: readonly Fact[] }>) {
  if (facts.length === 0) return null;
  return (
    <dl className={RECORD_GRID}>
      {facts.map((fact, index) => (
        <div key={fact.label} className="tw-contents">
          <dt
            className={`tw-text-iron-400 sm:tw-mt-0 ${index === 0 ? "" : "tw-mt-2"}`}
          >
            {fact.label}
          </dt>
          <dd className="tw-m-0 tw-min-w-0 tw-break-words tw-text-iron-100">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A platform project in words, its contract's address short on screen and
 * in full on hover and for screen readers.
 */
function ProjectWords({
  project,
}: Readonly<{ project: CataloguePlatformProject }>) {
  const parts = platformProjectParts<ReactNode>(
    project,
    (short, full) => (
      <>
        <span aria-hidden="true" title={full}>
          {short}
        </span>
        <span className="tw-sr-only"> {full}</span>
      </>
    ),
    { wholeUnits: true }
  );
  return (
    <>
      {parts.map((part, index) => (
        // The parts are a fixed template's pieces, in order.
        <Fragment key={index}>{part}</Fragment>
      ))}
    </>
  );
}

/** The Record block's Project row; none when the record names no project. */
export function projectFacts(
  project: CataloguePlatformProject | null | undefined
): Fact[] {
  if (project === null || project === undefined) return [];
  return [
    {
      label: t(locale, "museum.catalogue.work.record.project"),
      value: <ProjectWords project={project} />,
    },
  ];
}

/** The project line under a page title; nothing when the record names no project. */
export function ProjectLine({
  project,
}: Readonly<{ project: CataloguePlatformProject | null | undefined }>) {
  if (project === null || project === undefined) return null;
  return (
    <p className="tw-m-0 tw-mt-3 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-300 sm:tw-text-base sm:tw-leading-7">
      <ProjectWords project={project} />
    </p>
  );
}

type ListPart =
  | { readonly kind: "link"; readonly link: CatalogueLink }
  | { readonly kind: "separator"; readonly value: string };

/** The list format's pieces, each name paired with its link, in order. */
function linkListParts(links: readonly CatalogueLink[]): ListPart[] {
  const parts = new Intl.ListFormat(locale, {
    style: "long",
    type: "conjunction",
  }).formatToParts(links.map((link) => link.label));
  const result: ListPart[] = [];
  let element = 0;
  for (const part of parts) {
    if (part.type === "element") {
      const link = links[element];
      element += 1;
      if (link !== undefined) result.push({ kind: "link", link });
    } else {
      result.push({ kind: "separator", value: part.value });
    }
  }
  return result;
}

/** Links as a list in words ("Casey Reas and Joshua Davis"), each name a link. */
export function LinkList({
  links,
  className,
}: Readonly<{ links: readonly CatalogueLink[]; className: string }>) {
  return (
    <>
      {linkListParts(links).map((part, index) =>
        part.kind === "separator" ? (
          // The separators are the list format's pieces, in order.
          <Fragment key={`separator-${index}`}>{part.value}</Fragment>
        ) : (
          <Link
            key={`${part.link.href}-${index}`}
            href={part.link.href}
            prefetch={false}
            className={className}
          >
            {part.link.label}
          </Link>
        )
      )}
    </>
  );
}

/** Work cards need room for both the caption and the holding status. */
export function WorkGrid({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="tw-min-w-0 tw-@container/works">
      <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-gap-x-4 tw-gap-y-10 tw-p-0 @[18rem]/works:tw-grid-cols-2 sm:tw-gap-x-6 md:@[30rem]/works:tw-grid-cols-3 xl:@[42rem]/works:tw-grid-cols-4">
        {children}
      </ul>
    </div>
  );
}

function lineSummary(line: CatalogueRecordLine): string {
  const label = line.text?.title ?? recordLineLabel(line);
  return line.date === null
    ? label
    : t(locale, "museum.catalogue.work.record.lineDated", {
        label,
        date: formatCatalogueDate(line.date),
      });
}

/** One record line: collapsed, with its text when it has one, and its proof. */
function RecordLine({
  line,
  index,
  source,
}: Readonly<{
  line: CatalogueRecordLine;
  index: number;
  source: CatalogueSource;
}>) {
  const layout =
    line.text === null
      ? null
      : catalogueTextLayout(line.text, `record-${index}`, { record: true });
  return (
    <li className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-py-1">
      <details>
        <summary
          className={`hover:tw-text-primary-200 tw-cursor-pointer tw-break-words tw-py-2.5 tw-text-sm tw-font-medium tw-leading-6 tw-text-primary-300 ${FOCUS_RING}`}
        >
          {lineSummary(line)}
        </summary>
        <div className={`tw-mt-4 tw-space-y-6 tw-pb-2 ${NESTED_HEADINGS}`}>
          {layout === null ? null : (
            <CatalogueTextBody layout={layout} noteId={`record-${index}`} />
          )}
          <RecordProof proof={line.proof} source={source} />
        </div>
      </details>
    </li>
  );
}

/**
 * The page's Record block, at its foot: facts such as rights, the records
 * about the subject (each collapsed with its proof), and the proof of the
 * subject itself.
 */
export function RecordBlock({
  proof,
  source,
  facts = [],
  lines = [],
}: Readonly<{
  proof: Proof;
  source: CatalogueSource;
  facts?: readonly Fact[];
  lines?: readonly CatalogueRecordLine[];
}>) {
  return (
    <section
      aria-labelledby="record"
      className="tw-mt-16 tw-min-w-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-10"
    >
      <h2 id="record" className={SECTION_HEADING}>
        {t(locale, "museum.catalogue.work.record.heading")}
      </h2>
      <div className="tw-max-w-4xl tw-space-y-8">
        <FactList facts={facts} />
        {lines.length === 0 ? null : (
          <ul
            aria-label={t(locale, "museum.catalogue.work.record.lines")}
            className="tw-m-0 tw-list-none tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-p-0"
          >
            {lines.map((line, index) => (
              <RecordLine
                key={`${line.proof.subjectId}-${index}`}
                line={line}
                index={index}
                source={source}
              />
            ))}
          </ul>
        )}
        <RecordProof proof={proof} source={source} intro />
      </div>
    </section>
  );
}

/** What a visitor gets when the registry cannot be read: a retry, nothing invented. */
export function CatalogueUnavailable({
  retryHref,
}: Readonly<{ retryHref: string }>) {
  return (
    <section
      role="alert"
      className="tw-max-w-3xl tw-rounded-2xl tw-border tw-border-solid tw-border-yellow-400/30 tw-bg-yellow-400/10 tw-p-6"
    >
      <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-text-iron-50">
        {t(locale, "museum.catalogue.collection.unavailable.heading")}
      </h1>
      <p className="tw-m-0 tw-mt-3 tw-text-base tw-leading-7 tw-text-iron-200">
        {t(locale, "museum.catalogue.collection.unavailable.body")}
      </p>
      {/* A plain link: the page reads the registry again on the server. */}
      <a
        href={retryHref}
        className={`tw-mt-5 tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-md tw-border tw-border-solid tw-border-iron-500 tw-px-4 tw-text-sm tw-font-medium tw-text-iron-50 tw-no-underline hover:tw-border-primary-400 ${FOCUS_RING}`}
      >
        {t(locale, "museum.catalogue.collection.unavailable.retry")}
      </a>
    </section>
  );
}
