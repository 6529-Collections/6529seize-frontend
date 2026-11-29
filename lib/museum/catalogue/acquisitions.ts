import { identifiersOf } from "@/lib/museum/onchain/fields";
import { artistLink } from "./artists";
import { pathOf } from "./classify";
import type { CatalogueContext, DecisionDraft } from "./context";
import { decisionId } from "./decisions";
import { eventSteps, recordLinesFor } from "./events";
import {
  acquisitionSlugOf,
  acquisitionTitleOf,
  groupOfAbout,
  groupOfPath,
  groupOfProgram,
  memberWorks,
  programTitlesFor,
} from "./groups";
import {
  isoDate,
  museumProfile,
  nameKey,
  oldRoute,
  proofOf,
  stringOf,
  uniqueBy,
  type Rec,
} from "./recordFields";
import { textOf, titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type {
  CatalogueAcquisition,
  CatalogueLink,
  CatalogueRecordLine,
  CatalogueSignedStatement,
  CatalogueStatus,
  CatalogueText,
  CatalogueWork,
  Funding,
  PathStep,
} from "./types";

/* Acquisitions. */

function decisionLink(context: CatalogueContext, draft: DecisionDraft): CatalogueLink {
  return {
    label: draft.groups.length > 0 ? acquisitionTitleOf(context.view, context.groups[draft.groups[0]!] ?? []) : titleOf(context.view, draft.record),
    href: museumRoutes.decision(decisionId(draft)),
  };
}

function acquisitionStatus(
  context: CatalogueContext,
  groupWorks: readonly CatalogueWork[],
  index: number
): CatalogueStatus | null {
  const statuses = groupWorks.map((work) => work.status);
  if (groupWorks.length > 0 && statuses.every((value) => value === "inCollection")) return "inCollection";
  if (context.adoptedGroups.has(index)) return "coming";
  return null;
}

function acquisitionSteps(
  context: CatalogueContext,
  drafts: readonly DecisionDraft[],
  subjects: readonly Rec[]
): PathStep[] {
  const steps: PathStep[] = [];
  for (const draft of drafts) {
    const date = draft.observation?.date ?? isoDate(draft.record.profile?.effectiveAt ?? null);
    steps.push({
      step: draft.type === "accession" ? "accessioned" : "authorized",
      date,
      evidence: decisionLink(context, draft),
      transactionHash: null,
    });
  }
  steps.push(...eventSteps(context.view, subjects));
  steps.sort((left, right) => (left.date ?? "").localeCompare(right.date ?? ""));
  return steps;
}

/** Reports, dossiers and finding aids about the acquisition, as record lines. */
function recordTextsFor(context: CatalogueContext, index: number): CatalogueRecordLine[] {
  const { view } = context;
  return context.documents
    .filter((record) => !context.signedIds.has(record.subjectId))
    .filter((record) => {
      const home = context.homes.get(record.subjectId);
      if (home?.kind !== "acquisitionRecord") return false;
      return groupOfAbout(context, home.about) === index || groupOfPath(context, record) === index;
    })
    .map((record) => ({ record, text: textOf(view, record) }))
    .filter((item) => item.text !== null)
    .map(({ record, text }) => ({
      label: text!.title,
      date: isoDate(record.profile?.effectiveAt ?? null),
      proof: proofOf(record),
      text,
    }));
}

function statementsFor(
  context: CatalogueContext,
  group: readonly Rec[],
  subjects: readonly Rec[],
  index: number
): CatalogueSignedStatement[] {
  const { view } = context;
  const accessionNumbers = new Set(group.flatMap((record) => identifiersOf(record, "accession_number")));
  const groupSubjects = new Set(subjects.map((record) => record.subjectId));
  return context.signed
    .filter(({ record, statement }) =>
      statement.lots.some((lot) => accessionNumbers.has(lot)) ||
      view.aboutOf(record).some((item) => groupSubjects.has(item.subjectId)) ||
      groupOfAbout(context, view.aboutOf(record)) === index
    )
    .map(({ statement }) => statement);
}

/** The donor's artist page, when the public credit reads "Gift of …". */
function donorLink(context: CatalogueContext, credit: string | null): CatalogueLink | null {
  if (credit === null || !/^gift of /iu.test(credit)) return null;
  const donor = credit.replace(/^gift of /iu, "").trim();
  const draft = context.artistDrafts.find((item) => nameKey(item.name) === nameKey(donor));
  return draft === undefined ? null : artistLink(draft);
}

function catalogueAcquisition(
  context: CatalogueContext,
  workBySubject: ReadonlyMap<string, CatalogueWork>,
  group: readonly Rec[],
  index: number
): CatalogueAcquisition {
  const link = context.acquisitionLinks[index]!;
  for (const record of group) context.mapRoute(record, link.href);
  const groupWorks = uniqueBy(group.flatMap((record) => memberWorks(context, record)), (work) => work.subjectId)
    .map((work) => workBySubject.get(work.subjectId))
    .filter((work): work is CatalogueWork => work !== undefined);
  const subjects = [...group, ...groupWorks.map((work) => work.subject)];
  const drafts = context.decisionDrafts.filter((draft) => draft.groups.includes(index));
  const steps = acquisitionSteps(context, drafts, subjects);
  const groupTexts: CatalogueText[] = context.textsFor((home, record) => {
    if (home.kind !== "acquisition") return false;
    return groupOfAbout(context, home.about) === index || groupOfPath(context, record) === index;
  });
  const credit = group.map((record) => stringOf(museumProfile(record)["public_credit"])).find((value) => value !== null) ?? null;
  const accessionStep = steps.find((step) => step.step === "accessioned");
  const primary = group.find((record) => oldRoute(record) !== null) ?? group[0]!;
  const funding: Funding | null = null;
  return {
    slug: acquisitionSlugOf(context.view, group),
    href: link.href,
    title: link.label,
    accessionNumber: group.flatMap((record) => identifiersOf(record, "accession_number"))[0] ?? null,
    status: acquisitionStatus(context, groupWorks, index),
    path: pathOf(group, programTitlesFor(context, group)),
    source: donorLink(context, credit),
    decisions: drafts.map((draft) => decisionLink(context, draft)),
    steps,
    funding,
    works: groupWorks,
    artists: uniqueBy(groupWorks.flatMap((work) => work.artists), (item) => item.href),
    texts: groupTexts,
    statements: statementsFor(context, group, subjects, index),
    records: [...recordTextsFor(context, index), ...recordLinesFor(context.view, group)],
    date: accessionStep?.date ?? steps.at(-1)?.date ?? null,
    proof: proofOf(primary),
  };
}

/** One acquisition per group; maps each set record's address as it goes. */
export function buildAcquisitions(
  context: CatalogueContext,
  workBySubject: ReadonlyMap<string, CatalogueWork>
): CatalogueAcquisition[] {
  return context.groups.map((group, index) => catalogueAcquisition(context, workBySubject, group, index));
}

/** Programs redirect to the acquisition they produced, else to Acquisitions. */
export function mapProgramRoutes(context: CatalogueContext): void {
  for (const program of context.programs) {
    const index = groupOfProgram(context, program);
    context.mapRoute(program, index === -1 ? museumRoutes.acquisitions : context.acquisitionLinks[index]!.href);
  }
}
