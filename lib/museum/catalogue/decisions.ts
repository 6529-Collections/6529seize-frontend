import {
  asRecord,
  bodyOf,
  bodyText,
  cleanLabel,
  familyOf,
  museumExt,
} from "@/lib/museum/onchain/fields";
import { isWithdrawn } from "@/lib/museum/onchain/presentation";
import { pathOf } from "./classify";
import type { CatalogueContext, DecisionDraft, GroupContext } from "./context";
import {
  acquisitionTitleOf,
  groupIndexOf,
  groupOfAbout,
  groupOfProgram,
  groupOfWork,
  memberWorks,
  programTitlesFor,
} from "./groups";
import { isMuseumAct, isMuseumOpen, isMuseumRefusal } from "./museumOutcomes";
import {
  observationOf,
  sourceIds,
  tallyOf,
  type Observation,
  type VoteTally,
} from "./observations";
import {
  aboutRefsWithRole,
  catalogueSlug,
  entityKind,
  evidenceOf,
  isListed,
  isoDate,
  localIdOf,
  museumProfile,
  proofOf,
  stringOf,
  type Rec,
} from "./recordFields";
import { titleOf, workOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type {
  CatalogueDecision,
  CatalogueLink,
  DecisionOutcome,
} from "./types";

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
  correction: "correction",
};

/**
 * Museum record types (`ext.6529networkmuseum.record_type`) of a correction
 * record that amends rather than corrects: it binds a title or a signed
 * statement anew. A field correction stays a correction. On the beta.3
 * registry these keep the kind `correction`, since a subject's kind cannot
 * change across versions.
 */
const AMENDMENT_RECORD_TYPES: ReadonlySet<string> = new Set([
  "TITLE_BINDING_AMENDMENT",
  "SIGNED_STATEMENT_AMENDMENT",
]);

/**
 * A decision record's type. An amendment is a correction record of an
 * amending record type, or (where a registry publishes it under its own
 * kind) an approval whose outcome is `amended`.
 */
function decisionTypeOf(
  record: Rec,
  stated: string | null
): CatalogueDecision["type"] {
  const kind = record.profile?.kind ?? "";
  const recordType = museumExt(record)?.["record_type"];
  if (
    kind === "correction" &&
    typeof recordType === "string" &&
    AMENDMENT_RECORD_TYPES.has(recordType)
  ) {
    return "amendment";
  }
  if (kind === "approval" && stated === "amended") return "amendment";
  return DECISION_TYPES[kind] ?? "governance";
}

/** A Wave decision's local ID: `6529NM-GOV-<serial>`. */
const WAVE_DECISION = /^6529NM-GOV-(\d+)$/u;

/** The outcome words a Wave decision states; Museum outcomes have no word. */
const WAVE_OUTCOMES = new Map<string, DecisionOutcome>([
  ["adopted", "adopted"],
  ["not_adopted", "notAdopted"],
  ["open", "open"],
]);

/**
 * The Network decides in a Wave (a `GOV-<serial>` record, TDH-weighted
 * voting, or a Wave observation standing for the vote); the Museum decides
 * everything else (formal acceptance, acquisition approval, accession).
 */
function decidedByOf(record: Rec): DecisionDraft["decidedBy"] {
  if (familyOf(record) === "PRV_OBSERVATION") return "network";
  if (WAVE_DECISION.test(localIdOf(record) ?? "")) return "network";
  const decidedBy = bodyOf(record)["decided_by"];
  const first = asRecord(Array.isArray(decidedBy) ? decidedBy[0] : null);
  if (stringOf(first?.["role"]) === "tdh_vote") return "network";
  return stringOf(first?.["agent"])?.startsWith("https://6529.io/waves/") ===
    true
    ? "network"
    : "museum";
}

