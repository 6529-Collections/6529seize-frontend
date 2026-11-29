import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Fragment, type ReactNode } from "react";
import { ArtworkViewer } from "@/components/museum/catalogue/ArtworkViewer";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { decisionLinkName } from "@/components/museum/catalogue/decisionName";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { liveFrameUrl } from "@/components/museum/catalogue/liveFrame";
import { LiveWork } from "@/components/museum/catalogue/LiveWork";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { LIST_LINK, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { workCaptionText } from "@/components/museum/catalogue/WorkCard";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueLink,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";
import {
  CatalogueTextBody,
  catalogueTextLayout,
} from "../_components/CatalogueTextBody";
import {
  CatalogueUnavailable,
  RecordBlock,
  Section,
  type Fact,
} from "../_components/WorkParts";
import {
  artistRecordFor,
  editionText,
  largestImageUrl,
  rightsText,
  safeHttpsUrl,
  workDescription,
  workJsonLd,
  workMetaTitle,
} from "../_lib/workFacts";

const locale = DEFAULT_LOCALE;

interface WorkRouteProps {
  readonly params: Promise<{ workId: string }>;
}

type LoadedWork =
  | { readonly catalogue: Catalogue; readonly work: CatalogueWork }
  | "unavailable"
  | null;

async function loadWork(params: WorkRouteProps["params"]): Promise<LoadedWork> {
  const { workId } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") return "unavailable";
  const { catalogue } = state;
  let work = catalogue.workById(workId);
  if (work === null) {
    try {
      const decoded = decodeURIComponent(workId);
      if (decoded !== workId) work = catalogue.workById(decoded);
    } catch {
      // A malformed escape names no work.
    }
  }
  return work === null ? null : { catalogue, work };
}

export async function generateMetadata({
  params,
}: WorkRouteProps): Promise<Metadata> {
  await connection();
  const loaded = await loadWork(params);
  if (loaded === "unavailable") {
    return museumMetadata({
      title: t(locale, "museum.catalogue.collection.title"),
      description: t(locale, "museum.catalogue.collection.description"),
      path: museumRoutes.collection,
      robots: { index: false },
    });
  }
  if (loaded === null) notFound();
  const { work } = loaded;
  return museumMetadata({
    title: workMetaTitle(work),
    description: workDescription(work),
    path: museumRoutes.work(work.id),
    imageUrl: largestImageUrl(work.image),
    imageAlt: work.image?.altText ?? null,
  });
}

function PageLink({ link }: Readonly<{ link: CatalogueLink }>) {
  return (
    <Link href={link.href} prefetch={false} className={LIST_LINK}>
      {link.label}
    </Link>
  );
}

/** "Casey Reas (American, born 1972)", the name linked to the artist's page. */
function ArtistLine({
  catalogue,
  link,
}: Readonly<{ catalogue: Catalogue; link: CatalogueLink }>) {
  const name = (
    <Link href={link.href} prefetch={false} className={TEXT_LINK}>
      {link.label}
    </Link>
  );
  const dates = artistRecordFor(catalogue, link)?.nationalityAndDates ?? null;
  if (dates === null) return name;
  return (
    <>
      {tRich<ReactNode>(locale, "museum.catalogue.work.artistWithDates", {
        artist: name,
        dates,
      }).map((part, index) => (
        // The parts are a fixed template's pieces, in order.
        <Fragment key={index}>{part}</Fragment>
      ))}
    </>
  );
}

/** *Title*, date: the title is the page's heading. */
function TitleLine({ work }: Readonly<{ work: CatalogueWork }>) {
  const heading = (
    <h1 className="tw-m-0 tw-inline tw-break-words tw-text-[length:inherit] tw-font-semibold tw-italic tw-leading-[inherit] tw-text-iron-50">
      {work.title}
    </h1>
  );
  return (
    <div className="tw-m-0 tw-mt-1 tw-text-3xl tw-leading-tight tw-tracking-tight tw-text-iron-200 sm:tw-text-4xl">
      {work.date === null
        ? heading
        : tRich<ReactNode>(locale, "museum.catalogue.work.titleDate", {
            title: heading,
            date: work.date,
          }).map((part, index) => (
            // The parts are a fixed template's pieces, in order.
            <Fragment key={index}>{part}</Fragment>
          ))}
    </div>
  );
}

/** The tombstone: artist, title and date, medium, edition, object number, credit. */
function Tombstone({
  catalogue,
  work,
}: Readonly<{ catalogue: Catalogue; work: CatalogueWork }>) {
  const edition = editionText(work.edition);
  const line = "tw-m-0 tw-break-words";
  return (
    <header className="tw-mb-14 tw-mt-8 tw-max-w-4xl">
      {work.artists.length === 0 ? null : (
        <ul className="tw-m-0 tw-list-none tw-p-0 tw-text-lg tw-leading-7 tw-text-iron-200 sm:tw-text-xl sm:tw-leading-8">
          {work.artists.map((link) => (
            <li key={link.href} className="tw-break-words">
              <ArtistLine catalogue={catalogue} link={link} />
            </li>
          ))}
        </ul>
      )}
      <TitleLine work={work} />
      <div className="tw-mt-5 tw-space-y-1 tw-text-base tw-leading-7 tw-text-iron-300">
        {work.medium === null ? null : <p className={line}>{work.medium}</p>}
        {edition === null ? null : <p className={line}>{edition}</p>}
        {work.objectNumber === null ? null : (
          <p className={line}>
            {t(locale, "museum.catalogue.work.objectNumber", {
              objectNumber: work.objectNumber,
            })}
          </p>
        )}
        {work.creditLine === null ? null : (
          <p className={line}>{work.creditLine}</p>
        )}
      </div>
      {work.copyright === null ? null : (
        <p className="tw-m-0 tw-mt-2 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-400">
          {work.copyright}
        </p>
      )}
      {work.status === null ? null : (
        <div className="tw-mt-4">
          <StatusLabel status={work.status} />
        </div>
      )}
    </header>
  );
}

function linkFacts(work: CatalogueWork): Fact[] {
  const links = (items: readonly CatalogueLink[]) => (
    <span className="tw-flex tw-flex-col tw-gap-1">
      {items.map((item) => (
        <PageLink key={item.href} link={item} />
      ))}
    </span>
  );
  const facts: Fact[] = [];
  if (work.artists.length > 0) {
    facts.push({
      label: t(
        locale,
        work.artists.length === 1
          ? "museum.catalogue.work.links.artist"
          : "museum.catalogue.work.links.artists"
      ),
      value: links(work.artists),
    });
  }
  if (work.series.length > 0) {
    facts.push({
      label: t(locale, "museum.catalogue.work.links.series"),
      value: links(work.series),
    });
  }
  if (work.acquisition !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.work.links.acquisition"),
      value: <PageLink link={work.acquisition} />,
    });
  }
  if (work.decision !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.work.links.decision"),
      value: <PageLink link={work.decision} />,
    });
  }
  return facts;
}

