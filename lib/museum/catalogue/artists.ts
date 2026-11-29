import { bodyOf, slug } from "@/lib/museum/onchain/fields";
import type { ArtistDraft, BaseContext, TextContext } from "./context";
import { publicCollectionsFor } from "./publicCollections";
import {
  entityKind,
  lastSegment,
  museumProfile,
  nameKey,
  oldRoute,
  proofOf,
  stringOf,
  uniqueBy,
  type Rec,
} from "./recordFields";
import { titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type { CatalogueArtist, CatalogueLink, CatalogueWork } from "./types";

/* Artists: one per person or organization, merging duplicate records. */

export function artistLink(draft: ArtistDraft): CatalogueLink {
  return { label: draft.name, href: draft.href };
}

function artistDraftOf(context: BaseContext, key: string, group: Rec[]): ArtistDraft {
  const { view } = context;
  const primary = group.find((record) => oldRoute(record) !== null) ?? group[0]!;
  const isOrganization =
    group.some((record) => entityKind(record) === "group") ||
    /organi[sz]ation|collective|agency|publisher|platform/iu.test(
      stringOf(museumProfile(primary)["agent_kind"]) ?? ""
    );
  const route = oldRoute(primary);
  const routeSlug =
    lastSegment(route, isOrganization ? "organizations" : "artists") ??
    lastSegment(route, "artists") ??
    lastSegment(route, "organizations");
  const artistSlug = routeSlug ?? slug(titleOf(view, primary));
  const href = isOrganization
    ? museumRoutes.organization(artistSlug)
    : museumRoutes.artist(artistSlug);
  for (const record of group) context.mapRoute(record, href);
  return { key, records: group, primary, slug: artistSlug, href, name: titleOf(view, primary), isOrganization };
}

/** Artist drafts, keyed by name; maps each agent record's address as it goes. */
export function artistDraftsOf(context: BaseContext): ArtistDraft[] {
  const { view, byKind } = context;
  const institution = context.records.find(
    (record) => entityKind(record) === "group" && oldRoute(record) === "/museum/network"
  );
  const agentRecords = [...byKind("agent"), ...byKind("group")].filter(
    (record) => record.subjectId !== institution?.subjectId
  );
  const artistGroups = new Map<string, Rec[]>();
  for (const record of agentRecords) {
    const key = nameKey(titleOf(view, record));
    artistGroups.set(key, [...(artistGroups.get(key) ?? []), record]);
  }
  return [...artistGroups.entries()].map(([key, group]) => artistDraftOf(context, key, group));
}

export function artistsBySubject(drafts: readonly ArtistDraft[]): Map<string, ArtistDraft> {
  const artistBySubject = new Map<string, ArtistDraft>();
  for (const draft of drafts) {
    for (const record of draft.records) artistBySubject.set(record.subjectId, draft);
  }
  return artistBySubject;
}

export function buildArtists(
  context: TextContext,
  drafts: readonly ArtistDraft[],
  works: readonly CatalogueWork[]
): CatalogueArtist[] {
  const { textsFor } = context;
  return drafts.map((draft) => {
    const artistWorks = works.filter((work) => work.artists.some((item) => item.href === draft.href));
    const study =
      textsFor((home) => home.kind === "artist" && home.names.some((name) => nameKey(name) === draft.key))[0] ??
      textsFor((home) => home.kind === "artist" && home.names.some((name) => nameKey(name).includes(draft.key)))[0] ??
      textsFor((home) => home.kind === "series" && nameKey(home.title) === draft.key)[0] ??
      null;
    return {
      slug: draft.slug,
      href: draft.href,
      name: draft.name,
      isOrganization: draft.isOrganization,
      nationalityAndDates: stringOf(bodyOf(draft.primary)["nationality_and_dates"]) ?? null,
      publicCollections: publicCollectionsFor(draft.name, draft.records),
      study,
      works: artistWorks,
      series: uniqueBy(artistWorks.flatMap((work) => work.series), (item) => item.href),
      proof: proofOf(draft.primary),
    };
  }).filter((artist) => artist.works.length > 0 || artist.study !== null);
}
