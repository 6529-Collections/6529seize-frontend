import type { ReactNode } from "react";
import { museumText } from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { RecordProof } from "@/components/museum/catalogue/RecordProof";
import { StandardsSection } from "@/components/museum/catalogue/standards/StandardsSection";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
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
  organizationHoldings,
  sortHoldings,
} from "./artistData";
import { textLinkResolver } from "../../_reading/textLinks";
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
      // The registry could not be read (or the page is missing): keep the
      // stand-in page out of search indexes, as the work page does.
      robots: { index: false },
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
}: Readonly<{
  id: string;
  title: ReactNode;
  works: readonly CatalogueWork[];
}>) {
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

  // An organization shows the works its records link, or else the works its
  // name is credited on, with the artists who made them and the acquisitions
  // that brought them.
  const holdings =
    kind === "organization"
      ? organizationHoldings(locale, catalogue, artist)
      : {
          works: artist.works,
          basis: "linked" as const,
          artists: [],
          acquisitions: [],
        };
  const works = groupWorksByStatus(holdings.works);
  const publicHoldings = sortHoldings(locale, artist.publicCollections);
  const studyHeading =
    kind === "artist"
      ? museumText("museum.catalogue.artists.study")
      : museumText("museum.catalogue.organization.study");

  return (
    <article className="tw-min-w-0">
      <JsonLd data={artistJsonLd(artist)} />
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.artists.title",
            href: museumRoutes.artists,
          },
          { label: artist.name, href: artist.href },
        ]}
      />
      <PageHeader title={artist.name} lead={artist.nationalityAndDates} />

      <WorkSection
        id="works"
        title={
          holdings.basis === "credited"
            ? museumText("museum.catalogue.organization.worksCredited", {
                organization: artist.name,
              })
            : museumText("museum.catalogue.artists.worksInCollection")
        }
        works={works.main}
      />
      <WorkSection
        id="coming"
        title={museumText("museum.catalogue.artists.coming")}
        works={works.coming}
      />
      <WorkSection
        id="proposed"
        title={museumText("museum.catalogue.artists.proposed")}
        works={works.proposed}
      />
      <WorkSection
        id="other-works"
        title={museumText(
          works.other.every((work) => work.selectedUnminted)
            ? "museum.catalogue.artists.selected"
            : "museum.catalogue.artists.otherWorks"
        )}
        works={works.other}
      />

      {holdings.artists.length === 0 ? null : (
        <Section
          id="artists"
          title={museumText(
            holdings.artists.length === 1
              ? "museum.catalogue.organization.artistsOne"
              : "museum.catalogue.organization.artists"
          )}
        >
          <LinkList links={holdings.artists} />
        </Section>
      )}

      {holdings.acquisitions.length === 0 ? null : (
        <Section
          id="acquisitions"
          title={museumText(
            holdings.acquisitions.length === 1
              ? "museum.catalogue.organization.acquisitionsOne"
              : "museum.catalogue.organization.acquisitions"
          )}
        >
          <LinkList links={holdings.acquisitions} />
        </Section>
      )}

      {artist.series.length === 0 ? null : (
        <Section
          id="series"
          title={museumText("museum.catalogue.artists.series")}
        >
          <LinkList links={artist.series} />
        </Section>
      )}

      {artist.study === null ? null : (
        <Section id="study" title={studyHeading}>
          <CatalogueTextBody
            text={artist.study}
            anchor="study"
            resolveLink={textLinkResolver(catalogue, artist.href)}
          />
        </Section>
      )}

      {publicHoldings.length === 0 ? null : (
        <Section
          id="public-collections"
          title={museumText("museum.catalogue.artists.publicCollections")}
        >
          <ul className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0 tw-text-base tw-leading-7 tw-text-iron-200">
            {publicHoldings.map((holding) => (
              <li
                key={`${holding.institution}|${holding.work ?? ""}|${holding.href}`}
                className="tw-break-words"
              >
                {holding.work === null ? (
                  <a href={holding.href} rel="noreferrer" className={TEXT_LINK}>
                    {holding.institution}
                  </a>
                ) : (
                  <>
                    {museumText("museum.catalogue.artists.holding", {
                      institution: holding.institution,
                    })}{" "}
                    <a
                      href={holding.href}
                      rel="noreferrer"
                      className={TEXT_LINK}
                    >
                      {holding.work}
                    </a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <StandardsSection
        framed={false}
        standards={catalogue.standardsFor(artist.proof.subjectId, artist.href)}
      />

      <Section
        id="record"
        title={museumText("museum.catalogue.artists.record")}
      >
        <div className="tw-space-y-8">
          <RecordProof proof={artist.proof} source={catalogue.source} intro />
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