/** The vote a Network decision cites: its `wave_status` evidence, `<id>.API-01`, or a source list. */
function citedObservation(
  context: GroupContext,
  record: Rec,
  observations: readonly Observation[]
): Observation | null {
  const evidence = evidenceOf(record, "wave_status")
    .map((item) => context.view.recordForRef(item["ref"]))
    .filter((item): item is Rec => item !== null);
  const local = localIdOf(record);
  return (
    observations.find((item) =>
      evidence.some((cited) => cited.subjectId === item.record.subjectId)
    ) ??
    observations.find(
      (item) => local !== null && localIdOf(item.record) === `${local}.API-01`
    ) ??
    observations.find(
      (item) => local !== null && sourceIds(item.record).has(local)
    ) ??
    null
  );
}

/**
 * The decision a tally counts the votes of: the subject its primary `about`
 * names (read as its current subject), else the decision its own local ID
 * `<decision>.TALLY-NN` names.
 */
function tallyDecision(context: GroupContext, tally: VoteTally): string | null {
  for (const ref of aboutRefsWithRole(tally.record, "primary")) {
    const named = context.view.recordForRef(ref);
    if (named !== null) return context.currentOf(named).subjectId;
  }
  if (tally.decisionLocalId === null) return null;
  const named = context.view.recordForRef({
    local_id: tally.decisionLocalId,
    record_type: "PRV_DECISION",
  });
  return named === null ? null : context.currentOf(named).subjectId;
}

/** When the Museum read the Wave for a tally, in milliseconds. */
function readTime(tally: VoteTally): number {
  return Date.parse(tally.vote.readAt);
}

/**
 * Each decision's vote tally, by the decision's subject: the latest read
 * when several count one decision. A superseded or withdrawn tally, or a
 * malformed one, counts none.
 */
function talliesByDecision(context: GroupContext): Map<string, VoteTally> {
  const byDecision = new Map<string, VoteTally>();
  for (const record of context.records) {
    if (!isListed(record)) continue;
    const tally = tallyOf(record);
    if (tally === null) continue;
    const decision = tallyDecision(context, tally);
    if (decision === null) continue;
    const held = byDecision.get(decision);
    if (held === undefined || readTime(tally) > readTime(held))
      byDecision.set(decision, tally);
  }
  return byDecision;
}

/** The acquisition an `about` item names: the acquisition itself, its program or one of its works. */
function groupOfNamed(context: GroupContext, item: Rec): number {
  const index = groupIndexOf(context.groups, item);
  if (index !== -1) return index;
  const kind = entityKind(item);
  if (kind === "program") return groupOfProgram(context, item);
  return kind === "work" ? groupOfWork(context, item) : -1;
}

/**
 * Acquisitions a decision names: through `about`, its program or work, or
 * (Museum decisions) source lists. `about` items in `skip` are passed over.
 */
function decisionGroupIndexes(
  context: GroupContext,
  record: Rec,
  network: boolean,
  skip: ReadonlySet<string> = new Set()
): number[] {
  const indexes = new Set<number>();
  for (const item of context.view.aboutOf(record)) {
    const index = skip.has(item.subjectId) ? -1 : groupOfNamed(context, item);
    if (index !== -1) indexes.add(index);
  }
  const local = localIdOf(record);
  if (!network) {
    context.groups.forEach((group, index) => {
      if (
        local !== null &&
        group.some((member) => sourceIds(member).has(local))
      )
        indexes.add(index);
    });
  }
  return [...indexes];
}

/** The subjects a decision's `about` names with role `authority` and no other role. */
function authorityOnlySubjects(
  context: GroupContext,
  record: Rec
): Set<string> {
  const subjects = (authority: boolean) =>
    new Set(
      (record.profile?.about ?? [])
        .filter((entry) => (entry.role === "authority") === authority)
        .flatMap((entry) => {
          const named = context.view.recordForRef(entry.ref);
          return named === null ? [] : [named.subjectId];
        })
    );
  const other = subjects(false);
  return new Set([...subjects(true)].filter((id) => !other.has(id)));
}

/**
 * The acquisitions among `groups` a decision reaches only through `about`
 * entries with role `authority`: a decision that approved such acquisitions
 * in advance, such as gifts from a collection, names each one it covered.
 */
