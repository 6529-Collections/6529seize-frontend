import {
  asRecord,
  bodyOf,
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
import { artistLink } from "./artists";
import { mediumLine, pathOf, setRole } from "./classify";
import type { ArtistDraft, CatalogueContext, DecisionDraft, TextContext } from "./context";
import { decisionId } from "./decisions";
import { recordLinesFor } from "./events";
import {
  acquisitionTitleOf,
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
import { imageOf, related, titleOf } from "./recordViews";
import { museumRoutes } from "./routes";
import type {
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

function workStatus(context: CatalogueContext, work: Rec, groupIndex: number): CatalogueStatus | null {
  if (inCollection(context, work)) return "inCollection";
  if (groupIndex !== -1 && context.adoptedGroups.has(groupIndex)) return "coming";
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
    if (home?.kind !== "work" || home.work.subjectId !== work.subjectId) continue;
    const year = ENTRY_YEAR.exec(cleanLabel(context.view.labelOf(doc)))?.[1];
    if (year !== undefined) return year;
  }
  return null;
}

function workDate(context: TextContext, work: Rec): string | null {
  return (
    profileDate(work) ??
    stringOf(bodyOf(work)["date"] ?? bodyOf(work)["created"]) ??
    entryYear(context, work)
  );
}

function editionOf(work: Rec): CatalogueWork["edition"] {
  const edition = asRecord(bodyOf(work)["edition"] ?? museumProfile(work)["edition"]);
  if (edition === null) return null;
  const size = numberOf(edition["size"] ?? edition["of"]);
  const number = numberOf(edition["number"]);
  return size === null && number === null ? null : { size, number };
}

function tokenOf(work: Rec): CatalogueWork["token"] {
  const caip19 = identifiersOf(work, "caip19")[0] ?? null;
  if (caip19 === null) return null;
  const match = /^eip155:1\/erc(?:721|1155):(0x[0-9a-fA-F]{40})\/(\d+)$/u.exec(caip19);
  // Both groups are required, so a match always has them.
  const contract = match?.[1];
  const tokenId = match?.[2];
  return {
    caip19,
    href: contract === undefined || tokenId === undefined ? null : `https://etherscan.io/nft/${contract}/${tokenId}`,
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
        memberWorks(context, item).some((work) => work.subjectId === record.subjectId)
      ),
    ].filter((item) => setRole(item) === "series"),
    (item) => item.subjectId
  ).map((item) => seriesLinkOf(context.view, item));
}

/** The work's extended catalogue entry and its short wall label. */
function workTexts(
  context: TextContext,
  record: Rec
): { readonly entry: CatalogueText | null; readonly label: CatalogueText | null } {
  const texts = context.textsFor((home) => home.kind === "work" && home.work.subjectId === record.subjectId);
  const entry = texts.find((text) => text.kind === "catalogue_entry") ?? texts[0] ?? null;
  const label = texts.find((text) => text !== entry && text.markdown.split(/\s+/u).length <= 260) ?? null;
  return { entry, label };
}

/** The year for the credit line: the acceptance date, else the decision's. */
function creditYear(group: readonly Rec[], decisionDraft: DecisionDraft | null): string | null {
  return (
    group
      .map((item) => isoDate(museumExt(item)?.["acceptance_date"] ?? museumExt(item)?.["formal_acceptance_date"]))
      .find((value) => value !== null)
      ?.slice(0, 4) ??
    (decisionDraft?.observation?.date ?? isoDate(decisionDraft?.record.profile?.effectiveAt ?? null))?.slice(0, 4) ??
    null
  );
}

function creditLineFor(group: readonly Rec[], decisionDraft: DecisionDraft | null): string | null {
  const publicCredit = group
    .map((item) => stringOf(museumProfile(item)["public_credit"]))
    .find((value) => value !== null && /^(?:gift of|purchased|purchase|funded)/iu.test(value)) ?? null;
  if (publicCredit === null) return null;
  const year = creditYear(group, decisionDraft);
  return year === null ? publicCredit : `${publicCredit}, ${year}`;
}

function copyrightOf(recorded: string | null): string | null {
  const copyrightAt = recorded?.indexOf("©") ?? -1;
  return copyrightAt === -1 || recorded === null ? null : recorded.slice(copyrightAt).trim();
}

function catalogueWork(context: CatalogueContext, record: Rec): CatalogueWork {
  const { view } = context;
  const groupIndex = groupOfWork(context, record);
  const group = groupIndex === -1 ? [] : (context.groups[groupIndex] ?? []);
  const route = oldRoute(record);
  const id = lastSegment(route, "works") ?? localIdOf(record) ?? record.subjectId;
  const href = museumRoutes.work(id);
  context.mapRoute(record, href);
  const groupDecisions = context.decisionDrafts.filter(
    (draft) => draft.groups.includes(groupIndex) && draft.type !== "accession"
  );
  const decisionDraft = groupDecisions[0] ?? null;
  const path = group.length === 0 ? null : pathOf(group, programTitlesFor(context, group));
  const { entry, label } = workTexts(context, record);
  const rights = rightsOf(view, record)[0] ?? null;
  const recorded = workImage(view, record)?.recordedCredit ?? creditLineOf(view, record);
  return {
    id,
    href,
    title: titleOf(view, record),
    artists: workArtists(context, record),
    date: workDate(context, record),
    medium: mediumLine(mediumOf(record)),
    edition: editionOf(record),
    objectNumber: identifiersOf(record, "accession_number")[0] ?? null,
    creditLine: creditLineFor(group, decisionDraft),
    copyright: copyrightOf(recorded),
    status: workStatus(context, record, groupIndex),
    acquisition: groupIndex === -1 ? null : (context.acquisitionLinks[groupIndex] ?? null),
    series: workSeries(context, record),
    decision:
      decisionDraft === null
        ? null
        : { label: acquisitionTitleOf(view, group), href: museumRoutes.decision(decisionId(decisionDraft)) },
    path,
    pathFact:
      path === null
        ? null
        : { path, voters: decisionDraft?.observation?.voters ?? null, contributors: null },
    image: imageOf(view, record),
    liveView: liveGeneratorOf(view, record),
    token: tokenOf(record),
    label,
    extendedEntry: entry,
    technicalNotes: [],
    rights: rights === null ? null : { status: rights.status, licence: rights.licence },
    records: recordLinesFor(view, [record]),
    proof: proofOf(record),
    subject: record,
  };
}

/** One catalogue work per work record; maps each work's address as it goes. */
export function buildWorks(context: CatalogueContext): CatalogueWork[] {
  return context.workRecords.map((record) => catalogueWork(context, record));
}
