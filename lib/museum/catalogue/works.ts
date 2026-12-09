import {
  asRecord,
  bodyOf,
  bodyText,
  cleanLabel,
  identifiersOf,
  museumExt,
} from "@/lib/museum/onchain/fields";
import {
  creatorsOf,
  creditLineOf,
  liveGeneratorOf,
  mediumOf,
  rightsOf,
  workImage,
} from "@/lib/museum/onchain/works";
import {
  accessions,
  authorizes,
  decisionLink,
  isAdopted,
  isOpenVote,
} from "./acquisitions";
import { artistLink } from "./artists";
import { mediumLine, pathOf, setRole } from "./classify";
import type {
  ArtistDraft,
  CatalogueContext,
  DecisionDraft,
  TextContext,
} from "./context";
import { decisionDate } from "./decisions";
import { recordLinesFor } from "./events";
import { isMuseumAct } from "./museumOutcomes";
import { mintFactOf } from "@/lib/museum/onchain/statements";
import { animationOf, liveInstructionsOf, playableOf } from "./media";
import {
  groupOfWork,
  memberWorks,
  programTitlesFor,
  seriesLinkOf,
} from "./groups";
import {
  isoDate,
  lastSegment,
  localIdOf,
  museumProfile,
  numberOf,
  oldRoute,
  proofOf,
  stringOf,
  uniqueBy,
  type Rec,
} from "./recordFields";
import { platformProjectOf } from "./platformProject";
import { imageOf, related, titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type {
  AcquisitionPath,
  CatalogueAcquisition,
  CatalogueEvidenceNote,
  CatalogueLink,
  CatalogueStatus,
  CatalogueText,
  CatalogueWork,
} from "./types";

/* Works. */

/** A catalogue entry's closing year: ", 2021" or ", 2021–22". */
const ENTRY_YEAR = /,\s*(\d{4}[–-]\d{2,4}|\d{4})\s*$/u;

function inCollection(context: CatalogueContext, work: Rec): boolean {
  const { permanentCollection } = context;
  const membership = asRecord(museumProfile(work)["collection_membership"]);
  if (stringOf(membership?.["status"]) === "permanent_collection") return true;
  if (permanentCollection === null) return false;
  return related(context.view, work, "member_of", "out").some(
    (target) => target.subjectId === permanentCollection.subjectId
  );
}

/**
 * Decisions that name the work, directly or through its acquisition; with
 * no work, those that name the acquisition.
 */
function decisionsFor(
  context: CatalogueContext,
  work: Rec | null,
  groupIndex: number
): DecisionDraft[] {
  return context.decisionDrafts.filter(
    (draft) =>
      (work !== null && draft.works.has(work.subjectId)) ||
      (groupIndex !== -1 && draft.groups.includes(groupIndex))
  );
}

/**
 * In the Collection when an accession decision names the work (its object or
 * lot) or the records place it in the Collection; Coming when an adopted
 * decision names it, or names its whole acquisition for a gift or purchase
 * (an open-call work needs its own selection); Proposed when only an open
 * Wave vote names it.
 */
function workStatus(
  context: CatalogueContext,
  work: Rec,
  groupIndex: number,
  path: AcquisitionPath | null
): CatalogueStatus | null {
  if (inCollection(context, work)) return "inCollection";
  const drafts = decisionsFor(context, work, groupIndex);
  const naming = drafts.filter((draft) => draft.works.has(work.subjectId));
  if (naming.some(accessions)) return "inCollection";
  const authorizing =
    path === "openCall"
      ? naming.filter((draft) => draft.type === "selection")
      : drafts;
  if (authorizing.some(authorizes)) return "coming";
  return drafts.some(isOpenVote) ? "proposed" : null;
}

/**
 * The decision a work page links: the Network's vote that names the work, else
 * the one for its acquisition, else the first other decision about it.
 */
function workDecision(
  context: CatalogueContext,
  work: Rec,
  groupIndex: number
): DecisionDraft | null {
  const drafts = decisionsFor(context, work, groupIndex).filter(
    (draft) => draft.type !== "accession"
  );
  const network = drafts.filter((draft) => draft.decidedBy === "network");
  return (
    network.find((draft) => draft.works.has(work.subjectId)) ??
    network[0] ??
    drafts.find((draft) => draft.groups.includes(groupIndex)) ??
    drafts[0] ??
    null
  );
}

/** Network decisions on an acquisition itself: a gift vote, an approval or purchase, a selection. */
const ACQUISITION_VOTES: ReadonlySet<DecisionDraft["type"]> = new Set([
  "giftAcceptance",
  "approval",
  "purchase",
  "selection",
]);

type NetworkFact = Pick<
  NonNullable<CatalogueWork["pathFact"]>,
  "networkDecision" | "voters"
>;

type VoteState = "voteAdopted" | "voteOpen" | "voteNotAdopted";

/** Which vote a path line names first: an adopted one, then an open one, then one not adopted. */
const VOTE_ORDER: readonly VoteState[] = [
  "voteAdopted",
  "voteOpen",
  "voteNotAdopted",
];

/** A Network vote's outcome; a vote with no recorded outcome counts as open. */
function voteStateOf(draft: DecisionDraft): VoteState {
  if (isAdopted(draft)) return "voteAdopted";
  return draft.outcome === "notAdopted" ? "voteNotAdopted" : "voteOpen";
}

/** Milliseconds of an ISO date; null when there is none. */
function timeOf(date: string | null): number | null {
  const time = Date.parse(date ?? "");
  return Number.isNaN(time) ? null : time;
}

/**
 * When the Museum accepted the acquisition, as its records state it: the
 * earliest of its own gift acceptances that acted, and the acceptance dates
 * the acquisition's records give. Null when none is stated.
 */
function acceptedAt(
  context: CatalogueContext,
  work: Rec | null,
  groupIndex: number
): number | null {
  const group = groupIndex === -1 ? [] : (context.groups[groupIndex] ?? []);
  const stated = group.map((item) =>
    isoDate(
      museumExt(item)?.["acceptance_date"] ??
        museumExt(item)?.["formal_acceptance_date"]
    )
  );
  const decided = decisionsFor(context, work, groupIndex)
    .filter(
      (draft) =>
        draft.decidedBy === "museum" &&
        draft.type === "giftAcceptance" &&
        isMuseumAct(draft.recordOutcome)
    )
    .map((draft) => decisionDate(draft));
  const times = [...stated, ...decided]
    .map(timeOf)
    .filter((time): time is number => time !== null);
  return times.length === 0 ? null : Math.min(...times);
}

/**
 * An approval the 6529 Network gave in advance: an adopted `governance`
 * decision (the kind the registry gives a preapproval of gifts from a
 * collection) that names the acquisition as `authority`. When both dates
 * are known, the approval comes before the Museum accepted the gift.
 */
function approvedInAdvance(
  draft: DecisionDraft,
  groupIndex: number,
  accepted: number | null
): boolean {
  if (
    draft.type !== "governance" ||
    // An unknown kind also reads as governance; only a stated one counts.
    draft.record.profile?.kind !== "governance" ||
    draft.outcome !== "adopted" ||
    !draft.authorityGroups.includes(groupIndex)
  ) {
    return false;
  }
  const approved = timeOf(decisionDate(draft));
  return approved === null || accepted === null || approved < accepted;
}

/**
 * How the 6529 Network decided on a work's acquisition, for its path line;
 * with no work, on the acquisition itself. A vote on the acquisition itself
 * comes first, with its outcome and the number of voters its Wave status
 * gives: an adopted vote before an open one, an open one before one not
 * adopted, and among equals the vote that names the work. A vote that names
 * only other works of the gift is left out. Else an approval given in
 * advance; else neither. An approval given in advance never gives a count:
 * its voters voted on the approval, not on the acquisition.
 */
function networkFactOf(
  context: CatalogueContext,
  work: Rec | null,
  groupIndex: number
): NetworkFact {
  const namesWork = (draft: DecisionDraft) =>
    work !== null && draft.works.has(work.subjectId);
  const network = decisionsFor(context, work, groupIndex).filter(
    (draft) => draft.decidedBy === "network"
  );
  const vote = network
    .filter(
      (draft) =>
        ACQUISITION_VOTES.has(draft.type) &&
        !draft.authorityGroups.includes(groupIndex) &&
        // A vote that names other works of the gift, and not this one, is
        // not a vote on this work.
        (draft.works.size === 0 || work === null || namesWork(draft))
    )
    .map((draft) => ({
      draft,
      state: voteStateOf(draft),
      namesWork: namesWork(draft),
    }))
    .sort(
      (left, right) =>
        VOTE_ORDER.indexOf(left.state) - VOTE_ORDER.indexOf(right.state) ||
        Number(right.namesWork) - Number(left.namesWork)
    )[0];
  if (vote !== undefined) {
    return {
      networkDecision: vote.state,
      voters: vote.draft.observation?.voters ?? null,
    };
  }
  const accepted = acceptedAt(context, work, groupIndex);
  const approved = network.some((draft) =>
    approvedInAdvance(draft, groupIndex, accepted)
  );
  return {
    networkDecision: approved ? "advanceApproval" : null,
    voters: null,
  };
}

/**
 * How the 6529 Network decided on each acquisition, by group index, for the
 * home page's count. It runs `networkFactOf`, the test behind each work's
 * path line, for every work whose acquisition it is:
 * - `voted` when one of those lines names an adopted vote on the acquisition;
 * - else `advance` when one names an approval given in advance;
 * - else null, as when the lines name only an open or rejected vote.
 * Each line tests an approval against its own work's acceptance date
 * (`acceptedAt`: the earliest the acquisition's records and the Museum's
 * acceptances give), so the acquisition counts as approved in advance when
 * the test passes for at least one of its works. A line names an adopted
 * vote only on an acquisition counted as voted on, and an approval given in
 * advance only on one counted as voted on or approved in advance. An
 * acquisition with no works is read by itself, against the date its own
 * records give.
 */
export function networkApprovalsOf(
  context: CatalogueContext
): CatalogueAcquisition["networkApproval"][] {
  const worksByGroup = context.groups.map((): Rec[] => []);
  for (const work of context.workRecords)
    worksByGroup[groupOfWork(context, work)]?.push(work);
  return worksByGroup.map((works, index) => {
    const read: readonly (Rec | null)[] = works.length === 0 ? [null] : works;
    const decided = read.map(
      (work) => networkFactOf(context, work, index).networkDecision
    );
    if (decided.includes("voteAdopted")) return "voted";
    return decided.includes("advanceApproval") ? "advance" : null;
  });
}

/** Release 3's credit line: the Museum's acceptance or approval states it (`ext.public_credit`). */
function decisionCredit(
  context: CatalogueContext,
  work: Rec,
  groupIndex: number
): string | null {
  if (!context.classified) return null;
  for (const draft of decisionsFor(context, work, groupIndex)) {
    if (draft.decidedBy !== "museum" || draft.type === "accession") continue;
    const credit = stringOf(museumExt(draft.record)?.["public_credit"]);
    if (credit !== null) return credit.replace(/\.$/u, "");
  }
  return null;
}

/** The date the profile's `creation_date` establishes, if it establishes one. */
function profileDate(work: Rec): string | null {
  const created = asRecord(museumProfile(work)["creation_date"]);
  const status = stringOf(created?.["status"]);
  if (status === null || status === "not_established") return null;
  const display = stringOf(created?.["display"]);
  if (display !== null && !/not established/iu.test(display)) return display;
  return stringOf(created?.["earliest"])?.slice(0, 4) ?? null;
}

/** A catalogue entry titled "Artist, *Title*, 2021" gives the year. */
function entryYear(context: TextContext, work: Rec): string | null {
  for (const doc of context.documents) {
    const home = context.homes.get(doc.subjectId);
    if (home?.kind !== "work" || home.work.subjectId !== work.subjectId)
      continue;
    const year = ENTRY_YEAR.exec(cleanLabel(context.view.labelOf(doc)))?.[1];
    if (year !== undefined) return year;
  }
  return null;
}

/** An https address, or null: a cited source is linked only over https. */
function httpsAddress(value: string | null): string | null {
  if (value === null) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

/**
 * A profile field's own evidence as a note: the notes its `evidence_refs`
 * give, and the sources they name. Null when no reference carries a note.
 */
function evidenceNote(field: unknown): CatalogueEvidenceNote | null {
  const refs = asRecord(field)?.["evidence_refs"];
  const items = (Array.isArray(refs) ? refs : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => item !== null);
  const notes = uniqueBy(
    items
      .map((item) => stringOf(item["notes"])?.trim() ?? "")
      .filter((text) => text !== ""),
    (text) => text
  );
  if (notes.length === 0) return null;
  const sources = uniqueBy(
    items.flatMap((item) => {
      const label = cleanLabel(stringOf(item["label"]) ?? "");
      return label === ""
        ? []
        : [{ label, href: httpsAddress(stringOf(item["uri"])) }];
    }),
    (source) => source.label
  );
  return { text: notes.join(" "), sources };
}

/**
 * Where a work's shown date comes from: its creation date's evidence notes,
 * when the profile establishes the date (not when it records none).
 */
function dateNoteOf(
  work: Rec,
  date: string | null
): CatalogueEvidenceNote | null {
  if (date === null) return null;
  const created = asRecord(museumProfile(work)["creation_date"]);
  if (stringOf(created?.["status"]) === "not_established") return null;
  return evidenceNote(created);
}

/**
 * Where a work's title comes from. The work schema keeps `title` as plain
 * text, so the profile states the title's source in `title_basis`, shaped
 * like `creation_date`; a `title` given as such an object is read too.
 */
function titleNoteOf(work: Rec): CatalogueEvidenceNote | null {
  const profile = museumProfile(work);
  return evidenceNote(profile["title_basis"]) ?? evidenceNote(profile["title"]);
}

function workDate(context: TextContext, work: Rec): string | null {
  return (
    profileDate(work) ??
    stringOf(bodyOf(work)["date"] ?? bodyOf(work)["created"]) ??
    entryYear(context, work)
  );
}

function editionOf(work: Rec): CatalogueWork["edition"] {
  const edition = asRecord(
    bodyOf(work)["edition"] ?? museumProfile(work)["edition"]
  );
  if (edition === null) return null;
  const size = numberOf(edition["size"] ?? edition["of"]);
  const number = numberOf(edition["number"]);
  return size === null && number === null ? null : { size, number };
}

function tokenOf(work: Rec): CatalogueWork["token"] {
  const caip19 = identifiersOf(work, "caip19")[0] ?? null;
  if (caip19 === null) return null;
  const match = /^eip155:1\/erc(?:721|1155):(0x[0-9a-fA-F]{40})\/(\d+)$/u.exec(
    caip19
  );
  // Both groups are required, so a match always has them.
  const contract = match?.[1];
  const tokenId = match?.[2];
  return {
    caip19,
    href:
      contract === undefined || tokenId === undefined
        ? null
        : `https://etherscan.io/nft/${contract}/${tokenId}`,
  };
}

function workArtists(context: CatalogueContext, record: Rec): CatalogueLink[] {
  return uniqueBy(
    creatorsOf(context.view, record)
      .map((creator) => context.artistBySubject.get(creator.subjectId))
      .filter((draft): draft is ArtistDraft => draft !== undefined),
    (draft) => draft.key
  ).map(artistLink);
}

function workSeries(context: CatalogueContext, record: Rec): CatalogueLink[] {
  return uniqueBy(
    [
      ...related(context.view, record, "member_of", "out"),
      ...context.seriesRecords.filter((item) =>
        memberWorks(context, item).some(
          (work) => work.subjectId === record.subjectId
        )
      ),
    ].filter((item) => setRole(item, context.classified) === "series"),
    (item) => item.subjectId
  ).map((item) => seriesLinkOf(context, item));
}

/** The work's extended catalogue entry and its short wall label. */
function workTexts(
  context: TextContext,
  record: Rec
): {
  readonly entry: CatalogueText | null;
  readonly label: CatalogueText | null;
} {
  const texts = context.textsFor(
    (home) => home.kind === "work" && home.work.subjectId === record.subjectId
  );
  const entry =
    texts.find((text) => text.kind === "catalogue_entry") ?? texts[0] ?? null;
  const label =
    texts.find(
      (text) => text !== entry && text.markdown.split(/\s+/u).length <= 260
    ) ?? null;
  return { entry, label };
}

/** The year for the credit line: the acceptance date, else the decision's. */
function creditYear(
  group: readonly Rec[],
  decisionDraft: DecisionDraft | null
): string | null {
  return (
    group
      .map((item) =>
        isoDate(
          museumExt(item)?.["acceptance_date"] ??
            museumExt(item)?.["formal_acceptance_date"]
        )
      )
      .find((value) => value !== null)
      ?.slice(0, 4) ??
    (
      decisionDraft?.observation?.date ??
      isoDate(decisionDraft?.record.profile?.effectiveAt ?? null)
    )?.slice(0, 4) ??
    null
  );
}

function creditLineFor(
  group: readonly Rec[],
  decisionDraft: DecisionDraft | null,
  stated: string | null
): string | null {
  const publicCredit =
    stated ??
    group
      .map((item) => stringOf(museumProfile(item)["public_credit"]))
      .find(
        (value) =>
          value !== null &&
          /^(?:gift of|purchased|purchase|funded)/iu.test(value)
      ) ??
    null;
  if (publicCredit === null) return null;
  if (/\b\d{4}$/u.test(publicCredit)) return publicCredit;
  const year = creditYear(group, decisionDraft);
  return year === null ? publicCredit : `${publicCredit}, ${year}`;
}

/** A record's effective time in milliseconds; minus infinity when it has none. */
function effectiveTime(record: Rec): number {
  const time = Date.parse(record.profile?.effectiveAt ?? "");
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * The rights record a work's rights line comes from when several apply:
 * the one with the latest effective date, the Museum's most recent
 * statement of the rights, and among those the lowest subject ID. The rule
 * keeps the choice the same whatever order the registry lists records in.
 */
function chosenRights<Rights extends { readonly record: Rec }>(
  rights: readonly Rights[]
): Rights | null {
  return (
    [...rights].sort((left, right) => {
      const byTime = effectiveTime(right.record) - effectiveTime(left.record);
      if (byTime !== 0 && !Number.isNaN(byTime)) return byTime;
      const leftId = left.record.subjectId.toLowerCase();
      const rightId = right.record.subjectId.toLowerCase();
      if (leftId === rightId) return 0;
      return leftId < rightId ? -1 : 1;
    })[0] ?? null
  );
}

function copyrightOf(recorded: string | null): string | null {
  const copyrightAt = recorded?.indexOf("©") ?? -1;
  return copyrightAt === -1 || recorded === null
    ? null
    : recorded.slice(copyrightAt).trim();
}

/** What a work's record states about its selection through a program. */
const SELECTED = "selected_through_acquisition_program";

/**
 * True when the work's own record states that an acquisition program
 * selected it (its lifecycle or Museum relation) and that it is not yet
 * minted: its mint fact is pending, or it records no mint and no token.
 */
function selectedUnmintedOf(record: Rec, hasToken: boolean): boolean {
  const profile = asRecord(museumExt(record)?.["profile"]);
  const relation = asRecord(profile?.["current_museum_relation"]);
  const selected =
    profile?.["work_lifecycle_status"] === SELECTED ||
    relation?.["relation_status"] === SELECTED;
  if (!selected) return false;
  const mint = mintFactOf(record)?.status ?? null;
  return mint === null ? !hasToken : mint === "pending";
}

function catalogueWork(context: CatalogueContext, record: Rec): CatalogueWork {
  const { view } = context;
  const groupIndex = groupOfWork(context, record);
  const group = groupIndex === -1 ? [] : (context.groups[groupIndex] ?? []);
  const route = oldRoute(record);
  const id =
    lastSegment(route, "works") ?? localIdOf(record) ?? record.subjectId;
  const href = museumRoutes.work(id);
  context.mapRoute(record, href);
  const decisionDraft = workDecision(context, record, groupIndex);
  const path =
    group.length === 0 ? null : pathOf(group, programTitlesFor(context, group));
  const { entry, label } = workTexts(context, record);
  const rights = chosenRights(rightsOf(view, record));
  const recorded =
    workImage(view, record)?.recordedCredit ?? creditLineOf(view, record);
  const playable = playableOf(view, record);
  const generator = liveGeneratorOf(view, record);
  const token = tokenOf(record);
  const date = workDate(context, record);
  return {
    id,
    href,
    title: titleOf(view, record),
    artists: workArtists(context, record),
    date,
    dateNote: dateNoteOf(record, date),
    titleNote: titleNoteOf(record),
    medium: mediumLine(mediumOf(record)),
    edition: editionOf(record),
    objectNumber: identifiersOf(record, "accession_number")[0] ?? null,
    creditLine: creditLineFor(
      group,
      decisionDraft,
      decisionCredit(context, record, groupIndex)
    ),
    copyright: copyrightOf(recorded),
    status: workStatus(context, record, groupIndex, path),
    acquisition:
      groupIndex === -1 ? null : (context.acquisitionLinks[groupIndex] ?? null),
    series: workSeries(context, record),
    decision:
      decisionDraft === null ? null : decisionLink(context, decisionDraft),
    path,
    pathFact:
      path === null
        ? null
        : {
            path,
            ...networkFactOf(context, record, groupIndex),
            contributors: null,
          },
    image: imageOf(view, record),
    // An HTML work's source is played, not linked as a generator.
    liveView:
      playable !== null && generator === playable.src ? null : generator,
    playable,
    // A work played as video or HTML is not also shown as an animated still.
    animation: playable === null ? animationOf(view, record) : null,
    liveInstructions: liveInstructionsOf(view, record),
    token,
    platformProject: platformProjectOf(
      museumProfile(record)["platform_project"]
    ),
    selectedUnminted: selectedUnmintedOf(record, token !== null),
    label,
    extendedEntry: entry,
    technicalNotes: [],
    rights:
      rights === null
        ? null
        : {
            status: rights.status,
            licence: rights.licence,
            terms: bodyText(rights.record, "terms"),
          },
    records: recordLinesFor(view, [record]),
    proof: proofOf(record),
    subject: record,
  };
}

/** One catalogue work per work record; maps each work's address as it goes. */
export function buildWorks(context: CatalogueContext): CatalogueWork[] {
  return context.workRecords.map((record) => catalogueWork(context, record));
}