function authorityGroupIndexes(
  context: GroupContext,
  record: Rec,
  network: boolean,
  groups: readonly number[]
): number[] {
  const authority = authorityOnlySubjects(context, record);
  if (authority.size === 0) return [];
  const direct = decisionGroupIndexes(context, record, network, authority);
  return groups.filter((index) => !direct.includes(index));
}

/** The works a decision names: a work, the object it is, or a set holding it. */
function namedWorks(context: GroupContext, record: Rec): Set<string> {
  const { view, workRecords } = context;
  const ids = new Set<string>();
  for (const item of view.aboutOf(record).map(context.currentOf)) {
    const kind = entityKind(item);
    if (kind === "set") {
      for (const work of memberWorks(context, item)) ids.add(work.subjectId);
    } else {
      const work =
        kind === "work" || kind === "object"
          ? workOf(view, item, workRecords)
          : null;
      if (work !== null) ids.add(work.subjectId);
    }
  }
  return ids;
}

type Unnamed = Omit<DecisionDraft, "id">;

/**
 * A Wave vote no decision record cites takes its type from the acquisition's
 * path: a gift is a gift acceptance, any purchase an approval.
 */
function observationType(
  context: GroupContext,
  groups: readonly number[]
): CatalogueDecision["type"] {
  for (const index of groups) {
    const group = context.groups[index] ?? [];
    const path = pathOf(group, programTitlesFor(context, group));
    if (path === "gift") return "giftAcceptance";
    if (path !== null) return "approval";
  }
  return "governance";
}

/**
 * A Museum decision's status word: "Not adopted" only for a stated refusal,
 * "Open" for an open or pending one, else none (its lead names the act, or
 * names no act when the outcome is one the site doesn't know).
 */
function museumOutcome(stated: string | null): DecisionOutcome | null {
  if (stated === null) return null;
  if (isMuseumOpen(stated)) return "open";
  return isMuseumRefusal(stated) ? "notAdopted" : null;
}

function draftOf(
  context: GroupContext,
  record: Rec,
  observation: Observation | null,
  groups: number[],
  authorityGroups: readonly number[] = [],
  tally: VoteTally | null = null
): Unnamed {
  const decidedBy = decidedByOf(record);
  const stated = stringOf(bodyOf(record)["outcome"]);
  const outcome =
    stated === null
      ? (observation?.outcome ?? null)
      : (WAVE_OUTCOMES.get(stated) ?? null);
  return {
    record,
    observation,
    tally: decidedBy === "network" ? tally : null,
    groups,
    authorityGroups,
    type:
      familyOf(record) === "PRV_OBSERVATION"
        ? observationType(context, groups)
        : decisionTypeOf(record, stated),
    decidedBy,
    outcome: decidedBy === "network" ? outcome : museumOutcome(stated),
    works: namedWorks(context, record),
    recordOutcome: stated,
  };
}

/**
 * Decisions: PRV_DECISION records and, for a Network vote no decision record
 * cites, the Wave observation itself. A Museum decision never takes a Wave
 * observation: the Network's vote and the Museum's acceptance are two
 * decisions. A vote tally is never a decision: it gives a Network decision
 * its votes, voter by voter.
 */
export function decisionDraftsOf(context: GroupContext): DecisionDraft[] {
  // A withdrawn observation neither stands for a vote nor gives an outcome.
  const observations = context.records
    .filter((record) => !isWithdrawn(record))
    .map((record) => observationOf(record))
    .filter((item): item is Observation => item !== null);
  const tallies = talliesByDecision(context);
  const decisionRecords = context.records.filter(
    (record) => familyOf(record) === "PRV_DECISION" && isListed(record)
  );
  const drafts: Unnamed[] = decisionRecords.map((record) => {
    const network = decidedByOf(record) === "network";
    const observation = network
      ? citedObservation(context, record, observations)
      : null;
    const groups = decisionGroupIndexes(context, record, network);
    return draftOf(
      context,
      record,
      observation,
      groups,
      authorityGroupIndexes(context, record, network, groups),
      tallies.get(record.subjectId) ?? null
    );
  });
  const cited = new Set(
    drafts.map((draft) => draft.observation?.record.subjectId).filter(Boolean)
  );
  const ids = new Set(drafts.map(baseDecisionId));
  for (const observation of observations) {
    if (cited.has(observation.record.subjectId)) continue;
    if (observation.serial !== null && ids.has(observation.serial)) continue;
    const local = localIdOf(observation.record);
    const named = sourceIds(observation.record);
    const groups = context.groups
      .map((group, index) => {
        const viaMembers = group.some(
          (member) => local !== null && sourceIds(member).has(local)
        );
        const viaMuseum = drafts.some(
          (draft) =>
            draft.groups.includes(index) &&
            named.has(localIdOf(draft.record) ?? "")
        );
        return viaMembers || viaMuseum ? index : -1;
      })
      .filter((index) => index !== -1);
    drafts.push(draftOf(context, observation.record, observation, groups));
  }
  return withUniqueIds(drafts);
}

