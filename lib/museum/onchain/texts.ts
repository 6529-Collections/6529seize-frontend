import type { Hex } from "viem";
import {
  cleanLabel,
  documentPath,
  identifiersOf,
  museumExt,
  onchainMuseumRecordHref,
  push,
  slug,
} from "./fields";
import type { OnchainMuseumRecord } from "./museum";
import type { Graph, OnchainMuseumView, ViewOptions } from "./presentation";

/** Texts grouped by where the Museum keeps them, and texts that name a title. */
export type OnchainTextGroupKind =
  | "accession"
  | "proposedGift"
  | "program"
  | "programWorks"
  | "programArtists"
  | "institutionalPractice"
  | "institutionalProfiles"
  | "policies"
  | "dataArchitecture"
  | "documentation"
  | "contributing"
  | "other";

const TEXT_GROUP_ORDER: readonly OnchainTextGroupKind[] = [
  "accession",
  "proposedGift",
  "program",
  "programWorks",
  "programArtists",
  "institutionalPractice",
  "institutionalProfiles",
  "policies",
  "dataArchitecture",
  "documentation",
  "contributing",
  "other",
];

export interface OnchainTextGroup {
  readonly key: string;
  readonly anchor: string;
  readonly kind: OnchainTextGroupKind;
  /** The Museum ID in the texts' folder, such as an accession number. */
  readonly contextId: string | null;
  /** The kind of group, such as "Accession". */
  readonly kicker: string;
  /** The group's name: the record it belongs to, or the kind. */
  readonly heading: string;
  /** The entity the group's texts belong to, when it is on-chain. */
  readonly contextHref: string | null;
  readonly contextSubjectId: Hex | null;
  readonly records: readonly OnchainMuseumRecord[];
}

interface TextGroupKey {
  readonly kind: OnchainTextGroupKind;
  readonly contextId: string | null;
}

function recordsTextGroupKey(parts: readonly string[]): TextGroupKey {
  const [, second, third, , section] = parts;
  if (!third) return { kind: "other", contextId: null };
  if (second === "accessions") return { kind: "accession", contextId: third };
  if (second === "proposed-gifts") {
    return { kind: "proposedGift", contextId: third };
  }
  if (second === "programs") {
    if (section === "works") return { kind: "programWorks", contextId: third };
    if (section === "artists") {
      return { kind: "programArtists", contextId: third };
    }
    return { kind: "program", contextId: third };
  }
  if (second === "institutional-practice") {
    return {
      kind:
        third === "profiles"
          ? "institutionalProfiles"
          : "institutionalPractice",
      contextId: null,
    };
  }
  return { kind: "other", contextId: null };
}

/** Places a text by its repository path. */
export function textGroupKey(path: string | null): TextGroupKey {
  const parts = (path ?? "").split("/");
  const [first, second] = parts;
  if (first === "records") return recordsTextGroupKey(parts);
  if (first === "policies") return { kind: "policies", contextId: null };
  if (first === "docs") {
    return {
      kind: second?.startsWith("data-architecture")
        ? "dataArchitecture"
        : "documentation",
      contextId: null,
    };
  }
  if (parts.length === 1 && first !== "") {
    return { kind: "contributing", contextId: null };
  }
  return { kind: "other", contextId: null };
}

function payloadStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** A title compared without case or punctuation. */
export function normalizeTitle(value: string): string {
  return cleanLabel(value)
    .toLocaleLowerCase("en-US")
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * The verified entity a text group belongs to: for an accession folder, the
 * set that carries its accession number (the accession over the bare lot);
 * otherwise the subject most of the group's texts name first in `about`.
 */
function contextEntity(
  texts: readonly OnchainMuseumRecord[],
  key: TextGroupKey,
  graph: Graph,
  records: readonly OnchainMuseumRecord[]
): OnchainMuseumRecord | null {
  const { contextId } = key;
  if (contextId === null) return null;
  const sets = records.filter(
    (record) =>
      record.profile?.kind === "set" &&
      identifiersOf(record, "accession_number").includes(contextId)
  );
  const named =
    sets.find((record) => record.profile?.localId !== contextId) ?? sets[0];
  if (named !== undefined) return named;
  // A proposed gift has no subject of its own; the acquisition that came of
  // it names the proposal among its sources (a display detail in `ext`).
  const acquisition = records.find(
    (record) =>
      record.profile?.kind === "set" &&
      payloadStringList(museumExt(record)?.["source_record_ids"]).includes(
        contextId
      )
  );
  if (acquisition !== undefined) return acquisition;
  const counts = new Map<string, number>();
  for (const text of texts) {
    const id = graph.refSubject(text.profile?.about[0]?.ref);
    if (id !== null) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const [best] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const record = best === undefined ? undefined : graph.bySubject.get(best[0]);
  return record?.profile === null || record === undefined ? null : record;
}

/** A text's working-document role, shown in plain words on the texts page. */
export type OnchainWorkingDocument = "folderGuide" | "processNote";

/** A work-package code that opens a title, such as "WP-3 source register". */
const WORK_PACKAGE_TITLE = /^WP-\d+\b/u;
/** A note on the current state of work: "… — current state", "… - current …". */
const CURRENT_STATE_TITLE = /\bcurrent state\b|\s[-–—]\s+current\b/iu;

/**
 * Whether a text documents the Museum's own process rather than its art: a
 * folder's README, a work-package document or a note on the current state of
 * work. Read from the text's file name and title, which stay as stored.
 */
export function workingDocumentOf(
  record: OnchainMuseumRecord,
  title: string
): OnchainWorkingDocument | null {
  const file = documentPath(record)?.split("/").at(-1)?.toLowerCase();
  if (file === "readme.md") return "folderGuide";
  if (WORK_PACKAGE_TITLE.test(title) || CURRENT_STATE_TITLE.test(title)) {
    return "processNote";
  }
  return null;
}

/**
 * The accession a text's `about` names: an accession, or its lot, by the
 * accession number both carry. Release 2 links texts to their accession this
 * way; a text without such a link is placed by its folder.
 */
function aboutAccession(
  text: OnchainMuseumRecord,
  graph: Graph
): string | null {
  for (const item of text.profile?.about ?? []) {
    const id = graph.refSubject(item.ref);
    const record = id === null ? undefined : graph.bySubject.get(id);
    if (record?.profile?.kind !== "set") continue;
    const [number] = identifiersOf(record, "accession_number");
    if (number !== undefined) return number;
  }
  return null;
}

/**
 * Places a text: working documents together, then by the accession its
 * `about` names, then by its folder.
 */
function placeText(
  text: OnchainMuseumRecord,
  graph: Graph,
  labelOf: (record: OnchainMuseumRecord) => string
): TextGroupKey {
  if (workingDocumentOf(text, labelOf(text)) !== null) {
    return { kind: "documentation", contextId: null };
  }
  const accession = aboutAccession(text, graph);
  if (accession !== null) return { kind: "accession", contextId: accession };
  return textGroupKey(documentPath(text));
}

export function buildTextGroups(
  texts: readonly OnchainMuseumRecord[],
  records: readonly OnchainMuseumRecord[],
  graph: Graph,
  { labeler, compare }: ViewOptions,
  labelOf: (record: OnchainMuseumRecord) => string
): OnchainTextGroup[] {
  const members = new Map<string, OnchainMuseumRecord[]>();
  const keys = new Map<string, TextGroupKey>();
  for (const text of texts) {
    const groupKey = placeText(text, graph, labelOf);
    const key = `${groupKey.kind}:${groupKey.contextId ?? ""}`;
    push(members, key, text);
    keys.set(key, groupKey);
  }
  const byLabel = (left: OnchainMuseumRecord, right: OnchainMuseumRecord) =>
    compare(labelOf(left), labelOf(right));
  return [...keys.entries()]
    .map(([key, groupKey]) => {
      const items = members.get(key) ?? [];
      const context = contextEntity(items, groupKey, graph, records);
      return {
        key,
        anchor: `texts-${slug(key)}`,
        kind: groupKey.kind,
        contextId: groupKey.contextId,
        kicker: labeler.textGroup(groupKey.kind),
        heading:
          context === null
            ? (groupKey.contextId ?? labeler.textGroup(groupKey.kind))
            : labelOf(context),
        contextHref:
          context === null ? null : onchainMuseumRecordHref(context.subjectId),
        contextSubjectId: context?.subjectId ?? null,
        records: [...items].sort(byLabel),
      };
    })
    .sort(
      (left, right) =>
        TEXT_GROUP_ORDER.indexOf(left.kind) -
          TEXT_GROUP_ORDER.indexOf(right.kind) || compare(left.key, right.key)
    );
}

/** How a listed text is told apart from others with the same title. */
export type OnchainTextDistinction =
  | {
      readonly by: "subject";
      readonly subject: OnchainMuseumRecord;
      /** Name the subject's kind too: two texts are about same-named records. */
      readonly withKind: boolean;
    }
  | { readonly by: "folder"; readonly folder: string };

export interface OnchainTextLine {
  readonly record: OnchainMuseumRecord;
  readonly working: OnchainWorkingDocument | null;
  readonly distinction: OnchainTextDistinction | null;
}

/** Titles, compared without case or punctuation, that more than one text has. */
export function repeatedTitles(view: OnchainMuseumView): ReadonlySet<string> {
  const counts = new Map<string, number>();
  for (const text of view.texts) {
    const title = normalizeTitle(view.labelOf(text));
    counts.set(title, (counts.get(title) ?? 0) + 1);
  }
  return new Set(
    [...counts.entries()]
      .filter(([title, count]) => title !== "" && count > 1)
      .map(([title]) => title)
  );
}

/** The folder a text sits in, in words, such as "Essays". */
function folderWords(record: OnchainMuseumRecord): string | null {
  const folder = documentPath(record)?.split("/").at(-2);
  if (folder === undefined || folder === "") return null;
  const words = folder.replaceAll(/[-_]+/gu, " ").trim();
  return words === ""
    ? null
    : words.charAt(0).toLocaleUpperCase("en-US") + words.slice(1);
}

function distinctionParts(
  view: OnchainMuseumView,
  distinction: OnchainTextDistinction | null
): string[] {
  if (distinction === null) return [];
  if (distinction.by === "folder") return [distinction.folder];
  const label = view.labelOf(distinction.subject);
  return distinction.withKind
    ? [view.kindOf(distinction.subject), label]
    : [label];
}

/**
 * Lines for a group's texts. A working document, and a text whose title
 * another text shares, names the record it is about; where two texts of one
 * kind in the group are about same-named records, the subject's kind is
 * named too, and the text's folder when even that is the same. Record values
 * stay as stored.
 */
export function textLines(
  view: OnchainMuseumView,
  records: readonly OnchainMuseumRecord[],
  repeated: ReadonlySet<string>
): OnchainTextLine[] {
  const firstLines = records.map((record): OnchainTextLine => {
    const title = view.labelOf(record);
    const working = workingDocumentOf(record, title);
    if (working === null && !repeated.has(normalizeTitle(title))) {
      return { record, working, distinction: null };
    }
    const subject = view
      .aboutOf(record)
      .find((item) => item.subjectId !== record.subjectId);
    const folder = folderWords(record);
    let distinction: OnchainTextDistinction | null = null;
    if (subject !== undefined) {
      distinction = { by: "subject", subject, withKind: false };
    } else if (folder !== null) {
      distinction = { by: "folder", folder };
    }
    return { record, working, distinction };
  });
  const collisions = (lines: readonly OnchainTextLine[]) => {
    const counts = new Map<string, number>();
    const keyOf = (line: OnchainTextLine) =>
      JSON.stringify([
        normalizeTitle(view.labelOf(line.record)),
        view.kindOf(line.record),
        ...distinctionParts(view, line.distinction),
      ]);
    for (const line of lines) {
      counts.set(keyOf(line), (counts.get(keyOf(line)) ?? 0) + 1);
    }
    return (line: OnchainTextLine) => (counts.get(keyOf(line)) ?? 0) > 1;
  };
  const clashes = collisions(firstLines);
  const withKinds = firstLines.map((line) =>
    clashes(line) && line.distinction?.by === "subject"
      ? { ...line, distinction: { ...line.distinction, withKind: true } }
      : line
  );
  const stillClashes = collisions(withKinds);
  return withKinds.map((line) => {
    if (!stillClashes(line)) return line;
    const folder = folderWords(line.record);
    return folder === null
      ? line
      : { ...line, distinction: { by: "folder", folder } };
  });
}

/** Texts whose title names the given title, for a work or an artist. */
export function textsNaming(
  view: OnchainMuseumView,
  title: string,
  mode: "equals" | "includes"
): OnchainMuseumRecord[] {
  const wanted = normalizeTitle(title);
  if (wanted === "") return [];
  return view.texts.filter((text) => {
    const label = normalizeTitle(view.labelOf(text));
    return mode === "equals" ? label === wanted : label.includes(wanted);
  });
}
