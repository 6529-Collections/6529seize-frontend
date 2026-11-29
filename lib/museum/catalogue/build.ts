import type { Hex } from "viem";
import { cleanLabel } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { buildAcquisitions, mapProgramRoutes } from "./acquisitions";
import { artistDraftsOf, artistsBySubject, buildArtists } from "./artists";
import { setRole } from "./classify";
import { baseContext, type CatalogueContext } from "./context";
import { adoptedGroupsOf, buildDecisions, decisionDraftsOf } from "./decisions";
import {
  acquisitionSlugOf,
  acquisitionTitleOf,
  groupContext,
  groupOfAbout,
  groupOfPath,
} from "./groups";
import { nameKey, oldRoute, sourceOf } from "./recordFields";
import { titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import { buildSeries } from "./series";
import { buildEssays, buildPolicies, textContext } from "./texts";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueArtist,
  CatalogueSeries,
  CatalogueWork,
} from "./types";
import { buildWorks } from "./works";

/* ----------------------------------------------------------- the build */

function catalogueContext(view: OnchainMuseumView): CatalogueContext {
  const base = baseContext(view);
  // Artist drafts map their records' addresses before any other builder does.
  const artistDrafts = artistDraftsOf(base);
  const texts = textContext(groupContext(base));
  const decisionDrafts = decisionDraftsOf(texts);
  return {
    ...texts,
    artistDrafts,
    artistBySubject: artistsBySubject(artistDrafts),
    decisionDrafts,
    adoptedGroups: adoptedGroupsOf(decisionDrafts),
    acquisitionLinks: texts.groups.map((group) => ({
      label: acquisitionTitleOf(view, group),
      href: museumRoutes.acquisition(acquisitionSlugOf(view, group)),
    })),
    seriesRecords: texts.setRecords.filter((record) => setRole(record) === "series"),
  };
}

/* Texts that live on another page: their subject goes to that page. */
function mapDocumentRoutes(
  context: CatalogueContext,
  workBySubject: ReadonlyMap<string, CatalogueWork>
): void {
  const { subjectHref } = context;
  for (const record of context.documents) {
    if (subjectHref.has(record.subjectId)) continue;
    const home = context.homes.get(record.subjectId);
    if (home?.kind === "work") {
      const work = workBySubject.get(home.work.subjectId);
      if (work !== undefined) subjectHref.set(record.subjectId, work.href);
    } else if (home?.kind === "acquisition" || home?.kind === "acquisitionRecord") {
      const index = Math.max(groupOfAbout(context, home.about), groupOfPath(context, record));
      if (index !== -1) subjectHref.set(record.subjectId, context.acquisitionLinks[index]!.href);
    }
  }
}

function mapStudyRoutes(
  context: CatalogueContext,
  artists: readonly CatalogueArtist[],
  series: readonly CatalogueSeries[]
): void {
  const { subjectHref } = context;
  for (const artist of artists) {
    if (artist.study !== null) subjectHref.set(artist.study.proof.subjectId, artist.href);
  }
  for (const item of series) {
    if (item.essay !== null) subjectHref.set(item.essay.proof.subjectId, item.href);
  }
}

/** Old publication addresses go to the acquisition or text of the same title. */
function mapPublicationRoutes(
  context: CatalogueContext,
  acquisitions: readonly CatalogueAcquisition[]
): void {
  const { view, subjectHref } = context;
  for (const record of context.byKind("publication")) {
    const route = oldRoute(record);
    if (route === null) continue;
    const title = nameKey(titleOf(view, record));
    const match = acquisitions.find((item) => nameKey(item.title) === title);
    const text = context.documents.find((doc) => nameKey(cleanLabel(view.labelOf(doc))) === title);
    const textHref = text === undefined ? null : (subjectHref.get(text.subjectId) ?? null);
    context.redirects.set(route, match?.href ?? textHref ?? museumRoutes.essays);
  }
}

function indexBy<T>(items: readonly T[], key: (item: T) => string): (value: string) => T | null {
  const map = new Map(items.map((item) => [key(item), item]));
  return (value: string) => map.get(value) ?? map.get(decodeURIComponent(value)) ?? null;
}

/** The catalogue model's ten kinds, computed from a verified snapshot. */
export function buildCatalogue(view: OnchainMuseumView): Catalogue {
  const context = catalogueContext(view);
  const works = buildWorks(context);
  const workBySubject = new Map(works.map((work) => [work.subject.subjectId, work]));
  const acquisitions = buildAcquisitions(context, workBySubject);
  mapProgramRoutes(context);
  const series = buildSeries(context, works);
  const artists = buildArtists(context, context.artistDrafts, works);
  const decisions = buildDecisions(context);
  const policies = buildPolicies(context);
  const essays = buildEssays(context);
  mapDocumentRoutes(context, workBySubject);
  mapStudyRoutes(context, artists, series);
  if (context.permanentCollection !== null) context.mapRoute(context.permanentCollection, museumRoutes.collection);
  mapPublicationRoutes(context, acquisitions);

  const { subjectHref } = context;
  const people = artists.filter((artist) => !artist.isOrganization);
  const organizations = artists.filter((artist) => artist.isOrganization);

  return {
    source: sourceOf(view),
    counts: {
      works: works.length,
      worksInCollection: works.filter((work) => work.status === "inCollection").length,
      worksComing: works.filter((work) => work.status === "coming").length,
      artists: people.length,
      acquisitions: acquisitions.length,
      decisions: decisions.length,
      texts: context.documents.length,
      records: context.records.length,
    },
    works,
    artists,
    acquisitions: [...acquisitions].sort((left, right) => (right.date ?? "").localeCompare(left.date ?? "")),
    series,
    decisions,
    policies,
    essays,
    statements: context.signed.map(({ statement }) => statement),
    redirects: context.redirects,
    view,
    workById: indexBy(works, (work) => work.id),
    artistBySlug: indexBy(people, (artist) => artist.slug),
    organizationBySlug: indexBy(organizations, (artist) => artist.slug),
    acquisitionBySlug: indexBy(acquisitions, (item) => item.slug),
    seriesBySlug: indexBy(series, (item) => item.slug),
    decisionById: indexBy(decisions, (item) => item.id),
    policyBySlug: indexBy(policies, (item) => item.slug),
    essayBySlug: indexBy(essays, (item) => item.slug),
    hrefForSubject: (subjectId: Hex) => subjectHref.get(subjectId) ?? null,
  };
}
