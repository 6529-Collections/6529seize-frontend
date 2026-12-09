import type { Hex } from "viem";
import { cleanLabel, documentPath } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { buildAcquisitions, mapProgramRoutes } from "./acquisitions";
import { artistDraftsOf, artistsBySubject, buildArtists } from "./artists";
import { setRole } from "./classify";
import { baseContext, type CatalogueContext } from "./context";
import { buildDecisions, decisionDraftsOf, policyAdoptions } from "./decisions";
import {
  acquisitionSlugsOf,
  acquisitionTitleOf,
  groupContext,
  groupOfAbout,
  groupOfPath,
  seriesSlugsOf,
} from "./groups";
import {
  nameKey,
  oldRoute,
  safeDecode,
  sourceOf,
  type Rec,
} from "./recordFields";
import { titleOf } from "./recordViews";
import { acquisitionStoryHref, museumRoutes } from "./routes";
import { buildSeries } from "./series";
import { sourceFileResolver } from "./sourceFiles";
import { standardsBuilder } from "./standards";
import { isAcquisitionStory } from "./textHomes";
import {
  buildAboutTexts,
  buildEssays,
  buildPolicies,
  textContext,
} from "./texts";
import type {
  Catalogue,
  CatalogueAcquisition,
  CatalogueArtist,
  CatalogueSeries,
  CatalogueWork,
} from "./types";
import { buildWorks, networkApprovalsOf } from "./works";

/* ----------------------------------------------------------- the build */

function catalogueContext(view: OnchainMuseumView): CatalogueContext {
  const base = baseContext(view);
  // Artist drafts map their records' addresses before any other builder does.
  const artistDrafts = artistDraftsOf(base);
  const texts = textContext(groupContext(base));
  const decisionDrafts = decisionDraftsOf(texts);
  const acquisitionSlugs = acquisitionSlugsOf(view, texts.groups);
  const seriesRecords = texts.setRecords.filter(
    (record) => setRole(record, base.classified) === "series"
  );
  return {
    ...texts,
    artistDrafts,
    artistBySubject: artistsBySubject(artistDrafts),
    decisionDrafts,
    acquisitionSlugs,
    acquisitionLinks: texts.groups.map((group, index) => ({
      label: acquisitionTitleOf(view, group),
      href: museumRoutes.acquisition(acquisitionSlugs[index]!),
    })),
    seriesRecords,
    seriesSlugs: seriesSlugsOf(view, seriesRecords),
  };
}

/*
 * Texts that live on another page: their subject goes to that page, and an
 * acquisition's story to the section that tells it.
 */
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
    } else if (
      home?.kind === "acquisition" ||
      home?.kind === "acquisitionRecord"
    ) {
      const index = Math.max(
        groupOfAbout(context, home.about),
        groupOfPath(context, record)
      );
      if (index !== -1) {
        const { href } = context.acquisitionLinks[index]!;
        subjectHref.set(
          record.subjectId,
          isAcquisitionStory(documentPath(record))
            ? acquisitionStoryHref(href)
            : href
        );
      }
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
    if (artist.study !== null)
      subjectHref.set(artist.study.proof.subjectId, artist.href);
  }
  for (const item of series) {
    if (item.essay !== null)
      subjectHref.set(item.essay.proof.subjectId, item.href);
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
    const text = context.documents.find(
      (doc) => nameKey(cleanLabel(view.labelOf(doc))) === title
    );
    const textHref =
      text === undefined ? null : (subjectHref.get(text.subjectId) ?? null);
    context.redirects.set(
      route,
      match?.href ?? textHref ?? museumRoutes.essays
    );
  }
}

/** A superseded subject has no page: its address is its successor's. */
function mapSupersededRoutes(context: CatalogueContext): void {
  for (const record of context.superseded) {
    if (context.subjectHref.has(record.subjectId)) continue;
    const href = context.subjectHref.get(context.currentOf(record).subjectId);
    if (href !== undefined) context.mapRoute(record, href);
  }
}

