import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Fragment, type ReactNode } from "react";
import { AnimatedArtwork } from "@/components/museum/catalogue/AnimatedArtwork";
import { ArtworkViewer } from "@/components/museum/catalogue/ArtworkViewer";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { decisionLinkName } from "@/components/museum/catalogue/decisionName";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import {
  isGeneratorPage,
  liveFrameUrl,
} from "@/components/museum/catalogue/liveFrame";
import { LiveWork } from "@/components/museum/catalogue/LiveWork";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { PathLine } from "@/components/museum/catalogue/PathLine";
import { PlayableVideo } from "@/components/museum/catalogue/PlayableVideo";
import { RetainedHtmlWork } from "@/components/museum/catalogue/RetainedHtmlWork";
import { StandardsSection } from "@/components/museum/catalogue/standards/StandardsSection";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import {
  FOCUS_RING,
  LIST_LINK,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import {
  TextContents,
  textHeadings,
} from "@/components/museum/catalogue/TextContents";
import { captionDate } from "@/components/museum/catalogue/captionDate";
import {
  NoImage,
  workCaptionText,
} from "@/components/museum/catalogue/WorkCard";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import { pinataIpfsTarget } from "@/lib/museum/catalogue/retainedHtml";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { textLinkResolver } from "../../_reading/textLinks";
import type {
  Catalogue,
  CatalogueEvidenceNote,
  CatalogueLink,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";
import {
  CatalogueTextBody,
  catalogueTextLayout,
} from "../_components/CatalogueTextBody";
import {
  CatalogueUnavailable,
  projectFacts,
  RecordBlock,
  Section,
  type Fact,
} from "../_components/WorkParts";
import {
  acquisitionStoryLink,
  artistRecordFor,
  editionText,
  largestImageUrl,
  mediaCheckText,
  rightsHolderUnnamed,
  rightsText,
  safeHttpsUrl,
  tokenText,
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

/** *Title*, date: the title is the page's heading; a title ending in its year keeps it once. */
function TitleLine({ work }: Readonly<{ work: CatalogueWork }>) {
  const heading = (
    <h1 className="tw-m-0 tw-inline tw-break-words tw-text-[length:inherit] tw-font-semibold tw-italic tw-leading-[inherit] tw-text-iron-50">
      {work.title}
    </h1>
  );
  const date = captionDate(work);
  return (
    <div className="tw-m-0 tw-mt-1 tw-text-3xl tw-leading-tight tw-tracking-tight tw-text-iron-200 sm:tw-text-4xl">
      {date === null
        ? heading
        : tRich<ReactNode>(locale, "museum.catalogue.work.titleDate", {
            title: heading,
            date,
          }).map((part, index) => (
            // The parts are a fixed template's pieces, in order.
            <Fragment key={index}>{part}</Fragment>
          ))}
    </div>
  );
}

/** A quiet link to a source a record cites. */
const SOURCE_LINK = `tw-text-iron-300 tw-underline tw-decoration-iron-600 tw-underline-offset-4 hover:tw-text-iron-100 ${FOCUS_RING}`;

/** A message whose placeholders hold elements, in the message's own word order. */
function richParts(
  key: MessageKey,
  params: Readonly<Record<string, ReactNode>>
): ReactNode {
  return tRich<ReactNode>(locale, key, params).map((part, index) => (
    // The parts are a fixed template's pieces, in order.
    <Fragment key={index}>{part}</Fragment>
  ));
}

/**
 * The record's own account of where its date or title comes from, then the
 * sources it cites, each linked when it has an https address. Small and
 * quiet, under the object data.
 */
function EvidenceNote({
  messageKey,
  note,
}: Readonly<{ messageKey: MessageKey; note: CatalogueEvidenceNote }>) {
  const sources = note.sources.map((source, index) => (
    <Fragment key={`${source.label}-${index}`}>
      {index === 0 ? null : "; "}
      {source.href === null ? (
        source.label
      ) : (
        <a href={source.href} rel="noreferrer" className={SOURCE_LINK}>
          {source.label}
        </a>
      )}
    </Fragment>
  ));
  return (
    <p className="tw-m-0 tw-mt-3 tw-max-w-3xl tw-break-words tw-text-sm tw-leading-6 tw-text-iron-400">
      {t(locale, messageKey, { basis: note.text })}
      {note.sources.length === 0 ? null : (
        <>
          {" "}
          {richParts(
            note.sources.length === 1
              ? "museum.catalogue.work.note.source"
              : "museum.catalogue.work.note.sources",
            { sources }
          )}
        </>
      )}
    </p>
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
      {work.titleNote === null ? null : (
        <EvidenceNote
          messageKey="museum.catalogue.work.note.title"
          note={work.titleNote}
        />
      )}
      {work.dateNote === null ? null : (
        <EvidenceNote
          messageKey="museum.catalogue.work.note.date"
          note={work.dateNote}
        />
      )}
      {work.status === null ? null : (
        <div className="tw-mt-4">
          <StatusLabel status={work.status} />
        </div>
      )}
      {/* With no status word, the path says how the work stands; a work its
          record states was selected and not yet minted says so. */}
      {work.status === null && work.pathFact !== null ? (
        <p className="tw-m-0 tw-mt-4 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1">
          {/* The middle dot stays with the first phrase when the line wraps. */}
          <span className="tw-inline-flex tw-items-baseline tw-gap-3">
            <PathLine fact={work.pathFact} />
            {work.selectedUnminted ? (
              <span aria-hidden="true" className="tw-text-iron-500">
                ·
              </span>
            ) : null}
          </span>
          {work.selectedUnminted ? (
            <span className="tw-text-sm tw-leading-6 tw-text-iron-300">
              {t(locale, "museum.catalogue.shell.status.selectedNote")}
            </span>
          ) : null}
        </p>
      ) : null}
    </header>
  );
}

/**
 * The pages the work links: its artists, series, acquisition and decision.
 * The acquisition comes with the link to its story (`story`) when its page
 * tells how the works came.
 */
function linkFacts(work: CatalogueWork, story: CatalogueLink | null): Fact[] {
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
      value:
        story === null ? (
          <PageLink link={work.acquisition} />
        ) : (
          links([work.acquisition, story])
        ),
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

/**
 * The rights in words, then the copyright line, then the rights record's own
 * terms (who holds the copyright, what the Museum may do). An In Copyright
 * work whose record names no holder says so.
 */
function rightsFact(work: CatalogueWork): Fact | null {
  const lines = [rightsText(work.rights), work.copyright].filter(
    (line): line is string => line !== null && line.trim() !== ""
  );
  const terms = work.rights?.terms?.trim() ?? "";
  const unnamed = rightsHolderUnnamed(work);
  if (lines.length === 0 && terms === "" && !unnamed) return null;
  return {
    label: t(locale, "museum.catalogue.work.record.rights"),
    value: (
      <span className="tw-flex tw-flex-col tw-gap-1">
        {lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
        {terms === "" ? null : (
          <span className="tw-max-w-3xl tw-text-iron-300">{terms}</span>
        )}
        {unnamed ? (
          <span className="tw-text-iron-300">
            {t(locale, "museum.catalogue.work.rights.noHolder")}
          </span>
        ) : null}
      </span>
    ),
  };
}

/**
 * The token in words, linked to its explorer page, with its full CAIP-19 ID
 * on request.
 */
function tokenFact(token: NonNullable<CatalogueWork["token"]>): Fact {
  const href = safeHttpsUrl(token.href);
  const words = tokenText(token.caip19);
  const code = (
    <code className="tw-break-all tw-font-mono tw-text-[0.8125rem]">
      {token.caip19}
    </code>
  );
  const name = words ?? code;
  return {
    label: t(locale, "museum.catalogue.work.record.token"),
    value: (
      <span className="tw-flex tw-flex-col tw-gap-1">
        {href === null ? (
          <span>{name}</span>
        ) : (
          <a href={href} rel="noreferrer" className={TEXT_LINK}>
            {name}
          </a>
        )}
        {words === null ? null : (
          <details className="tw-text-iron-300">
            <summary
              className={`tw-w-fit tw-cursor-pointer tw-text-sm hover:tw-text-iron-100 ${FOCUS_RING}`}
            >
              {t(locale, "museum.catalogue.work.record.tokenId")}
            </summary>
            <span className="tw-mt-1 tw-block">{code}</span>
          </details>
        )}
      </span>
    ),
  };
}

function recordFacts(work: CatalogueWork): Fact[] {
  const facts: Fact[] = [];
  const rights = rightsFact(work);
  if (rights !== null) facts.push(rights);
  if (work.token !== null) facts.push(tokenFact(work.token));
  facts.push(...projectFacts(work.platformProject));
  // A video or HTML work plays without the check a still image gets.
  const media = mediaCheckText(work);
  if (media !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.work.record.media"),
      value: <span className="tw-max-w-3xl tw-text-iron-300">{media}</span>,
    });
  }
  return facts;
}

/**
 * Home › Collection › the work; a work that is not in the Collection or
 * coming to it (an open-call selection) sits under its acquisition instead.
 */
function workBreadcrumbs(
  work: CatalogueWork
): { readonly label: string; readonly href: string }[] {
  const home = {
    label: t(locale, "museum.catalogue.shell.name"),
    href: museumRoutes.home,
  };
  const self = { label: work.title, href: museumRoutes.work(work.id) };
  if (work.status !== null) {
    return [
      home,
      {
        label: t(locale, "museum.catalogue.collection.title"),
        href: museumRoutes.collection,
      },
      self,
    ];
  }
  return [
    home,
    {
      label: t(locale, "museum.catalogue.acquisitions.title"),
      href: museumRoutes.acquisitions,
    },
    ...(work.acquisition === null ? [] : [work.acquisition]),
    self,
  ];
}

/** The work's verified still under its running version, when recorded. */
function StillBelow({
  work,
  caption,
}: Readonly<{ work: CatalogueWork; caption: string }>) {
  if (work.image === null) return null;
  return (
    <figure className="tw-m-0 tw-mx-auto tw-mt-10 tw-w-full tw-max-w-md">
      <ArtworkViewer
        image={work.image}
        caption={caption}
        copyright={work.copyright}
        size="hero"
      />
      <figcaption className="tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-400">
        {t(locale, "museum.catalogue.work.viewer.still")}
      </figcaption>
    </figure>
  );
}

/**
 * The work itself, first on its page: a video or HTML work played from its
 * source; a generative work running live, its still (when recorded) below it;
 * the still of a flashing animation, which plays only on request under its
 * record's rules; otherwise the verified still. Full screen sits under the
 * left edge of each.
 */
function WorkMedia({ work }: Readonly<{ work: CatalogueWork }>) {
  const caption = workCaptionText(work);
  const { playable } = work;
  if (playable?.kind === "video") {
    return (
      <PlayableVideo
        src={playable.src}
        mediaType={playable.mediaType}
        caption={caption}
        poster={work.image}
      />
    );
  }
  if (playable?.kind === "html") {
    // A Pinata address no longer serves the work: it is read from a working
    // IPFS gateway instead, from the Museum's retained copies.
    const retained = pinataIpfsTarget(playable.src);
    if (retained !== null) {
      return (
        <RetainedHtmlWork
          cid={retained.cid}
          path={retained.path}
          caption={caption}
          aspectRatio={work.image?.aspectRatio ?? null}
        />
      );
    }
    // A generator page the token plays (an Art Blocks token's source) runs
    // as a generator, with the verified still below it, as a live view does;
    // an HTML document plays as itself.
    const generator = isGeneratorPage(playable.src);
    return (
      <>
        <LiveWork
          src={playable.src}
          caption={caption}
          kind={generator ? "generator" : "html"}
          aspectRatio={work.image?.aspectRatio ?? null}
          instructions={work.liveInstructions}
        />
        {generator ? <StillBelow work={work} caption={caption} /> : null}
      </>
    );
  }
  const liveView = safeHttpsUrl(work.liveView);
  const liveFrame = liveFrameUrl(liveView);
  // A work that runs live keeps its live view first and its still below,
  // as every live work does; the animated still is for works without one.
  if (work.animation && work.image !== null && liveFrame === null) {
    return (
      <AnimatedArtwork
        image={work.image}
        caption={caption}
        copyright={work.copyright}
        animation={work.animation}
      />
    );
  }
  if (liveFrame !== null) {
    return (
      <>
        <LiveWork
          src={liveFrame}
          caption={caption}
          instructions={work.liveInstructions}
        />
        <StillBelow work={work} caption={caption} />
      </>
    );
  }
  // No image and nothing running: the page says so in the image's place.
  if (work.image === null && liveView === null) return <NoImage size="hero" />;
  return (
    <>
      {work.image === null ? null : (
        <ArtworkViewer
          image={work.image}
          caption={caption}
          copyright={work.copyright}
          size="hero"
          priority
        />
      )}
      {liveView === null ? null : (
        <p className="tw-m-0 tw-mt-3 tw-text-sm tw-leading-6">
          <a href={liveView} rel="noreferrer" className={TEXT_LINK}>
            {t(locale, "museum.catalogue.shell.live.open")}
          </a>
        </p>
      )}
    </>
  );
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
  const resolveLink = textLinkResolver(catalogue, work.href);
  const label =
    work.label === null ? null : catalogueTextLayout(work.label, "label");
  const entry =
    work.extendedEntry === null
      ? null
      : catalogueTextLayout(work.extendedEntry, "entry");
  const technical = work.technicalNotes.flatMap((text, index) => {
    const layout = catalogueTextLayout(text, `technical-${index}`);
    return layout === null
      ? []
      : [{ text, layout, noteId: `technical-${index}` }];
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
        },
    acquisitionStoryLink(catalogue.acquisitions, work)
  );

  return (
    <article className="tw-min-w-0">
      <JsonLd data={workJsonLd(work, catalogue)} />
      <Breadcrumbs items={workBreadcrumbs(work)} />
      <WorkMedia work={work} />
      <Tombstone catalogue={catalogue} work={work} />

      {label === null ? null : (
        <Section id="label" title={t(locale, "museum.catalogue.work.label")}>
          <CatalogueTextBody
            layout={label}
            noteId="label"
            sourcePath={work.label?.path ?? null}
            resolveLink={resolveLink}
          />
        </Section>
      )}
      {entry === null ? null : (
        <Section id="about" title={t(locale, "museum.catalogue.work.about")}>
          <TextContents
            headings={textHeadings(`${entry.body}\n${entry.after}`, "entry-")}
          />
          <CatalogueTextBody
            layout={entry}
            noteId="entry"
            headingIdPrefix="entry-"
            sourcePath={work.extendedEntry?.path ?? null}
            resolveLink={resolveLink}
          />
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
                <CatalogueTextBody
                  layout={item.layout}
                  noteId={item.noteId}
                  sourcePath={item.text.path}
                  resolveLink={resolveLink}
                />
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

      <StandardsSection
        standards={catalogue.standardsFor(work.proof.subjectId, work.href)}
      />
      <RecordBlock
        proof={work.proof}
        source={catalogue.source}
        facts={recordFacts(work)}
        lines={work.records}
      />
    </article>
  );
}
