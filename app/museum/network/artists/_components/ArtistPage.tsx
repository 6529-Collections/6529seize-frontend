import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { RecordProof } from "@/components/museum/catalogue/RecordProof";
import { WorkCard } from "@/components/museum/catalogue/WorkCard";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueArtist,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";
import {
  artistDescription,
  artistJsonLd,
  groupWorksByStatus,
} from "./artistData";
import {
  CatalogueUnavailable,
  LinkList,
  PageHeader,
  Section,
  WorkGrid,
} from "./CatalogueParts";
import { CatalogueTextBody } from "./CatalogueTextBody";

const locale = DEFAULT_LOCALE;

type ArtistKind = "artist" | "organization";

export interface ArtistRouteProps {
  readonly params: Promise<{ slug: string }>;
}

function find(
  catalogue: Catalogue,
  kind: ArtistKind,
  slug: string
): CatalogueArtist | null {
  return kind === "artist"
    ? catalogue.artistBySlug(slug)
    : catalogue.organizationBySlug(slug);
}

function hrefFor(kind: ArtistKind, slug: string): string {
  return kind === "artist"
    ? museumRoutes.artist(slug)
    : museumRoutes.organization(slug);
}

export async function artistMetadata(
  kind: ArtistKind,
  params: ArtistRouteProps["params"]
): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const state = await getCatalogue();
  const artist =
    state.status === "ready" ? find(state.catalogue, kind, slug) : null;
  if (artist === null) {
    return museumMetadata({
      title: t(locale, "museum.catalogue.artists.title"),
      description: t(locale, "museum.catalogue.artists.description"),
      path: hrefFor(kind, slug),
    });
  }
  return museumMetadata({
    title: artist.name,
    description: artistDescription(locale, artist),
    path: artist.href,
  });
}

function WorkSection({
  id,
  title,
  works,
}: Readonly<{ id: string; title: string; works: readonly CatalogueWork[] }>) {
  if (works.length === 0) return null;
  return (
    <Section id={id} title={title}>
      <WorkGrid>
        {works.map((work) => (
          <li key={work.id} className="tw-min-w-0">
            <WorkCard work={work} showPath headingLevel={3} />
          </li>
        ))}
      </WorkGrid>
    </Section>
  );
}

/**
 * The page for an artist or an organization: name, nationality and dates,
 * the works, the study, series, public collections, and the Record.
 */
export async function ArtistPage({
  kind,
  params,
}: Readonly<{ kind: ArtistKind; params: ArtistRouteProps["params"] }>) {
  await connection();
  const { slug } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return <CatalogueUnavailable retryHref={hrefFor(kind, slug)} />;
  }
  const { catalogue } = state;
  const artist = find(catalogue, kind, slug);
  if (artist === null) notFound();

  const works = groupWorksByStatus(artist.works);
  const studyHeading =
    kind === "artist"
      ? t(locale, "museum.catalogue.artists.study")
      : t(locale, "museum.catalogue.organization.study");

  return (
    <article className="tw-min-w-0">
      <JsonLd data={artistJsonLd(artist)} />
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.artists.title"),
            href: museumRoutes.artists,
          },
          { label: artist.name, href: artist.href },
        ]}
      />
      <PageHeader title={artist.name} lead={artist.nationalityAndDates} />

      <WorkSection
        id="works"
        title={t(locale, "museum.catalogue.artists.worksInCollection")}
        works={works.main}
      />
      <WorkSection
        id="coming"
        title={t(locale, "museum.catalogue.artists.coming")}
        works={works.coming}
      />
      <WorkSection
        id="proposed"
        title={t(locale, "museum.catalogue.artists.proposed")}
        works={works.proposed}
      />

      {artist.study === null ? null : (
        <Section id="study" title={studyHeading}>
          <CatalogueTextBody text={artist.study} anchor="study" />
        </Section>
      )}

      {artist.series.length === 0 ? null : (
        <Section
          id="series"
          title={t(locale, "museum.catalogue.artists.series")}
        >
          <LinkList links={artist.series} />
        </Section>
      )}

      {artist.publicCollections.length === 0 ? null : (
        <Section
          id="public-collections"
          title={t(locale, "museum.catalogue.artists.publicCollections")}
        >
          <ul className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0 tw-text-base tw-leading-7 tw-text-iron-200">
            {artist.publicCollections.map((name) => (
              <li key={name} className="tw-break-words">
                {name}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section id="record" title={t(locale, "museum.catalogue.artists.record")}>
        <div className="tw-space-y-8">
          <RecordProof proof={artist.proof} source={catalogue.source} />
          {artist.study === null ? null : (
            <div>
              <h3 className="tw-m-0 tw-mb-4 tw-break-words tw-text-lg tw-font-semibold tw-text-iron-100">
                {artist.study.title}
              </h3>
              <RecordProof
                proof={artist.study.proof}
                source={catalogue.source}
              />
            </div>
          )}
        </div>
      </Section>
    </article>
  );
}
