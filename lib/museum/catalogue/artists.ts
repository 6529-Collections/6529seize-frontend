import {
  asRecord,
  bodyOf,
  identifiersOf,
  museumExt,
} from "@/lib/museum/onchain/fields";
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
import type {
  CatalogueArtist,
  CatalogueLink,
  CatalogueText,
  CatalogueWork,
} from "./types";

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

function artistIdentityOf(context: BaseContext, group: Rec[]): ArtistIdentity {
  const { view } = context;
  // The person's current record is the page; a superseded record it folds in keeps its old address.
  const current = group.filter((record) => !isSuperseded(record));
  const primary =
    current.find((record) => oldRoute(record) !== null) ??
    current[0] ??
    group[0]!;
  // The page's record identifies the person; never the name.
  const key = primary.subjectId;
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

/** ULAN and Wikidata IDs a record gives in `body.identifiers`, as `scheme:value`. */
function authorityIds(record: Rec): string[] {
  return (["ulan", "wikidata"] as const).flatMap((scheme) =>
    identifiersOf(record, scheme)
      .map((value) => value.trim().toUpperCase())
      .filter((value) => value !== "")
      .map((value) => `${scheme}:${value}`)
  );
}

/** Disjoint sets of subject IDs: `union` joins two sets, `find` names one. */
function unionFind(): {
  readonly find: (id: string) => string;
  readonly union: (left: string, right: string) => void;
} {
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let root = id;
    while (parent.has(root) && parent.get(root) !== root) {
      root = parent.get(root)!;
    }
    parent.set(id, root);
    return root;
  };
  const union = (left: string, right: string) => {
    const a = find(left);
    const b = find(right);
    if (a !== b) parent.set(b, a);
  };
  return { find, union };
}

const idOf = (record: Rec): string => record.subjectId.toLowerCase();

/**
 * Joins each record with the records it names (`linkedSubjects`) and with
 * the records that share one of its ULAN or Wikidata IDs.
 */
function joinByIdentifiers(
  records: readonly Rec[],
  union: (left: string, right: string) => void
): void {
  const known = new Set(records.map(idOf));
  const byAuthority = new Map<string, string>();
  for (const record of records) {
    const id = idOf(record);
    for (const linked of linkedSubjects(record)) {
      if (known.has(linked)) union(id, linked);
    }
    for (const authority of authorityIds(record)) {
      const first = byAuthority.get(authority);
      if (first === undefined) byAuthority.set(authority, id);
      else union(first, id);
    }
  }
}

/**
 * Agent records grouped by what identifies a person or organization: a
 * superseded record and the record that supersedes it, a record and the
 * records it names in `merged_agent_records` or its authority record IDs,
 * and records that share a ULAN or Wikidata ID. A display name never merges
 * two records, so two people with the same name get two pages. A
 * superseded record that reaches no current record has no group.
 */
function agentGroups(
  context: BaseContext,
  current: readonly Rec[]
): Rec[][] {
  const superseded = context.superseded.filter((record) => {
    const kind = entityKind(record);
    return kind === "agent" || kind === "group";
  });
  const { find, union } = unionFind();
  joinByIdentifiers([...current, ...superseded], union);
  const currentIds = new Set(current.map(idOf));
  for (const record of superseded) {
    const successor = idOf(context.currentOf(record));
    if (currentIds.has(successor)) union(successor, idOf(record));
  }
  // Groups in the order of their first current record, as pages are listed.
  const groups = new Map<string, Rec[]>();
  for (const record of current) {
    const root = find(idOf(record));
    groups.set(root, [...(groups.get(root) ?? []), record]);
  }
  for (const record of superseded) {
    groups.get(find(idOf(record)))?.push(record);
  }
  return [...groups.values()];
}

/**
 * Artist drafts, one per person or organization as `agentGroups` finds
 * them; maps each agent record's address as it goes. A superseded agent
 * record (release 3's `AGT-`) folds into the person's current `ART-` record
 * and is never a page of its own. Artists and organizations each get unique
 * addresses among their own kind.
 */
export function artistDraftsOf(context: BaseContext): ArtistDraft[] {
  const { byKind } = context;
  const institution = context.records.find(
    (record) =>
      entityKind(record) === "group" && oldRoute(record) === "/museum/network"
  );
  const agentRecords = [...byKind("agent"), ...byKind("group")].filter(
    (record) => record.subjectId !== institution?.subjectId
  );
  const identities = agentGroups(context, agentRecords).map((group) =>
    artistIdentityOf(context, group)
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

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Subject IDs, lower case, of the agent records a record says are the same
 * person or organization: those it carries (`merged_agent_records`) and its
 * authority record IDs (`profile.authority.authority_record_ids`).
 */
function linkedSubjects(record: Rec): string[] {
  const ns = record.profile?.ns;
  if (ns === undefined) return [];
  const authority = asRecord(museumProfile(record)["authority"]);
  return [
    ...listOf(museumExt(record)?.["merged_agent_records"]),
    ...listOf(authority?.["authority_record_ids"]),
  ]
    .map((item) =>
      typeof item === "string" ? item : stringOf(asRecord(item)?.["local_id"])
    )
    .filter(
      (localId): localId is string => localId !== null && localId.trim() !== ""
    )
    .map((localId) => profileSubjectId(ns, "PRV_ENTITY", localId.trim()));
}

export function artistsBySubject(
  drafts: readonly ArtistDraft[]
): Map<string, ArtistDraft> {
  const artistBySubject = new Map<string, ArtistDraft>();
  for (const draft of drafts) {
    for (const record of draft.records) {
      artistBySubject.set(record.subjectId, draft);
      for (const merged of linkedSubjects(record)) {
        if (!artistBySubject.has(merged)) artistBySubject.set(merged, draft);
      }
    }
  }
  return artistBySubject;
}

/**
 * An artist's study, found by name because a study names its artist in
 * words: one whose names include the artist's, then one that names the
 * artist within a longer name, then a series text titled with the name.
 */
function studyOf(
  textsFor: TextContext["textsFor"],
  name: string
): CatalogueText | null {
  if (name === "") return null;
  return (
    textsFor(
      (home) =>
        home.kind === "artist" &&
        home.names.some((item) => nameKey(item) === name)
    )[0] ??
    textsFor(
      (home) =>
        home.kind === "artist" &&
        home.names.some((item) => hasWords(nameKey(item), name))
    )[0] ??
    textsFor(
      (home) => home.kind === "series" && nameKey(home.title) === name
    )[0] ??
    null
  );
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
      const study = studyOf(textsFor, nameKey(draft.name));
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
