import { asRecord, bodyOf, museumExt } from "@/lib/museum/onchain/fields";
import { profileSubjectId } from "@/lib/museum/onchain/profile";
import type { ArtistDraft, BaseContext, TextContext } from "./context";
import { publicCollectionsFor } from "./publicCollections";
import {
  catalogueSlug,
  entityKind,
  hasWords,
  isSuperseded,
  lastSegment,
  localIdOf,
  museumProfile,
  nameKey,
  oldRoute,
  proofOf,
  stringOf,
  uniqueBy,
  uniqueSlugs,
  type Rec,
  type SlugCandidate,
} from "./recordFields";
import { titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type { CatalogueArtist, CatalogueLink, CatalogueWork } from "./types";

/* Artists: one per person or organization, merging duplicate records. */

export function artistLink(draft: ArtistDraft): CatalogueLink {
  return { label: draft.name, href: draft.href };
}

/** Who a group of agent records is, before its address is fixed. */
interface ArtistIdentity {
  readonly key: string;
  readonly group: Rec[];
  readonly primary: Rec;
  readonly isOrganization: boolean;
  readonly slug: SlugCandidate;
}

function artistIdentityOf(
  context: BaseContext,
  key: string,
  group: Rec[]
): ArtistIdentity {
  const { view } = context;
  // The person's current record is the page; a superseded record it folds in keeps its old address.
  const current = group.filter((record) => !isSuperseded(record));
  const primary =
    current.find((record) => oldRoute(record) !== null) ??
    current[0] ??
    group[0]!;
  const routed = group.find((record) => oldRoute(record) !== null) ?? primary;
  const isOrganization =
    group.some((record) => entityKind(record) === "group") ||
    /organi[sz]ation|collective|agency|publisher|platform/iu.test(
      stringOf(museumProfile(primary)["agent_kind"]) ?? ""
    );
  const route = oldRoute(routed);
  const routeSlug =
    lastSegment(route, isOrganization ? "organizations" : "artists") ??
    lastSegment(route, "artists") ??
    lastSegment(route, "organizations");
  return {
    key,
    group,
    primary,
    isOrganization,
    slug: {
      slug:
        routeSlug ??
        catalogueSlug(titleOf(view, primary), localIdOf(primary) ?? key),
      fixed: routeSlug !== null,
      localId: localIdOf(primary),
    },
  };
}

function artistDraftOf(
  context: BaseContext,
  identity: ArtistIdentity,
  artistSlug: string
): ArtistDraft {
  const { key, group, primary, isOrganization } = identity;
  const href = isOrganization
    ? museumRoutes.organization(artistSlug)
    : museumRoutes.artist(artistSlug);
  for (const record of group) context.mapRoute(record, href);
  return {
    key,
    records: group,
    primary,
    slug: artistSlug,
    href,
    name: titleOf(context.view, primary),
    isOrganization,
  };
}

/**
 * Artist drafts, keyed by name; maps each agent record's address as it goes.
 * A superseded agent record (release 3's `AGT-`) folds into the person's
 * current `ART-` record and is never a page of its own. Artists and
 * organizations each get unique addresses among their own kind.
 */
export function artistDraftsOf(context: BaseContext): ArtistDraft[] {
  const { view, byKind } = context;
  const institution = context.records.find(
    (record) =>
      entityKind(record) === "group" && oldRoute(record) === "/museum/network"
  );
  const agentRecords = [...byKind("agent"), ...byKind("group")].filter(
    (record) => record.subjectId !== institution?.subjectId
  );
  const artistGroups = new Map<string, Rec[]>();
  const keyOf = new Map<string, string>();
  for (const record of agentRecords) {
    const key =
      nameKey(titleOf(view, record)) || (localIdOf(record) ?? record.subjectId);
    artistGroups.set(key, [...(artistGroups.get(key) ?? []), record]);
    keyOf.set(record.subjectId, key);
  }
  for (const record of context.superseded) {
    const kind = entityKind(record);
    if (kind !== "agent" && kind !== "group") continue;
    const key =
      keyOf.get(context.currentOf(record).subjectId) ??
      nameKey(titleOf(view, record));
    artistGroups.get(key)?.push(record);
  }
  const identities = [...artistGroups.entries()].map(([key, group]) =>
    artistIdentityOf(context, key, group)
  );
  const slugs = new Map<ArtistIdentity, string>();
  for (const isOrganization of [false, true]) {
    const ofKind = identities.filter(
      (identity) => identity.isOrganization === isOrganization
    );
    uniqueSlugs(ofKind.map((identity) => identity.slug)).forEach(
      (slug, index) => slugs.set(ofKind[index]!, slug)
    );
  }
  return identities.map((identity) =>
    artistDraftOf(context, identity, slugs.get(identity)!)
  );
}

/** Subject IDs of the agent records a current record says it carries (`merged_agent_records`). */
function mergedSubjects(record: Rec): string[] {
  const merged = museumExt(record)?.["merged_agent_records"];
  const ns = record.profile?.ns;
  if (!Array.isArray(merged) || ns === undefined) return [];
  return merged
    .map((item) =>
      typeof item === "string" ? item : stringOf(asRecord(item)?.["local_id"])
    )
    .filter(
      (localId): localId is string => localId !== null && localId.trim() !== ""
    )
    .map((localId) => profileSubjectId(ns, "PRV_ENTITY", localId));
}

export function artistsBySubject(
  drafts: readonly ArtistDraft[]
): Map<string, ArtistDraft> {
  const artistBySubject = new Map<string, ArtistDraft>();
  for (const draft of drafts) {
    for (const record of draft.records) {
      artistBySubject.set(record.subjectId, draft);
      for (const merged of mergedSubjects(record)) {
        if (!artistBySubject.has(merged)) artistBySubject.set(merged, draft);
      }
    }
  }
  return artistBySubject;
}

export function buildArtists(
  context: TextContext,
  drafts: readonly ArtistDraft[],
  works: readonly CatalogueWork[]
): CatalogueArtist[] {
  const { textsFor } = context;
  return drafts
    .map((draft) => {
      const artistWorks = works.filter((work) =>
        work.artists.some((item) => item.href === draft.href)
      );
      const study =
        textsFor(
          (home) =>
            home.kind === "artist" &&
            home.names.some((name) => nameKey(name) === draft.key)
        )[0] ??
        textsFor(
          (home) =>
            home.kind === "artist" &&
            home.names.some((name) => hasWords(nameKey(name), draft.key))
        )[0] ??
        textsFor(
          (home) => home.kind === "series" && nameKey(home.title) === draft.key
        )[0] ??
        null;
      return {
        slug: draft.slug,
        href: draft.href,
        name: draft.name,
        isOrganization: draft.isOrganization,
        nationalityAndDates:
          stringOf(bodyOf(draft.primary)["nationality_and_dates"]) ?? null,
        publicCollections: publicCollectionsFor(draft.records),
        study,
        works: artistWorks,
        series: uniqueBy(
          artistWorks.flatMap((work) => work.series),
          (item) => item.href
        ),
        proof: proofOf(draft.primary),
      };
    })
    .filter((artist) => artist.works.length > 0 || artist.study !== null);
}
