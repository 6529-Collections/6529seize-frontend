import {
  cleanLabel,
  documentPath,
  identifiersOf,
  slug,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { setRole } from "./classify";
import type { BaseContext, GroupContext } from "./context";
import { sourceIds } from "./observations";
import {
  lastSegment,
  localIdOf,
  nameKey,
  oldRoute,
  uniqueBy,
  type Rec,
} from "./recordFields";
import { membersOf, related, titleOf, workOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type { CatalogueLink } from "./types";

/* Sets: the Collection, acquisitions (merged by shared works), series. */

/** The works a set holds, through `body.members` or member_of relations. */
export function memberWorks(context: BaseContext, record: Rec): Rec[] {
  const { view, workRecords } = context;
  const viaMembers = membersOf(view, record);
  const viaRelations = related(view, record, "member_of", "in");
  return uniqueBy(
    [...viaMembers, ...viaRelations]
      .map((item) => workOf(view, item, workRecords))
      .filter((item): item is Rec => item !== null),
    (item) => item.subjectId
  );
}

export function groupContext(context: BaseContext): GroupContext {
  const { byKind } = context;
  const setRecords = [...byKind("set"), ...byKind("collection"), ...byKind("exhibition")];
  const permanentCollection = setRecords.find((record) => setRole(record) === "collection") ?? null;
  const acquisitionSets = setRecords.filter((record) => setRole(record) === "acquisition");
  const groups: Rec[][] = [];
  for (const record of acquisitionSets) {
    const works = new Set(memberWorks(context, record).map((work) => work.subjectId));
    const numbers = identifiersOf(record, "accession_number");
    const group = groups.find((existing) =>
      existing.some(
        (other) =>
          memberWorks(context, other).some((work) => works.has(work.subjectId)) ||
          identifiersOf(other, "accession_number").some((value) => numbers.includes(value))
      )
    );
    if (group === undefined) groups.push([record]);
    else group.push(record);
  }
  return { ...context, setRecords, permanentCollection, groups, programs: byKind("program") };
}

export function programTitlesFor(context: GroupContext, group: readonly Rec[]): string[] {
  const { view } = context;
  const ids = new Set(group.flatMap((record) => [...sourceIds(record)]));
  return context.programs
    .filter((program) => {
      const local = localIdOf(program);
      return (local !== null && ids.has(local)) ||
        group.some((record) => nameKey(titleOf(view, record)) === nameKey(titleOf(view, program)));
    })
    .map((program) => titleOf(view, program));
}

export function groupIndexOf(groups: GroupContext["groups"], record: Rec): number {
  return groups.findIndex((group) =>
    group.some((member) => member.subjectId === record.subjectId) ||
    group.some((member) => {
      const local = localIdOf(member);
      return local !== null && identifiersOf(record, "accession_number").includes(local);
    })
  );
}

/** The acquisition a program produced: the group with a record of the same title. */
export function groupOfProgram(context: GroupContext, program: Rec): number {
  const { view } = context;
  return context.groups.findIndex((group) =>
    group.some((member) => nameKey(titleOf(view, member)) === nameKey(titleOf(view, program)))
  );
}

export function groupOfAbout(context: GroupContext, about: readonly Rec[]): number {
  const { groups } = context;
  for (const item of about) {
    const index = groupIndexOf(groups, item);
    if (index !== -1) return index;
    const local = localIdOf(item);
    const viaSource = groups.findIndex((group) =>
      group.some((member) => local !== null && (localIdOf(member) === local || sourceIds(member).has(local)))
    );
    if (viaSource !== -1) return viaSource;
    const program = context.programs.find((entry) => entry.subjectId === item.subjectId);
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
  const accession = /records\/accessions\/(6529NM\.\d{4}\.\d{3})\//u.exec(path)?.[1];
  if (accession !== undefined) {
    return groups.findIndex((group) =>
      group.some((member) => identifiersOf(member, "accession_number").includes(accession))
    );
  }
  const folder = /records\/(?:proposed-gifts|programs)\/(6529NM-[A-Z]+-[\d-]+)\//u.exec(path)?.[1];
  if (folder !== undefined) {
    const bySource = groups.findIndex((group) => group.some((member) => sourceIds(member).has(folder)));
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

export function groupOfWork(context: GroupContext, work: Rec): number {
  return context.groups.findIndex((group) =>
    group.some((record) => memberWorks(context, record).some((item) => item.subjectId === work.subjectId))
  );
}

export function acquisitionSlugOf(view: OnchainMuseumView, group: readonly Rec[]): string {
  for (const record of group) {
    const fromRoute = lastSegment(oldRoute(record), "acquisitions");
    if (fromRoute !== null) return fromRoute;
  }
  const named = group.find((record) => identifiersOf(record, "accession_number").length === 0) ?? group[0]!;
  return slug(titleOf(view, named));
}

export function acquisitionTitleOf(view: OnchainMuseumView, group: readonly Rec[]): string {
  const routed = group.find((record) => oldRoute(record) !== null);
  const named = routed ?? group.find((record) => identifiersOf(record, "accession_number").length === 0) ?? group[0]!;
  return titleOf(view, named);
}

export function seriesSlugOf(view: OnchainMuseumView, record: Rec): string {
  return lastSegment(oldRoute(record), "projects") ?? slug(titleOf(view, record));
}

export function seriesLinkOf(view: OnchainMuseumView, record: Rec): CatalogueLink {
  return {
    label: titleOf(view, record),
    href: museumRoutes.series(seriesSlugOf(view, record)),
  };
}
