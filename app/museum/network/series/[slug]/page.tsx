import { MuseumCorrection } from "@/components/museum/catalogue/MuseumCorrection";
import { museumText } from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { JsonLd } from "@/components/museum/catalogue/JsonLd";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { StandardsSection } from "@/components/museum/catalogue/standards/StandardsSection";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import {
  TextContents,
  textHeadings,
} from "@/components/museum/catalogue/TextContents";
import { WorkCard } from "@/components/museum/catalogue/WorkCard";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { textLinkResolver } from "../../_reading/textLinks";
import type { Catalogue, CatalogueSeries } from "@/lib/museum/catalogue/types";
import {
  CatalogueTextBody,
  catalogueTextLayout,
} from "../../works/_components/CatalogueTextBody";
import {
  CatalogueUnavailable,
  LinkList,
  ProjectLine,
  RecordBlock,
  Section,
  WorkGrid,
} from "../../works/_components/WorkParts";
import { seriesDescription, seriesJsonLd } from "../_lib/seriesFacts";
import { EssayExit, SquiggleHub } from "../_squiggle/hub/SquiggleHub";
import { RoomBar } from "../_squiggle/RoomShell";
import { SQUIGGLE_SERIES_SLUG } from "@/lib/museum/squiggle/exhibition";
import { squiggleFacts } from "@/lib/museum/squiggle/facts";
import { getSquiggleTokenSet } from "@/lib/museum/squiggle/tokenSet.server";

const locale = DEFAULT_LOCALE;

interface SeriesRouteProps {
  readonly params: Promise<{ slug: string }>;
}

type LoadedSeries =
  | { readonly catalogue: Catalogue; readonly series: CatalogueSeries }
  | "unavailable"
  | null;

async function loadSeries(
  params: SeriesRouteProps["params"]
): Promise<LoadedSeries> {
  const { slug } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") return "unavailable";
  const { catalogue } = state;
  let series = catalogue.seriesBySlug(slug);
  if (series === null) {
    try {
      const decoded = decodeURIComponent(slug);
      if (decoded !== slug) series = catalogue.seriesBySlug(decoded);
    } catch {
      // A malformed escape names no series.
    }
  }
  return series === null ? null : { catalogue, series };
}

export async function generateMetadata({
  params,
}: SeriesRouteProps): Promise<Metadata> {
  await connection();
  const loaded = await loadSeries(params);
  if (loaded === "unavailable") {
    return museumMetadata({
      title: t(locale, "museum.catalogue.collection.title"),
      description: t(locale, "museum.catalogue.collection.description"),
      path: museumRoutes.collection,
      robots: { index: false },
    });
  }
  if (loaded === null) notFound();
  const { series } = loaded;
  return museumMetadata({
    title: series.title,
    description: seriesDescription(series),
    path: museumRoutes.series(series.slug),
  });
}

export default async function MuseumSeriesPage({ params }: SeriesRouteProps) {
  await connection();
  const loaded = await loadSeries(params);
  if (loaded === "unavailable") {
    const { slug } = await params;
    return <CatalogueUnavailable retryHref={museumRoutes.series(slug)} />;
  }
  if (loaded === null) notFound();
  const { catalogue, series } = loaded;
  const essay =
    series.essay === null ? null : catalogueTextLayout(series.essay, "essay");
  // The Chromie Squiggle series is also the entrance to its exhibition.
  const exhibition = series.slug === SQUIGGLE_SERIES_SLUG;
  const tokenSet = exhibition ? await getSquiggleTokenSet() : null;
  const squiggleSet = tokenSet?.status === "ready" ? tokenSet.set : null;

  return (
    <article className="tw-min-w-0">
      <JsonLd data={seriesJsonLd(series, catalogue)} />
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.collection.title",
            href: museumRoutes.collection,
          },
          { label: series.title, href: museumRoutes.series(series.slug) },
        ]}
      />
      <header className="tw-mb-12 tw-max-w-4xl">
        <h1 className="tw-m-0 tw-break-words tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-5xl">
          {series.title}
        </h1>
        {series.artists.length === 0 ? null : (
          <p className="tw-m-0 tw-mt-4 tw-break-words tw-text-lg tw-leading-7 tw-text-iron-200 sm:tw-text-xl sm:tw-leading-8">
            <LinkList links={series.artists} className={TEXT_LINK} />
          </p>
        )}
        <ProjectLine project={series.platformProject} />
      </header>
      {exhibition ? (
        <>
          <RoomBar current={null} />
          <SquiggleHub
            set={squiggleSet}
            facts={squiggleSet === null ? null : squiggleFacts(squiggleSet)}
          />
        </>
      ) : null}

      {series.works.length === 0 ? null : (
        <Section
          id="works"
          title={museumText("museum.catalogue.series.works")}
          nestedHeadings={false}
        >
          <WorkGrid>
            {series.works.map((work, index) => (
              <li key={work.id} className="tw-min-w-0">
                <WorkCard work={work} headingLevel={3} priority={index < 4} />
              </li>
            ))}
          </WorkGrid>
        </Section>
      )}
      {essay === null ? null : (
        <Section id="about" title={museumText("museum.catalogue.series.about")}>
          <TextContents
            headings={textHeadings(`${essay.body}\n${essay.after}`, "essay-")}
          />
          <CatalogueTextBody
            layout={essay}
            noteId="essay"
            headingIdPrefix="essay-"
            sourcePath={series.essay?.path ?? null}
            resolveLink={textLinkResolver(catalogue, series.href)}
          />
          {exhibition ? <EssayExit /> : null}
        </Section>
      )}

      {exhibition || series.slug === "themes-and-variations" ? (
        <MuseumCorrection
          path={museumRoutes.series(series.slug)}
          subjectId={series.proof.subjectId}
        />
      ) : null}
      <StandardsSection
        standards={catalogue.standardsFor(series.proof.subjectId, series.href)}
      />
      <RecordBlock proof={series.proof} source={catalogue.source} />
    </article>
  );
}
