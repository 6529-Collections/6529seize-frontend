import type { OnchainMuseumRecord } from "./museum";
import { asRecord, bodyOf, familyOf, identifiersOf, museumExt } from "./fields";
import type { OnchainMuseumView } from "./presentation";
import {
  mediaProfile,
  mediaTypeParts,
  publishedFileDigests,
} from "./recordFormat";
import { workImage, type OnchainWorkImageView } from "./works";

/**
 * Record facts the record pages read across records: the platform a token
 * was issued on, what an observation of a page was about, and how a work's
 * media records stand. Each reads only verified records.
 */

function isEntity(record: OnchainMuseumRecord, kind: string): boolean {
  return familyOf(record) === "PRV_ENTITY" && record.profile?.kind === kind;
}

/** The accessioned objects that share a work's accession number. */
function objectsSharingNumber(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): OnchainMuseumRecord[] {
  const numbers = identifiersOf(record, "accession_number");
  if (numbers.length === 0) return [];
  return view.snapshot.records.filter(
    (item) =>
      isEntity(item, "object") &&
      identifiersOf(item, "accession_number").some((value) =>
        numbers.includes(value)
      )
  );
}

/**
 * The platform the Museum records for a token's project, from the record or
 * one of its accessioned objects whose chain identity names the contract.
 */
export function tokenPlatform(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord,
  contract: string
): string | null {
  for (const item of [record, ...objectsSharingNumber(view, record)]) {
    const ext = museumExt(item);
    const recorded = asRecord(ext?.["chain_identity"])?.["contract"];
    const platform = asRecord(ext?.["project"])?.["platform"];
    if (
      typeof recorded === "string" &&
      recorded.toLowerCase() === contract.toLowerCase() &&
      typeof platform === "string" &&
      platform.trim() !== ""
    ) {
      return platform.trim();
    }
  }
  return null;
}

/** Whether a verified record cites a URL as evidence. */
function citesAsEvidence(record: OnchainMuseumRecord, url: string): boolean {
  const evidence = record.content?.payload["evidence"];
  return (
    Array.isArray(evidence) &&
    evidence.some((item) => asRecord(item)?.["ref"] === url)
  );
}

const SUBJECT_GROUPS = new Set(["acquisition", "accession", "program"]);

/**
 * What an observation of a web page was about: the one acquisition,
 * accession or program whose record cites the observed page as evidence.
 * Null when no record, or more than one, does.
 */
export function observedSubject(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): OnchainMuseumRecord | null {
  const target = bodyOf(record)["target"];
  if (typeof target !== "string" || !target.startsWith("https://")) {
    return null;
  }
  const citing = view.snapshot.records.filter(
    (item) =>
      item.profile !== null &&
      SUBJECT_GROUPS.has(view.groupKeyOf(item) ?? "") &&
      citesAsEvidence(item, target)
  );
  return citing.length === 1 ? (citing[0] ?? null) : null;
}

/** Digital objects that document a record. */
function documentingMedia(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): OnchainMuseumRecord[] {
  return view
    .edgesOf(record)
    .filter((edge) => edge.kind === "documents" && edge.direction === "in")
    .map((edge) => edge.other)
    .filter(
      (item): item is OnchainMuseumRecord =>
        item !== null && isEntity(item, "digital_object")
    );
}

/** Whether a digital object names a file this registry publishes. */
export function publishesFile(record: OnchainMuseumRecord): boolean {
  return publishedFileDigests(bodyOf(record)["media"]).length > 0;
}

function mediaKindOf(record: OnchainMuseumRecord) {
  return mediaTypeParts(mediaProfile(record)?.["media_type"])?.kind ?? null;
}

export interface WorkMediaState {
  /** A still image of the work is catalogued, but its file is not published. */
  readonly stillCatalogued: boolean;
  /** The work's live generator, as an https URL its media record gives. */
  readonly generatorUrl: string | null;
}

/** How a work without a published image is documented by its media records. */
export function workMediaState(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): WorkMediaState {
  const media = documentingMedia(view, record);
  const generator = media
    .filter((item) => mediaKindOf(item) === "webPage")
    .map((item) => asRecord(mediaProfile(item)?.["source_locator"])?.["uri"])
    .find(
      (uri): uri is string =>
        typeof uri === "string" && uri.startsWith("https://")
    );
  return {
    stillCatalogued: media.some(
      (item) => mediaKindOf(item) === "image" && !publishesFile(item)
    ),
    generatorUrl: generator ?? null,
  };
}

export interface PublishedImage {
  readonly work: OnchainMuseumRecord;
  readonly image: OnchainWorkImageView;
}

/**
 * The work whose published image is a file this digital object names, with
 * that image, so the media record can show the file it describes.
 */
export function publishedImageOf(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): PublishedImage | null {
  if (!isEntity(record, "digital_object")) return null;
  const digests = new Set(publishedFileDigests(bodyOf(record)["media"]));
  if (digests.size === 0) return null;
  for (const edge of view.edgesOf(record)) {
    if (edge.kind !== "documents" || edge.direction !== "out") continue;
    const work = edge.other;
    if (work === null) continue;
    const image = workImage(view, work);
    if (image?.image.derivatives.some((item) => digests.has(item.sha256))) {
      return { work, image };
    }
  }
  return null;
}