/** A repository path or an old address in the forms texts link them. */
function normalizedPath(path: string): string {
  return safeDecode(path.trim())
    .replace(
      /^https:\/\/github\.com\/6529-Collections\/6529networkmuseum\/(?:blob|tree)\/[^/]+\//u,
      ""
    )
    .replace(/^https:\/\/(?:www\.)?6529\.io(?=\/)/u, "")
    .replace(/[?#].*$/u, "")
    .replace(/^\.\//u, "")
    .replace(/(.)\/+$/u, "$1");
}

/** Document paths and old addresses to the page that now shows them. */
function pathResolver(
  context: CatalogueContext
): (path: string) => string | null {
  const byPath = new Map<string, Rec>();
  for (const record of context.documents) {
    const path = documentPath(record);
    if (path !== null && !byPath.has(path)) byPath.set(path, record);
  }
  return (path: string) => {
    const key = normalizedPath(path);
    const record = byPath.get(key.replace(/^\/+/u, ""));
    const viaRecord =
      record === undefined
        ? undefined
        : context.subjectHref.get(record.subjectId);
    return viaRecord ?? context.redirects.get(key) ?? null;
  };
}

function indexBy<T>(
  items: readonly T[],
  key: (item: T) => string
): (value: string) => T | null {
  const map = new Map(items.map((item) => [key(item), item]));
  return (value: string) =>
    map.get(value) ?? map.get(safeDecode(value)) ?? null;
}

/** The catalogue model's ten kinds, computed from a verified snapshot. */
export function buildCatalogue(view: OnchainMuseumView): Catalogue {
  const context = catalogueContext(view);
  const works = buildWorks(context);
  const workBySubject = new Map(
    works.map((work) => [work.subject.subjectId, work])
  );
  const artists = buildArtists(context, context.artistDrafts, works);
  const acquisitions = buildAcquisitions(
    context,
    workBySubject,
    new Set(artists.map((artist) => artist.href)),
    networkApprovalsOf(context)
  );
  mapProgramRoutes(context);
  const series = buildSeries(context, works);
  const adoptions = policyAdoptions(context);
  const policies = buildPolicies(context, adoptions);
  const decisions = buildDecisions(
    context,
    new Map(policies.map((policy) => [policy.proof.subjectId, policy.href]))
  );
  const aboutTexts = buildAboutTexts(context);
  const essays = buildEssays(context);
  mapDocumentRoutes(context, workBySubject);
  mapStudyRoutes(context, artists, series);
  if (context.permanentCollection !== null)
    context.mapRoute(context.permanentCollection, museumRoutes.collection);
  mapPublicationRoutes(context, acquisitions);
  mapSupersededRoutes(context);

  const { subjectHref } = context;
  const people = artists.filter((artist) => !artist.isOrganization);
  const organizations = artists.filter((artist) => artist.isOrganization);

  return {
    source: sourceOf(view),
    counts: {
      works: works.length,
      worksInCollection: works.filter((work) => work.status === "inCollection")
        .length,
      worksComing: works.filter((work) => work.status === "coming").length,
      artists: people.length,
      acquisitions: acquisitions.length,
      decisions: decisions.length,
      texts: context.documents.length,
      records: context.records.length,
    },
    works,
    artists,
    acquisitions: [...acquisitions].sort((left, right) =>
      (right.date ?? "").localeCompare(left.date ?? "")
    ),
    series,
    decisions,
    policies,
    essays,
    aboutTexts,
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
    aboutTextBySlug: indexBy(aboutTexts, (item) => item.slug),
    standardsFor: standardsBuilder(context),
    hrefForSubject: (subjectId: Hex) => subjectHref.get(subjectId) ?? null,
    hrefForPath: pathResolver(context),
    hrefForSourceFile: sourceFileResolver(view.snapshot.media.fileCids),
  };
}
