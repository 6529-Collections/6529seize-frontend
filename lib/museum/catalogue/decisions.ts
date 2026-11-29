import { familyOf, slug } from "@/lib/museum/onchain/fields";
import type { CatalogueContext, DecisionDraft, GroupContext } from "./context";
import { acquisitionTitleOf, groupIndexOf, groupOfAbout } from "./groups";
import { observationOf, sourceIds, type Observation } from "./observations";
import { isoDate, localIdOf, proofOf, type Rec } from "./recordFields";
import { titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type { CatalogueDecision, CatalogueLink } from "./types";

/* ------------------------------------------------------------ decisions */

const DECISION_TYPES: Record<string, CatalogueDecision["type"]> = {
  gift_acceptance: "giftAcceptance",
  accession: "accession",
  policy_adoption: "policyAdoption",
  selection: "selection",
  approval: "approval",
  grant_award: "grantAward",
  governance: "governance",
  purchase: "purchase",
};

function decisionGroupIndexes(context: GroupContext, record: Rec): number[] {
  const indexes = new Set<number>();
  for (const item of context.view.aboutOf(record)) {
    const index = groupIndexOf(context.groups, item);
    if (index !== -1) indexes.add(index);
  }
  const local = localIdOf(record);
  context.groups.forEach((group, index) => {
    if (local !== null && group.some((member) => sourceIds(member).has(local))) indexes.add(index);
  });
  return [...indexes];
}

function observationForGroup(
  context: GroupContext,
  observations: readonly Observation[],
  index: number
): Observation | null {
  const ids = new Set((context.groups[index] ?? []).flatMap((record) => [...sourceIds(record)]));
  return observations.find((item) => {
    const local = localIdOf(item.record);
    return local !== null && ids.has(local);
  }) ?? null;
}

/** Decisions: PRV_DECISION records, with the Wave observations they cite. */
export function decisionDraftsOf(context: GroupContext): DecisionDraft[] {
  const observations = context.records
    .map((record) => observationOf(record))
    .filter((item): item is Observation => item !== null);
  const decisionRecords = context.records.filter((record) => familyOf(record) === "PRV_DECISION");
  const decisionDrafts: DecisionDraft[] = decisionRecords.map((record) => {
    const groups = decisionGroupIndexes(context, record);
    const type = DECISION_TYPES[record.profile?.kind ?? ""] ?? "governance";
    const local = localIdOf(record);
    const cited =
      observations.find((item) => {
        const ids = sourceIds(item.record);
        return local !== null && ids.has(local);
      }) ??
      (type === "accession"
        ? null
        : groups.map((index) => observationForGroup(context, observations, index)).find((item) => item !== null)) ??
      null;
    return { record, observation: cited, groups, type };
  });
  // A Wave observation no decision record cites stands for the Network's decision itself.
  const citedObservations = new Set(
    decisionDrafts.map((draft) => draft.observation?.record.subjectId).filter(Boolean)
  );
  for (const observation of observations) {
    if (citedObservations.has(observation.record.subjectId)) continue;
    const local = localIdOf(observation.record);
    const groups = context.groups
      .map((group, index) => (group.some((member) => local !== null && sourceIds(member).has(local)) ? index : -1))
      .filter((index) => index !== -1);
    decisionDrafts.push({ record: observation.record, observation, groups, type: "giftAcceptance" });
  }
  return decisionDrafts;
}

/** Groups whose works are coming: an adopted Wave decision or an accession. */
export function adoptedGroupsOf(drafts: readonly DecisionDraft[]): Set<number> {
  return new Set(
    drafts
      .filter((draft) => draft.observation?.outcome === "adopted" || draft.type === "accession")
      .flatMap((draft) => draft.groups)
  );
}

export function decisionId(draft: DecisionDraft): string {
  return draft.observation?.serial ?? slug(localIdOf(draft.record) ?? draft.record.subjectId);
}

function decisionOf(context: CatalogueContext, draft: DecisionDraft): CatalogueDecision {
  const { view, subjectHref } = context;
  const id = decisionId(draft);
  const href = museumRoutes.decision(id);
  subjectHref.set(draft.record.subjectId, href);
  if (draft.observation !== null) subjectHref.set(draft.observation.record.subjectId, href);
  const groupTitle = draft.groups.length > 0 ? acquisitionTitleOf(view, context.groups[draft.groups[0]!] ?? []) : null;
  const ownLabel = titleOf(view, draft.record);
  const text = context.textsFor((home, record) => home.kind === "acquisition" && record.profile?.kind === "program_text" && draft.groups.includes(groupOfAbout(context, home.about)))[0] ?? null;
  return {
    id,
    href,
    title: groupTitle ?? (/^6529NM/u.test(ownLabel) ? id : ownLabel),
    type: draft.type,
    outcome: draft.observation?.outcome ?? null,
    date: draft.observation?.date ?? isoDate(draft.record.profile?.effectiveAt ?? null),
    voters: draft.observation?.voters ?? null,
    wave: draft.observation?.waveUrl === null || draft.observation === null ? null : { label: id, href: draft.observation.waveUrl },
    text,
    acquisitions: draft.groups.map((index) => context.acquisitionLinks[index]).filter((item): item is CatalogueLink => item !== undefined),
    policies: [],
    proof: proofOf(draft.record),
  };
}

export function buildDecisions(context: CatalogueContext): CatalogueDecision[] {
  return context.decisionDrafts
    .map((draft) => decisionOf(context, draft))
    .sort((left, right) => (right.date ?? "").localeCompare(left.date ?? ""));
}
