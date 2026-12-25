import {
  bodyText,
  cleanLabel,
  documentPath,
  identifiersOf,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { catalogueSlug, localIdOf, nameKey, type Rec } from "./recordFields";
import { titleOf, workOf } from "./recordViews";

/* --------------------------------------------------------- text homes */

export type TextHome =
  | { readonly kind: "work"; readonly work: Rec }
  | { readonly kind: "artist"; readonly names: readonly string[] }
  | { readonly kind: "series"; readonly title: string }
  | { readonly kind: "acquisition"; readonly about: readonly Rec[] }
  | { readonly kind: "acquisitionRecord"; readonly about: readonly Rec[] }
  | { readonly kind: "policy" }
  | { readonly kind: "about" }
  | { readonly kind: "essay" }
  | { readonly kind: "none" };

/**
 * The texts that tell how works came to the Museum: a gift or purchase
 * story, or an acquisition narrative. They are accounts of provenance, not
 * essays, so their acquisition's page shows them.
 */
const ACQUISITION_STORY_PATHS: readonly RegExp[] = [
  /\/acquisition-narrative\.md$/u,
  /\/community-funded-acquisition\.md$/u,
  /\/gift-and-acquisition\.md$/u,
];

/** True for a text at a story's path in the Museum's repository. */
export function isAcquisitionStory(path: string | null): boolean {
  return (
    path !== null &&
    ACQUISITION_STORY_PATHS.some((pattern) => pattern.test(path))
  );
}

export function fileSlug(path: string): string {
  return (path.split("/").at(-1) ?? path).replace(/\.md$/u, "");
}

/** A policy's address segment: its file name, else its title. */
export function policySlugOf(view: OnchainMuseumView, record: Rec): string {
  return catalogueSlug(
    fileSlug(documentPath(record) ?? titleOf(view, record)),
    localIdOf(record) ?? ""
  );
}

/** The work a text's title names: "Artist, *Title*, 1952" or the bare title. */
function workByLabel(
  view: OnchainMuseumView,
  record: Rec,
  works: readonly Rec[]
): Rec | null {
  const label = nameKey(cleanLabel(view.labelOf(record)));
  const matches = works.filter((work) => {
    const title = nameKey(
      cleanLabel(bodyText(work, "label") ?? view.labelOf(work))
    );
    if (title === "") return false;
    return (
      label === title ||
      (title.length >= 8 && label.includes(title)) ||
      label.endsWith(` ${title}`)
    );
  });
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

/** A catalogue entry lives on its work's page, else with its acquisition. */
function catalogueEntryHome(
  view: OnchainMuseumView,
  record: Rec,
  works: readonly Rec[],
  about: readonly Rec[],
  path: string
): TextHome {
  const work = about
    .map((item) => workOf(view, item, works))
    .find((item) => item !== null);
  if (work !== undefined) return { kind: "work", work };
  const number = fileSlug(path);
  const byNumber = works.find((item) =>
    identifiersOf(item, "accession_number").includes(number)
  );
  if (byNumber !== undefined) return { kind: "work", work: byNumber };
  const byTitle = workByLabel(view, record, works);
  if (byTitle !== null) return { kind: "work", work: byTitle };
  return { kind: "acquisition", about };
}

/** Homes a document's path decides: essays, artist studies and series essays. */
function pathHome(
  view: OnchainMuseumView,
  record: Rec,
  path: string
): TextHome | null {
  if (
    path.startsWith("docs/") ||
    path.startsWith("records/institutional-practice/")
  ) {
    return { kind: "essay" };
  }
  if (
    /\/artists\/[^/]+\.md$/u.test(path) ||
    /-artist-practice\.md$/u.test(path)
  ) {
    const label = cleanLabel(view.labelOf(record));
    const before = label.split(/[:(]/u)[0]?.trim() ?? label;
    const handle = /\(([^)]+)\)/u.exec(label)?.[1]?.trim();
    return {
      kind: "artist",
      names: handle === undefined ? [before] : [before, handle],
    };
  }
  if (/\/projects\/[^/]+\.md$/u.test(path) || /-project\.md$/u.test(path)) {
    return { kind: "series", title: cleanLabel(view.labelOf(record)) };
  }
  if (/\/entities\/[^/]+\.md$/u.test(path)) {
    const label = cleanLabel(view.labelOf(record));
    return { kind: "series", title: label };
  }
  return null;
}

export function textHome(
  view: OnchainMuseumView,
  record: Rec,
  works: readonly Rec[]
): TextHome {
  const kind = record.profile?.kind ?? "";
  const path = documentPath(record) ?? "";
  const about = view.aboutOf(record);
  if (kind === "policy_text") return { kind: "policy" };
  // Release 3 files the texts on how the Museum works (its founding note,
  // statements and standards) under About: `about` role `about_museum`. An
  // essay is the Museum's writing about art, so they are not essays.
  if (
    (record.profile?.about ?? []).some((item) => item.role === "about_museum")
  )
    return { kind: "about" };
  if (kind === "catalogue_entry")
    return catalogueEntryHome(view, record, works, about, path);
  if (kind === "report" || kind === "dossier" || kind === "finding_aid") {
    return about.length > 0 || path.startsWith("records/")
      ? { kind: "acquisitionRecord", about }
      : { kind: "none" };
  }
  if (kind === "program_text") return { kind: "acquisition", about };
  const byPath = pathHome(view, record, path);
  if (byPath !== null) return byPath;
  if (about.length > 0 || kind === "program_text")
    return { kind: "acquisition", about };
  return { kind: "essay" };
}