/** Every decision gets its own address: a repeated id takes a numeric suffix. */
function withUniqueIds(drafts: readonly Unnamed[]): DecisionDraft[] {
  const used = new Set<string>();
  return drafts.map((draft) => {
    const base = baseDecisionId(draft);
    let id = base;
    for (let count = 2; used.has(id); count += 1) id = `${base}-${count}`;
    used.add(id);
    return { ...draft, id };
  });
}

/** Address segment: the Wave serial for a Network decision, else the record's local ID. */
function baseDecisionId(draft: Unnamed): string {
  const serial = WAVE_DECISION.exec(localIdOf(draft.record) ?? "")?.[1];
  if (serial !== undefined) return serial;
  const local = localIdOf(draft.record) ?? draft.record.subjectId;
  return (
    draft.observation?.serial ?? catalogueSlug(local, draft.record.subjectId)
  );
}

/** The decision's unique address segment. */
export function decisionId(draft: DecisionDraft): string {
  return draft.id;
}

/**
 * When it was decided: a Network vote's decision time (the observation's,
 * else a Wave decision record's own effective time), never the time the
 * result was read; a Museum decision's date as its Museum record states it.
 */
export function decisionDate(draft: Unnamed): string | null {
  const own =
    familyOf(draft.record) === "PRV_DECISION"
      ? isoDate(draft.record.profile?.effectiveAt ?? null)
      : null;
  if (draft.decidedBy === "museum") return statedDate(draft) ?? own;
  return draft.observation?.date ?? own;
}

