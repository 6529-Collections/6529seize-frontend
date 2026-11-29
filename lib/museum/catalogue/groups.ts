import {
  cleanLabel,
  documentPath,
  identifiersOf,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { setRole } from "./classify";
import type { BaseContext, CatalogueContext, GroupContext } from "./context";
import { sourceIds } from "./observations";
import {
  catalogueSlug,
  lastSegment,
  localIdOf,
  nameKey,
  oldRoute,
  uniqueBy,
  uniqueSlugs,
  type Rec,
  type SlugCandidate,
} from "./recordFields";
import { membersOf, related, titleOf, workOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type { CatalogueLink } from "./types";

/* Sets: the Collection, acquisitions (merged by shared works), series. */

/** Member works per set, computed once per snapshot view. */
const memberCache = new WeakMap<OnchainMuseumView, Map<string, Rec[]>>();

/** The works a set holds, through `body.members` or member_of relations. */
export function memberWorks(context: BaseContext, record: Rec): Rec[] {
  const { view, workRecords } = context;
  let cache = memberCache.get(view);
  if (cache === undefined) {
    cache = new Map();
    memberCache.set(view, cache);
  }
  const cached = cache.get(record.subjectId);
  if (cached !== undefined) return cached;
  const viaMembers = membersOf(view, record);
  const viaRelations = related(view, record, "member_of", "in");
  const works = uniqueBy(
    [...viaMembers, ...viaRelations]
      .map((item) => workOf(view, item, workRecords))
      .filter((item): item is Rec => item !== null),
    (item) => item.subjectId
  );
  cache.set(record.subjectId, works);
  return works;
}

/** The group that shares a work or an accession number with a set. */
function sharingGroup(
  context: BaseContext,
  groups: readonly Rec[][],
  record: Rec
): Rec[] | undefined {
  const works = new Set(
    memberWorks(context, record).map((work) => work.subjectId)
  );
  const numbers = identifiersOf(record, "accession_number");
  return groups.find((existing) =>
    existing.some(
      (other) =>
        memberWorks(context, other).some((work) => works.has(work.subjectId)) ||
        identifiersOf(other, "accession_number").some((value) =>
          numbers.includes(value)
        )
    )
  );
}

/**
 * Release 3: each curated acquisition (a set with the lot term) is one
 * acquisition. The accessioned lot joins it by accession number or shared
 * works, and a superseded accession entity joins the acquisition it names;
 * neither is ever an acquisition of its own.
 */
function classifiedGroups(
  context: BaseContext,
  setRecords: readonly Rec[]
): Rec[][] {
  const groups: Rec[][] = [];
  for (const record of setRecords.filter(
    (item) => setRole(item, true) === "acquisition"
  )) {
    const group = sharingGroup(context, groups, record);
    if (group === undefined) groups.push([record]);
    else group.push(record);
  }
  for (const record of setRecords.filter(
    (item) => setRole(item, true) === "lot"
  )) {
    sharingGroup(context, groups, record)?.push(record);
  }
  for (const record of context.superseded) {
    const target = context.currentOf(record);
    groups
      .find((group) =>
        group.some((member) => member.subjectId === target.subjectId)
      )
      ?.push(record);
  }
  return groups;
}

export function groupContext(context: BaseContext): GroupContext {
  const { byKind, classified } = context;
  const setRecords = [
    ...byKind("set"),
    ...byKind("collection"),
    ...byKind("exhibition"),
  ];
  const permanentCollection =
    setRecords.find((record) => setRole(record, classified) === "collection") ??
    null;
  if (classified) {
    const groups = classifiedGroups(context, setRecords);
    return {
      ...context,
      setRecords,
      permanentCollection,
      groups,
      programs: byKind("program"),
    };
  }
  const acquisitionSets = setRecords.filter(
    (record) => setRole(record) === "acquisition"
  );
  const groups: Rec[][] = [];
  for (const record of acquisitionSets) {
    const group = sharingGroup(context, groups, record);
    if (group === undefined) groups.push([record]);
    else group.push(record);
  }
  return {
    ...context,
    setRecords,
    permanentCollection,
    groups,
    programs: byKind("program"),
  };
}

export function programTitlesFor(
  context: GroupContext,
  group: readonly Rec[]
): string[] {
  const { view } = context;
  const ids = new Set(group.flatMap((record) => [...sourceIds(record)]));
  return context.programs
    .filter((program) => {
      const local = localIdOf(program);
      return (
        (local !== null && ids.has(local)) ||
        group.some(
          (record) =>
            nameKey(titleOf(view, record)) === nameKey(titleOf(view, program))
        )
      );
    })
    .map((program) => titleOf(view, program));
}

export function groupIndexOf(
  groups: GroupContext["groups"],
  record: Rec
): number {
  return groups.findIndex(
    (group) =>
      group.some((member) => member.subjectId === record.subjectId) ||
      group.some((member) => {
        const local = localIdOf(member);
        return (
          local !== null &&
          identifiersOf(record, "accession_number").includes(local)
        );
      })
  );
}

/** The acquisition a program produced: the group with a record of the same title. */
export function groupOfProgram(context: GroupContext, program: Rec): number {
  const { view } = context;
  return context.groups.findIndex((group) =>
    group.some(
      (member) =>
        nameKey(titleOf(view, member)) === nameKey(titleOf(view, program))
    )
  );
}

export function groupOfAbout(
  context: GroupContext,
  about: readonly Rec[]
): number {
  const { groups } = context;
  for (const item of about) {
    const index = groupIndexOf(groups, item);
    if (index !== -1) return index;
    const local = localIdOf(item);
    const viaSource = groups.findIndex((group) =>
      group.some(
        (member) =>
          local !== null &&
          (localIdOf(member) === local || sourceIds(member).has(local))
      )
    );
    if (viaSource !== -1) return viaSource;
    const program = context.programs.find(
      (entry) => entry.subjectId === item.subjectId
    );
    if (program !== undefined) {
      const byTitle = groupOfProgram(context, program);
      if (byTitle !== -1) return byTitle;
    }
  }
  return -1;
}

export function groupOfPath(context: GroupContext, record: Rec): number {
  const { groups, view } = context;
  const path = documentPath(record) ?? "";
  const accession = /records\/accessions\/(6529NM\.\d{4}\.\d{3})\//u.exec(
    path
  )?.[1];
  if (accession !== undefined) {
    return groups.findIndex((group) =>
      group.some((member) =>
        identifiersOf(member, "accession_number").includes(accession)
      )
    );
  }
  const folder =
    /records\/(?:proposed-gifts|programs)\/(6529NM-[A-Z]+-[\d-]+)\//u.exec(
      path
    )?.[1];
  if (folder !== undefined) {
    const bySource = groups.findIndex((group) =>
      group.some((member) => sourceIds(member).has(folder))
    );
    if (bySource !== -1) return bySource;
  }
  if (record.profile?.kind === "program_text") {
    const label = nameKey(cleanLabel(view.labelOf(record)));
    return groups.findIndex((group) =>
      group.some((member) => {
        const title = nameKey(titleOf(view, member));
        return title !== "" && label.startsWith(title);
      })
    );
  }
  return -1;
}

