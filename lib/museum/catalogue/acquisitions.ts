import {
  asRecord,
  documentPath,
  identifiersOf,
} from "@/lib/museum/onchain/fields";
import { artistLink } from "./artists";
import { pathOf } from "./classify";
import type { CatalogueContext, DecisionDraft } from "./context";
import { decisionDate, decisionId } from "./decisions";
import {
  eventSteps,
  eventsFor,
  fundingOf,
  recordLinesFor,
  type FunderName,
} from "./events";
import {
  acquisitionTitleOf,
  groupOfAbout,
  groupOfPath,
  groupOfProgram,
  memberWorks,
  programTitlesFor,
} from "./groups";
import {
  aboutRefsWithRole,
  entityKind,
  isoDate,
  localIdOf,
  museumProfile,
  nameKey,
  oldRoute,
  proofOf,
  stringOf,
  uniqueBy,
  type Rec,
} from "./recordFields";
import { membersOf, textOf, titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import { DEED_OF_GIFT_INSTRUMENT } from "./statements";
import { isAcquisitionStory } from "./textHomes";
import type {
  AcquisitionPath,
  CatalogueAcquisition,
  CatalogueLink,
  CatalogueRecordLine,
  CatalogueSignedStatement,
  CatalogueStatus,
  CatalogueText,
  CatalogueWork,
  CollectionEntry,
  Funding,
  PathStep,
} from "./types";
import { isMuseumAct } from "./museumOutcomes";

/* Acquisitions. */

export function decisionLink(
  context: CatalogueContext,
  draft: DecisionDraft
): CatalogueLink {
  const group =
    draft.groups.length > 0 ? context.groups[draft.groups[0]!] : undefined;
  const href = museumRoutes.decision(decisionId(draft));
  if (group !== undefined)
    return { label: acquisitionTitleOf(context.view, group), href };
  const ownTitle = titleOf(context.view, draft.record);
  return {
    label: /^6529NM/u.test(ownTitle) ? decisionId(draft) : ownTitle,
    href,
  };
}

/** An accession decision whose outcome is `accessioned` (release 2's carry no other outcome). */
export function accessions(draft: DecisionDraft): boolean {
  return (
    draft.type === "accession" &&
    (draft.recordOutcome === null || draft.recordOutcome === "accessioned")
  );
}

/**
 * Whether a decision went the acquisition's way: a Wave vote adopted, an
 * open-call work selected, a Museum acceptance or approval made.
 */
export function isAdopted(draft: DecisionDraft): boolean {
  if (draft.type === "accession") return accessions(draft);
  if (draft.type === "selection")
    return draft.recordOutcome === "selected" || draft.outcome === "adopted";
  if (draft.decidedBy === "network") return draft.outcome === "adopted";
  return isMuseumAct(draft.recordOutcome);
}

/** A decision that authorizes an acquisition: an adopted approval, gift acceptance or selection. */
export function authorizes(draft: DecisionDraft): boolean {
  const kinds: readonly string[] = ["approval", "giftAcceptance", "selection"];
  return kinds.includes(draft.type) && isAdopted(draft);
}

/** An open Wave vote. */
export function isOpenVote(draft: DecisionDraft): boolean {
  return draft.decidedBy === "network" && draft.outcome === "open";
}

/**
 * In the Collection when every work is, or an accession decision names the
 * lot; Coming when a work is coming or (gift, purchase) a decision authorizes
 * the whole acquisition; Proposed when only an open Wave vote names it.
 */
function acquisitionStatus(
  groupWorks: readonly CatalogueWork[],
  drafts: readonly DecisionDraft[],
  path: AcquisitionPath | null
): CatalogueStatus | null {
  const statuses = groupWorks.map((work) => work.status);
  if (
    (groupWorks.length > 0 &&
      statuses.every((value) => value === "inCollection")) ||
    drafts.some(accessions)
  ) {
    return "inCollection";
  }
  if (
    statuses.includes("coming") ||
    (path !== "openCall" && drafts.some(authorizes))
  )
    return "coming";
  if (statuses.includes("proposed") || drafts.some(isOpenVote))
    return "proposed";
  return null;
}

/**
 * The step a decision establishes, only when it went the acquisition's way:
 * the Network's vote, the Museum's formal acceptance or approval, an
 * open-call selection, the accession.
 */
function decisionStep(draft: DecisionDraft): PathStep["step"] | null {
  if (!isAdopted(draft)) return null;
  if (draft.type === "accession") return "accessioned";
  if (draft.type === "selection") return "authorized";
  if (draft.decidedBy === "network") return "voted";
  return draft.type === "giftAcceptance" || draft.type === "approval"
    ? "accepted"
    : null;
}

/** A work's page as a link, by its record's subject. */
type WorkLinkFor = (subjectId: string) => CatalogueLink | null;

/** The one work a selection names; null for any other decision. */
function selectedWork(
  draft: DecisionDraft,
  workLink: WorkLinkFor
): CatalogueLink | null {
  if (draft.type !== "selection" || draft.works.size !== 1) return null;
  const [subjectId] = draft.works;
  return subjectId === undefined ? null : workLink(subjectId);
}

function acquisitionSteps(
  context: CatalogueContext,
  drafts: readonly DecisionDraft[],
  events: readonly Rec[],
  statements: readonly CatalogueSignedStatement[],
  workLink: WorkLinkFor
): PathStep[] {
  const steps: PathStep[] = [];
  for (const draft of drafts) {
    const step = decisionStep(draft);
    if (step === null) continue;
    steps.push({
      step,
      date: decisionDate(draft),
      evidence: decisionLink(context, draft),
      transactionHash: null,
      work: selectedWork(draft, workLink),
      amountWei: null,
    });
  }
  // A payment or transfer names its work first among what it is about.
  const workFor = (record: Rec): CatalogueLink | null =>
    context.view
      .aboutOf(record)
      .map((item) => workLink(item.subjectId))
      .find((link): link is CatalogueLink => link !== null) ?? null;
  steps.push(...eventSteps(events, workFor));
  // Only a deed of gift transfers title. A statement of a gift of funds, or
  // a purchasing agent's statement, moves none.
  for (const statement of statements) {
    if (statement.instrument !== DEED_OF_GIFT_INSTRUMENT) continue;
    steps.push({
      step: "title",
      date: isoDate(statement.signedOn),
      evidence: null,
      transactionHash: null,
      work: null,
      amountWei: null,
    });
  }
  steps.sort((left, right) =>
    (left.date ?? "").localeCompare(right.date ?? "")
  );
  return steps;
}

/** Reports, dossiers and finding aids about the acquisition, as record lines. */
function recordTextsFor(
  context: CatalogueContext,
  index: number
): CatalogueRecordLine[] {
  const { view } = context;
  return context.documents
    .filter((record) => !context.signedIds.has(record.subjectId))
    .filter((record) => {
      const home = context.homes.get(record.subjectId);
      if (home?.kind !== "acquisitionRecord") return false;
      return (
        groupOfAbout(context, home.about) === index ||
        groupOfPath(context, record) === index
      );
    })
    .map((record) => ({ record, text: textOf(view, record) }))
    .filter((item) => item.text !== null)
    .map(({ record, text }) => ({
      label: text!.title,
      kind: "other" as const,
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
  const accessionNumbers = new Set(
    group.flatMap((record) => identifiersOf(record, "accession_number"))
  );
  const groupSubjects = new Set(subjects.map((record) => record.subjectId));
  return context.signed
    .filter(
      ({ record, statement }) =>
        statement.lots.some((lot) => accessionNumbers.has(lot)) ||
        view
          .aboutOf(record)
          .some((item) => groupSubjects.has(item.subjectId)) ||
        groupOfAbout(context, view.aboutOf(record)) === index
    )
    .map(({ statement }) => statement);
}

/** The donor's artist page, when the public credit reads "Gift of …" and that page is built. */
function donorLink(
  context: CatalogueContext,
  credit: string | null,
  built: ReadonlySet<string>
): CatalogueLink | null {
  if (credit === null || !/^gift of /iu.test(credit)) return null;
  const donor = credit.replace(/^gift of /iu, "").trim();
  const draft = context.artistDrafts.find(
    (item) => nameKey(item.name) === nameKey(donor) && built.has(item.href)
  );
  return draft === undefined ? null : artistLink(draft);
}

/** The objects an accessioned lot holds: its members that are objects. */
function lotObjects(context: CatalogueContext, group: readonly Rec[]): Rec[] {
  return group
    .flatMap((record) => membersOf(context.view, record))
    .filter((item) => entityKind(item) === "object");
}

/**
 * The Network approval, voted on the Main Stage, of the Meme Card that funded
 * a Meme Card or open-call acquisition: its decision page, which links the vote.
 */
function memeCardOf(
  context: CatalogueContext,
  drafts: readonly DecisionDraft[],
  path: AcquisitionPath | null
): CatalogueLink | null {
  if (path !== "memeCardFunding" && path !== "openCall") return null;
  for (const draft of drafts) {
    if (draft.decidedBy !== "network" || draft.type !== "approval") continue;
    const drop = aboutRefsWithRole(draft.record, "primary").find(
      (ref): ref is string =>
        typeof ref === "string" && ref.startsWith("https://6529.io/waves/")
    );
    if (drop !== undefined) return decisionLink(context, draft);
  }
  return null;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/u;

/** A calendar day written `YYYY-MM-DD`, or null for anything else. */
function isoDay(value: unknown): string | null {
  if (typeof value !== "string" || !ISO_DAY.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(time) ||
    new Date(time).toISOString().slice(0, 10) !== value
    ? null
    : value;
}

/** The UTC day of a step's date, which is a day or an instant. */
function utcDayOf(date: string | null): string | null {
  if (date === null) return null;
  if (ISO_DAY.test(date)) return isoDay(date);
  const time = Date.parse(date);
  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
}

/**
 * The `collection_entry` of a curated acquisition record's Museum profile:
 * `entered` with `entered_on`, or `not_entered` with `decided_on`. Null when
 * it is absent, names another status, or its day is not a `YYYY-MM-DD` day.
 */
export function collectionEntryOf(
  profile: Readonly<Record<string, unknown>>
): CollectionEntry | null {
  const entry = asRecord(profile["collection_entry"]);
  if (entry === null) return null;
  if (entry["status"] === "entered") {
    const date = isoDay(entry["entered_on"]);
    return date === null ? null : { kind: "entered", date };
  }
  if (entry["status"] === "not_entered") {
    const date = isoDay(entry["decided_on"]);
    return date === null ? null : { kind: "decided", date };
  }
  return null;
}

/** The decision steps a lot's decision date is taken from, preferred first. */
const DECISION_STEPS: readonly PathStep["step"][] = [
  "voted",
  "accepted",
  "authorized",
];

/** The UTC days of the steps of one kind, earliest first. */
function stepDays(
  steps: readonly PathStep[],
  kind: PathStep["step"]
): string[] {
  return steps
    .filter((step) => step.step === kind)
    .map((step) => utcDayOf(step.date))
    .filter((day): day is string => day !== null)
    .sort((left, right) => left.localeCompare(right));
}

/**
 * The entry while no record carries `collection_entry`: for a lot in the
 * Collection, the day of its last custody receipt; for one coming or
 * proposed, the earliest day of its first kind of decision (the Network's
 * vote, else the Museum's acceptance, else a selection). Null otherwise.
 */
export function collectionEntryFromSteps(
  status: CatalogueStatus | null,
  steps: readonly PathStep[]
): CollectionEntry | null {
  if (status === "inCollection") {
    const date = stepDays(steps, "received").at(-1);
    return date === undefined ? null : { kind: "entered", date };
  }
  if (status !== "coming" && status !== "proposed") return null;
  for (const kind of DECISION_STEPS) {
    const date = stepDays(steps, kind)[0];
    if (date !== undefined) return { kind: "decided", date };
  }
  return null;
}

interface GroupFacts {
  readonly subjects: readonly Rec[];
  readonly events: readonly Rec[];
  readonly drafts: readonly DecisionDraft[];
}

/** The records an acquisition's steps, funding and statements read. */
function groupFacts(
  context: CatalogueContext,
  group: readonly Rec[],
  groupWorks: readonly CatalogueWork[],
  index: number
): GroupFacts {
  const programs = context.classified
    ? context.programs.filter(
        (program) => groupOfProgram(context, program) === index
      )
    : [];
  const objects = context.classified ? lotObjects(context, group) : [];
  const subjects = uniqueBy(
    [
      ...group,
      ...groupWorks.map((work) => work.subject),
      ...objects,
      ...programs,
    ],
    (record) => record.subjectId
  );
  const owners = new Set(
    [...group, ...programs]
      .flatMap((record) => [
        localIdOf(record),
        ...identifiersOf(record, "accession_number"),
      ])
      .filter((value): value is string => value !== null)
  );
  const drafts = context.decisionDrafts
    .filter((draft) => draft.groups.includes(index))
    .sort((left, right) =>
      (decisionDate(left) ?? "￿").localeCompare(decisionDate(right) ?? "￿")
    );
  return { subjects, events: eventsFor(context, subjects, owners), drafts };
}

function catalogueAcquisition(
  context: CatalogueContext,
  workBySubject: ReadonlyMap<string, CatalogueWork>,
  builtArtists: ReadonlySet<string>,
  networkApproval: CatalogueAcquisition["networkApproval"],
  group: readonly Rec[],
  index: number
): CatalogueAcquisition {
  const link = context.acquisitionLinks[index]!;
  for (const record of group) context.mapRoute(record, link.href);
  const groupWorks = uniqueBy(
    group.flatMap((record) => memberWorks(context, record)),
    (work) => work.subjectId
  )
    .map((work) => workBySubject.get(work.subjectId))
    .filter((work): work is CatalogueWork => work !== undefined);
  const { subjects, events, drafts } = groupFacts(
    context,
    group,
    groupWorks,
    index
  );
  const statements = statementsFor(context, group, subjects, index);
  const workLink: WorkLinkFor = (subjectId) => {
    const work = workBySubject.get(subjectId);
    return work === undefined ? null : { label: work.title, href: work.href };
  };
  const steps = acquisitionSteps(context, drafts, events, statements, workLink);
  const ofGroup = (about: readonly Rec[], record: Rec) =>
    groupOfAbout(context, about) === index ||
    groupOfPath(context, record) === index;
  const groupTexts: CatalogueText[] = context.textsFor((home, record) => {
    if (home.kind === "acquisition") return ofGroup(home.about, record);
    // A story with a page of its own keeps that page and is shown here too.
    return (
      home.kind === "essay" &&
      isAcquisitionStory(documentPath(record)) &&
      ofGroup(context.view.aboutOf(record), record)
    );
  });
  const recordTexts = recordTextsFor(context, index);
  const isStory = (text: CatalogueText | null): text is CatalogueText =>
    text !== null && isAcquisitionStory(text.path);
  const credit =
    group
      .map((record) => stringOf(museumProfile(record)["public_credit"]))
      .find((value) => value !== null) ?? null;
  const accessionStep = steps.find((step) => step.step === "accessioned");
  const primary =
    group.find((record) => oldRoute(record) !== null) ?? group[0]!;
  const path = pathOf(group, programTitlesFor(context, group));
  const nameFor = (record: Rec): FunderName => {
    const current = context.currentOf(record);
    return {
      label: titleOf(context.view, current),
      href: context.subjectHref.get(current.subjectId) ?? null,
    };
  };
  const funding: Funding | null = fundingOf(
    context.view,
    events,
    nameFor,
    memeCardOf(context, drafts, path)
  );
  const recordSubjects = context.classified
    ? subjects.filter((record) => entityKind(record) !== "work")
    : group;
  const status = acquisitionStatus(groupWorks, drafts, path);
  return {
    slug: context.acquisitionSlugs[index]!,
    href: link.href,
    title: link.label,
    accessionNumber:
      group.flatMap((record) => identifiersOf(record, "accession_number"))[0] ??
      null,
    status,
    path,
    source: donorLink(context, credit, builtArtists),
    decisions: drafts.map((draft) => decisionLink(context, draft)),
    networkApproval,
    steps,
    funding,
    works: groupWorks,
    artists: uniqueBy(
      groupWorks.flatMap((work) => work.artists),
      (item) => item.href
    ),
    texts: groupTexts.filter((text) => !isStory(text)),
    // A story filed as a text or as a report is told in one place.
    stories: [
      ...groupTexts.filter(isStory),
      ...recordTexts.map((line) => line.text).filter(isStory),
    ],
    statements,
    records: [
      ...recordTexts.filter((line) => !isStory(line.text)),
      ...recordLinesFor(context.view, recordSubjects),
    ],
    date: accessionStep?.date ?? steps.at(-1)?.date ?? null,
    entry:
      group
        .map((record) => collectionEntryOf(museumProfile(record)))
        .find((item): item is CollectionEntry => item !== null) ??
      collectionEntryFromSteps(status, steps),
    proof: proofOf(primary),
  };
}

/**
 * One acquisition per group; maps each set record's address as it goes.
 * `networkApprovals` gives each group's `networkApproval`, read from its
 * works' path lines (`networkApprovalsOf`).
 */
export function buildAcquisitions(
  context: CatalogueContext,
  workBySubject: ReadonlyMap<string, CatalogueWork>,
  builtArtists: ReadonlySet<string>,
  networkApprovals: readonly CatalogueAcquisition["networkApproval"][]
): CatalogueAcquisition[] {
  return context.groups.map((group, index) =>
    catalogueAcquisition(
      context,
      workBySubject,
      builtArtists,
      networkApprovals[index] ?? null,
      group,
      index
    )
  );
}

/** Programs redirect to the acquisition they produced, else to Acquisitions. */
export function mapProgramRoutes(context: CatalogueContext): void {
  for (const program of context.programs) {
    const index = groupOfProgram(context, program);
    context.mapRoute(
      program,
      index === -1
        ? museumRoutes.acquisitions
        : context.acquisitionLinks[index]!.href
    );
  }
}