/** The one-line summary a Museum record gives (`ext.6529networkmuseum.summary`), for lists. */
function recordSummary(record: Rec): string | null {
  const value = museumExt(record)?.["summary"];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/**
 * The events and fields in which a Museum record states when its act took
 * effect, by decision type, as the published records carry them: an
 * accession's `accession` event; a gift acceptance's
 * `formal_acceptance_date`.
 */
const STATED: Partial<
  Record<
    CatalogueDecision["type"],
    { readonly events: readonly string[]; readonly fields: readonly string[] }
  >
> = {
  accession: { events: ["accession"], fields: [] },
  giftAcceptance: { events: [], fields: ["formal_acceptance_date"] },
};

/** The first of `names` that `ext` gives as a date. */
function firstDate(
  ext: Record<string, unknown>,
  names: readonly string[]
): string | null {
  for (const name of names) {
    const date = isoDate(stringOf(ext[name]));
    if (date !== null) return date;
  }
  return null;
}

/**
 * A Museum decision's date as its Museum record states it: the event or
 * field its type names, else the record's `effective_at`. The registry
 * record's own effective time is that of its newest version, which a later
 * amendment can move (lot .003's accession of 23 August was re-versioned
 * on 29 November).
 */
function statedDate(draft: Unnamed): string | null {
  const ext = museumExt(draft.record);
  if (ext === null) return null;
  const stated = STATED[draft.type];
  const events = Array.isArray(ext["events"]) ? ext["events"] : [];
  const event =
    stated === undefined
      ? undefined
      : events
          .map((item) => asRecord(item))
          .find(
            (item) =>
              typeof item?.["event_type"] === "string" &&
              stated.events.includes(item["event_type"])
          );
  return (
    isoDate(stringOf(event?.["occurred_at"])) ??
    firstDate(ext, stated?.fields ?? []) ??
    isoDate(stringOf(ext["effective_at"]))
  );
}

/** The Wave drop a Network decision was voted in. */
function waveUrlOf(draft: DecisionDraft): string | null {
  if (draft.decidedBy !== "network") return null;
  const observed = draft.observation?.waveUrl ?? null;
  if (observed !== null) return observed;
  const primary = aboutRefsWithRole(draft.record, "primary").find(
    (ref): ref is string =>
      typeof ref === "string" && ref.startsWith("https://6529.io/waves/")
  );
  return primary ?? null;
}

/** Policy texts a policy-adoption decision adopts (`about` role `adopts`). */
function adoptedPolicies(context: GroupContext, draft: DecisionDraft): Rec[] {
  return aboutRefsWithRole(draft.record, "adopts")
    .map((ref) => context.view.recordForRef(ref))
    .filter(
      (item): item is Rec =>
        item !== null && item.profile?.kind === "policy_text"
    );
}

/** Each adopted policy text's subject, with a link to the decision that adopts it. */
export function policyAdoptions(
  context: CatalogueContext
): Map<string, CatalogueLink> {
  const adoptions = new Map<string, CatalogueLink>();
  for (const draft of context.decisionDrafts) {
    for (const policy of adoptedPolicies(context, draft)) {
      const id = decisionId(draft);
      if (!adoptions.has(policy.subjectId))
        adoptions.set(policy.subjectId, {
          label: id,
          href: museumRoutes.decision(id),
        });
    }
  }
  return adoptions;
}

/**
 * The generic labels the registry gives a decision without a title: "Wave
 * decision 1052148", alone or before a summary of the vote.
 */
const GENERIC_DECISION_LABEL = /^wave decision \d+\b/iu;
/**
 * An internal ID or code in a label: "Accession 6529NM.2026.001",
 * "6529NM.2026.001.FIELD-AMD-01", "Keys and Gates OUT-001", "6529NM-POL-004".
 */
const INTERNAL_CODE = /\b6529NM[-.]|\b[A-Z]{2,}-\d{2,}\b/u;
/** Text a title never holds: a decoding error (invalid UTF-8), a control or bidirectional-override character. */
const UNREADABLE = /[\uFFFD\p{Cc}\u202A-\u202E\u2066-\u2069]/u;
/** Longer than a title: a summary of the decision, not its name. */
const TITLE_MAX_LENGTH = 200;

/** A label as a decision's title, or null when it is generic, an ID or not readable text. */
function readableTitle(
  value: string | null,
  localId: string | null
): string | null {
  if (value === null || UNREADABLE.test(value)) return null;
  const title = cleanLabel(value);
  if (title === "" || title.length > TITLE_MAX_LENGTH) return null;
  if (GENERIC_DECISION_LABEL.test(title) || INTERNAL_CODE.test(title)) {
    return null;
  }
  return localId !== null && title.includes(localId) ? null : title;
}

/**
 * The title a decision record gives itself. The decision schema has no name
 * field, so a release titles a decision through its current version's
 * on-chain label, and the payload's `ext.6529networkmuseum.title` repeats it.
 * Read in that order, after a Museum profile title or `body.label`; a label
 * that is generic ("Wave decision 1052148"), an ID or not readable is none.
 */
function ownTitleOf(record: Rec): string | null {
  if (familyOf(record) !== "PRV_DECISION") return null;
  const localId = localIdOf(record);
  // A record's label is its current version's on-chain label when it has one.
  const chainLabel = record.version.label.trim() === "" ? null : record.label;
  const candidates = [
    stringOf(museumProfile(record)["title"]),
    bodyText(record, "label"),
    chainLabel,
    stringOf(museumExt(record)?.["title"]),
  ];
  for (const candidate of candidates) {
    const title = readableTitle(candidate, localId);
    if (title !== null) return title;
  }
  return null;
}

/**
 * The works a selection names, each to the page built for it: an open call
 * selects its works one by one, so each selection is named for its work.
 */
function namedWorkLinks(
  context: CatalogueContext,
  draft: DecisionDraft
): CatalogueLink[] {
  if (draft.type !== "selection") return [];
  return context.workRecords
    .filter((record) => draft.works.has(record.subjectId))
    .flatMap((record) => {
      const href = context.subjectHref.get(record.subjectId);
      return href === undefined
        ? []
        : [{ label: titleOf(context.view, record), href }];
    });
}

function decisionOf(
  context: CatalogueContext,
  draft: DecisionDraft,
  policyHrefs: ReadonlyMap<string, string>
): CatalogueDecision {
  const { view, subjectHref } = context;
  const id = decisionId(draft);
  const href = museumRoutes.decision(id);
  subjectHref.set(draft.record.subjectId, href);
  if (draft.observation !== null)
    subjectHref.set(draft.observation.record.subjectId, href);
  if (draft.tally !== null) subjectHref.set(draft.tally.record.subjectId, href);
  const groupTitle =
    draft.groups.length > 0
      ? acquisitionTitleOf(view, context.groups[draft.groups[0]!] ?? [])
      : null;
  const adopted = adoptedPolicies(context, draft).map((record) => ({
    label: cleanLabel(view.labelOf(record)),
    href: policyHrefs.get(record.subjectId) ?? null,
  }));
  // Linked at the address the policy page was built at; a policy text with
  // no page (no readable text) is named in the title but not linked.
  const policies = adopted.flatMap(({ label, href: policyHref }) =>
    policyHref === null ? [] : [{ label, href: policyHref }]
  );
  const ownLabel = titleOf(view, draft.record);
  const own = ownTitleOf(draft.record);
  const named = namedWorkLinks(context, draft);
  const fallback = /\b6529NM[-.]/u.test(ownLabel) ? null : ownLabel;
  const title =
    own ??
    (named.length === 1 ? named[0]!.label : null) ??
    groupTitle ??
    adopted[0]?.label ??
    fallback;
  const text =
    context.textsFor(
      (home, record) =>
        home.kind === "acquisition" &&
        record.profile?.kind === "program_text" &&
        draft.groups.includes(groupOfAbout(context, home.about))
    )[0] ?? null;
  const wave = waveUrlOf(draft);
  return {
    id,
    href,
    title: title ?? id,
    titled: title !== null,
    ownTitle: own !== null,
    type: draft.type,
    decidedBy: draft.decidedBy,
    outcome: draft.outcome,
    museumActed:
      draft.decidedBy === "network" || isMuseumAct(draft.recordOutcome),
    date: decisionDate(draft),
    voters:
      draft.decidedBy === "network"
        ? (draft.observation?.voters ?? null)
        : null,
    wave: wave === null ? null : { label: id, href: wave },
    statement: bodyText(draft.record, "text"),
    summary: recordSummary(draft.record),
    works: named,
    text,
    acquisitions: draft.groups
      .map((index) => context.acquisitionLinks[index])
      .filter((item): item is CatalogueLink => item !== undefined),
    policies,
    tally:
      draft.tally === null
        ? null
        : { ...draft.tally.vote, proof: proofOf(draft.tally.record) },
    proof: proofOf(draft.record),
  };
}

/** Newest first; undated decisions after the dated ones, by id. */
function compareDecisions(
  left: { readonly date: string | null; readonly id: string },
  right: { readonly date: string | null; readonly id: string }
): number {
  if (left.date === null || right.date === null) {
    if (left.date !== right.date) return left.date === null ? 1 : -1;
    return left.id.localeCompare(right.id, "en-US");
  }
  return right.date.localeCompare(left.date);
}

/**
 * Every decision, newest first. `policyHrefs` holds each built policy page's
 * address by its text's subject, so a decision links the page as built.
 */
export function buildDecisions(
  context: CatalogueContext,
  policyHrefs: ReadonlyMap<string, string>
): CatalogueDecision[] {
  return context.decisionDrafts
    .map((draft) => decisionOf(context, draft, policyHrefs))
    .sort(compareDecisions);
}
