import {
  asRecord,
  bodyOf,
  bodyText,
  cleanLabel,
  documentPath,
  identifiersOf,
  museumExt,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { workImage } from "@/lib/museum/onchain/works";
import {
  entityKind,
  isoDate,
  museumProfile,
  proofOf,
  stringOf,
  type Rec,
} from "./recordFields";
import type { CatalogueImage, CatalogueText, EssaySection } from "./types";

/* Readers that need the snapshot view: titles, texts, images and relations. */

export function titleOf(view: OnchainMuseumView, record: Rec): string {
  const profileTitle = stringOf(museumProfile(record)["title"]);
  return cleanLabel(
    profileTitle ?? bodyText(record, "label") ?? view.labelOf(record)
  );
}

const ESSAY_SECTIONS: ReadonlySet<string> = new Set<EssaySection>([
  "collection",
  "guide",
  "research",
]);

/** The Essays page section and the list summary a text's record gives. */
function essayMarks(record: Rec): {
  essaySection: EssaySection | null;
  summary: string | null;
} {
  const ext = museumExt(record);
  const section = ext?.["essay_section"];
  const summary = ext?.["summary"];
  return {
    essaySection:
      typeof section === "string" && ESSAY_SECTIONS.has(section)
        ? (section as EssaySection)
        : null,
    summary:
      typeof summary === "string" && summary.trim() !== ""
        ? summary.trim()
        : null,
  };
}

export function textOf(
  view: OnchainMuseumView,
  record: Rec
): CatalogueText | null {
  if (record.text?.state !== "verified" || record.text.text === null)
    return null;
  return {
    title: cleanLabel(view.labelOf(record)),
    markdown: record.text.text,
    kind: record.profile?.kind ?? null,
    published: isoDate(record.profile?.effectiveAt ?? null),
    path: documentPath(record),
    ...essayMarks(record),
    proof: proofOf(record),
  };
}

export function imageOf(
  view: OnchainMuseumView,
  record: Rec
): CatalogueImage | null {
  const found = workImage(view, record);
  if (found === null || found.image.derivatives.length === 0) return null;
  const derivatives = [...found.image.derivatives].sort(
    (left, right) => left.width - right.width
  );
  const largest = derivatives.at(-1);
  return {
    key: found.image.key,
    altText: found.image.altText,
    derivatives,
    aspectRatio:
      largest !== undefined && largest.height > 0
        ? largest.width / largest.height
        : null,
  };
}

/** Member records a set names in `body.members`. */
export function membersOf(view: OnchainMuseumView, record: Rec): Rec[] {
  const members = bodyOf(record)["members"];
  return (Array.isArray(members) ? members : [])
    .map((member) => view.recordForRef(asRecord(member)?.["ref"] ?? member))
    .filter((item): item is Rec => item !== null);
}

/** Records connected by a relation of a kind, in one direction. */
export function related(
  view: OnchainMuseumView,
  record: Rec,
  kind: string,
  direction: "in" | "out"
): Rec[] {
  return view
    .edgesOf(record)
    .filter((edge) => edge.kind === kind && edge.direction === direction)
    .map((edge) => edge.other)
    .filter((item): item is Rec => item !== null);
}

/** The work record an object or work stands for (objects share accession numbers). */
export function workOf(
  _view: OnchainMuseumView,
  record: Rec,
  works: readonly Rec[]
): Rec | null {
  if (entityKind(record) === "work") return record;
  if (entityKind(record) !== "object") return null;
  const numbers = identifiersOf(record, "accession_number");
  return (
    works.find((work) =>
      identifiersOf(work, "accession_number").some((value) =>
        numbers.includes(value)
      )
    ) ?? null
  );
}