/** Each work's first acquisition group, computed once per group list. */
const workGroupCache = new WeakMap<
  GroupContext["groups"],
  Map<string, number>
>();

export function groupOfWork(context: GroupContext, work: Rec): number {
  let index = workGroupCache.get(context.groups);
  if (index === undefined) {
    const built = new Map<string, number>();
    context.groups.forEach((group, groupIndex) => {
      for (const record of group) {
        for (const item of memberWorks(context, record)) {
          if (!built.has(item.subjectId)) built.set(item.subjectId, groupIndex);
        }
      }
    });
    index = built;
    workGroupCache.set(context.groups, index);
  }
  return index.get(work.subjectId) ?? -1;
}

function acquisitionSlugCandidate(
  view: OnchainMuseumView,
  group: readonly Rec[]
): SlugCandidate {
  for (const record of group) {
    const fromRoute = lastSegment(oldRoute(record), "acquisitions");
    if (fromRoute !== null)
      return { slug: fromRoute, fixed: true, localId: localIdOf(record) };
  }
  const named =
    group.find(
      (record) => identifiersOf(record, "accession_number").length === 0
    ) ?? group[0]!;
  return {
    slug: catalogueSlug(titleOf(view, named), localIdOf(named) ?? ""),
    fixed: false,
    localId: localIdOf(named),
  };
}

/** Each acquisition group's address segment, unique among the groups. */
export function acquisitionSlugsOf(
  view: OnchainMuseumView,
  groups: readonly (readonly Rec[])[]
): string[] {
  return uniqueSlugs(
    groups.map((group) => acquisitionSlugCandidate(view, group))
  );
}

export function acquisitionTitleOf(
  view: OnchainMuseumView,
  group: readonly Rec[]
): string {
  const routed = group.find((record) => oldRoute(record) !== null);
  const named =
    routed ??
    group.find(
      (record) => identifiersOf(record, "accession_number").length === 0
    ) ??
    group[0]!;
  return titleOf(view, named);
}

function seriesSlugCandidate(
  view: OnchainMuseumView,
  record: Rec
): SlugCandidate {
  const fromRoute = lastSegment(oldRoute(record), "projects");
  return {
    slug:
      fromRoute ?? catalogueSlug(titleOf(view, record), localIdOf(record) ?? ""),
    fixed: fromRoute !== null,
    localId: localIdOf(record),
  };
}

/** Each series record's address segment, unique among them, by subject. */
export function seriesSlugsOf(
  view: OnchainMuseumView,
  records: readonly Rec[]
): Map<string, string> {
  const slugs = uniqueSlugs(
    records.map((record) => seriesSlugCandidate(view, record))
  );
  return new Map(
    records.map((record, index) => [record.subjectId, slugs[index]!])
  );
}

/** A series record's address segment: its unique one, else its own. */
export function seriesSlugOf(
  context: Pick<CatalogueContext, "view" | "seriesSlugs">,
  record: Rec
): string {
  return (
    context.seriesSlugs.get(record.subjectId) ??
    seriesSlugCandidate(context.view, record).slug
  );
}

export function seriesLinkOf(
  context: Pick<CatalogueContext, "view" | "seriesSlugs">,
  record: Rec
): CatalogueLink {
  return {
    label: titleOf(context.view, record),
    href: museumRoutes.series(seriesSlugOf(context, record)),
  };
}