function recordFacts(work: CatalogueWork): Fact[] {
  const facts: Fact[] = [];
  const rights = rightsText(work.rights);
  if (rights !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.work.record.rights"),
      value: rights,
    });
  }
  if (work.token !== null) {
    const href = safeHttpsUrl(work.token.href);
    const value = (
      <code className="tw-break-all tw-font-mono tw-text-[0.8125rem]">
        {work.token.caip19}
      </code>
    );
    facts.push({
      label: t(locale, "museum.catalogue.work.record.token"),
      value:
        href === null ? (
          value
        ) : (
          <a href={href} rel="noreferrer" className={TEXT_LINK}>
            {value}
          </a>
        ),
    });
  }
  return facts;
}

export default async function MuseumWorkPage({ params }: WorkRouteProps) {
  await connection();
  const loaded = await loadWork(params);
  if (loaded === "unavailable") {
    const { workId } = await params;
    return <CatalogueUnavailable retryHref={museumRoutes.work(workId)} />;
  }
  if (loaded === null) notFound();
  const { catalogue, work } = loaded;
  const liveView = safeHttpsUrl(work.liveView);
  // A generative work with no still is shown running, in a sandboxed frame.
  const liveFrame = work.image === null ? liveFrameUrl(liveView) : null;
  const label =
    work.label === null ? null : catalogueTextLayout(work.label, "label");
  const entry =
    work.extendedEntry === null
      ? null
      : catalogueTextLayout(work.extendedEntry, "entry");
  const technical = work.technicalNotes.flatMap((text, index) => {
    const layout = catalogueTextLayout(text, `technical-${index}`);
    return layout === null ? [] : [{ text, layout, noteId: `technical-${index}` }];
  });
  const links = linkFacts(
    work.decision === null
      ? work
      : {
          ...work,
          decision: {
            ...work.decision,
            label: decisionLinkName(catalogue.decisions, work.decision),
          },
        }
  );

  return (
    <article className="tw-min-w-0">
      <JsonLd data={workJsonLd(work, catalogue)} />
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.collection.title"),
            href: museumRoutes.collection,
          },
          { label: work.title, href: museumRoutes.work(work.id) },
        ]}
      />
      {work.image === null ? null : (
        <ArtworkViewer
          image={work.image}
          caption={workCaptionText(work)}
          size="hero"
          priority
        />
      )}
      {liveFrame === null ? null : (
        <LiveWork src={liveFrame} caption={workCaptionText(work)} />
      )}
      {liveView === null || liveFrame !== null ? null : (
        <p className="tw-m-0 tw-mt-3 tw-text-sm tw-leading-6">
          <a href={liveView} rel="noreferrer" className={TEXT_LINK}>
            {t(locale, "museum.catalogue.work.liveView")}
          </a>
        </p>
      )}
      <Tombstone catalogue={catalogue} work={work} />

      {label === null ? null : (
        <Section id="label" title={t(locale, "museum.catalogue.work.label")}>
          <CatalogueTextBody layout={label} noteId="label" />
        </Section>
      )}
      {entry === null ? null : (
        <Section id="about" title={t(locale, "museum.catalogue.work.about")}>
          <CatalogueTextBody layout={entry} noteId="entry" />
        </Section>
      )}
      {technical.length === 0 ? null : (
        <Section
          id="technical-notes"
          title={t(locale, "museum.catalogue.work.technicalNotes")}
        >
          <div className="tw-space-y-10">
            {technical.map((item) => (
              <div key={item.noteId}>
                {technical.length === 1 ? null : (
                  <h3 className="tw-m-0 tw-mb-4 tw-break-words tw-text-xl tw-font-semibold tw-text-iron-50">
                    {item.text.title}
                  </h3>
                )}
                <CatalogueTextBody layout={item.layout} noteId={item.noteId} />
              </div>
            ))}
          </div>
        </Section>
      )}
      {links.length === 0 ? null : (
        <nav
          aria-label={t(locale, "museum.catalogue.work.links.label")}
          className="tw-mb-14 tw-max-w-3xl"
        >
          <dl className="tw-m-0 tw-grid tw-gap-x-6 tw-gap-y-3 sm:tw-grid-cols-[minmax(9rem,12rem)_minmax(0,1fr)]">
            {links.map((fact) => (
              <div key={fact.label} className="tw-contents">
                <dt className="tw-text-sm tw-font-medium tw-text-iron-400">
                  {fact.label}
                </dt>
                <dd className="tw-m-0 tw-min-w-0 tw-text-base tw-leading-7">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
        </nav>
      )}

      <RecordBlock
        proof={work.proof}
        source={catalogue.source}
        facts={recordFacts(work)}
        lines={work.records}
      />
    </article>
  );
}
