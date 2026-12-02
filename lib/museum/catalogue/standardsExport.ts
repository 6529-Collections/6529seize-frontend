import { DEFAULT_MEDIA_RESOLVER_ENDPOINT } from "@/lib/media/decentralized-media";
import type { StandardsInput, StandardsRecord } from "./types";

/*
 * A subject's record in a museum standard, written by the provenance
 * toolkit's exporters from its verified records. Each exporter is loaded
 * only when asked for, so a page that never opens a standard never loads
 * it. The server calls this for the summaries; the browser calls it again
 * when a visitor opens a document.
 */

export type StandardKind = "linkedArt" | "iiif" | "lido" | "premis";

/** The standards, in the order a page lists them. */
export const STANDARD_KINDS: readonly StandardKind[] = [
  "linkedArt",
  "iiif",
  "lido",
  "premis",
];

/** A few facts the document states, for its summary line. */
export type StandardSummary =
  | {
      readonly kind: "linkedArt";
      /** The Linked Art class of the subject's document, such as `VisualItem`. */
      readonly type: string;
      readonly classifications: number;
      readonly identifiers: number;
    }
  | { readonly kind: "iiif"; readonly images: number; readonly fields: number }
  | { readonly kind: "lido"; readonly events: number; readonly files: number }
  | {
      readonly kind: "premis";
      readonly files: number;
      readonly events: number;
    };

export interface StandardDocument {
  readonly kind: StandardKind;
  readonly text: string;
  readonly fileName: string;
  readonly mediaType: string;
  readonly summary: StandardSummary;
}

const GATEWAY = `${DEFAULT_MEDIA_RESOLVER_ENDPOINT}/ipfs/`;

/** The address a work's IIIF manifest is served at. */
export function iiifManifestUrl(origin: string, href: string): string {
  return `${origin}${href}/manifest.json`;
}

function fileName(input: StandardsInput, suffix: string): string {
  return `${input.localId.replaceAll(/[^A-Za-z0-9._-]+/gu, "-")}.${suffix}`;
}

function hasMedia(record: StandardsRecord): boolean {
  const body = record.payload["body"];
  const media =
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)["media"]
      : undefined;
  return Array.isArray(media) && media.length > 0;
}

function count(text: string, tag: string): number {
  return text.split(`<${tag}>`).length - 1;
}

function catalogRecords(input: StandardsInput) {
  return input.records.map((record) => ({
    subjectId: record.subjectId,
    version: record.version,
    payload: record.payload as never,
    ...(record.cid === null ? {} : { cid: record.cid }),
    ...(record.contentHash === null ? {} : { contentHash: record.contentHash }),
    ...(record.publisher === null ? {} : { publisher: record.publisher }),
    ...(record.publishedAt === null ? {} : { publishedAt: record.publishedAt }),
  }));
}

/**
 * The subject's Linked Art document. Its own `id` is its page on this site;
 * the other nodes it names (its maker, its files) are fragments on that
 * page, so every address in it resolves.
 */
async function linkedArtDocument(
  input: StandardsInput,
  origin: string
): Promise<StandardDocument | null> {
  const { exportLinkedArt } = await import("@/lib/provenance-core/linkedArt");
  const page = `${origin}${input.href}`;
  const result = exportLinkedArt(
    input.records.map((record) => ({
      registry: input.registry,
      subjectId: record.subjectId,
      version: record.version,
      cid: record.cid ?? undefined,
      publisher: record.publisher ?? undefined,
      publishedAt: record.publishedAt ?? undefined,
      digest: record.contentHash?.digest,
      digestAlgorithm: record.contentHash?.algorithm,
      payload: record.payload as never,
    })),
    {
      // Ids become `<page>#<class>/<subject ID>`: distinct, and on a real page.
      baseUri: `${page}#`,
      contentUrl: (cid) => `${GATEWAY}${cid}`,
    }
  );
  const subject = `/${input.subjectId.toLowerCase()}`;
  const doc = result.documents.find((item) =>
    String(item["id"]).endsWith(subject)
  );
  if (doc === undefined) return null;
  const ownId = doc["id"];
  const list = (key: string): unknown[] =>
    Array.isArray(doc[key]) ? (doc[key] as unknown[]) : [];
  return {
    kind: "linkedArt",
    // The subject itself, wherever the document names it, is its page.
    text: JSON.stringify(
      doc,
      (key, value: unknown) => (key === "id" && value === ownId ? page : value),
      2
    ),
    fileName: fileName(input, "linked-art.json"),
    mediaType: "application/ld+json",
    summary: {
      kind: "linkedArt",
      type: String(doc["type"]),
      classifications: list("classified_as").length,
      identifiers: list("identified_by").filter(
        (item) =>
          typeof item === "object" &&
          item !== null &&
          (item as Record<string, unknown>)["type"] === "Identifier"
      ).length,
    },
  };
}

/**
 * The IIIF Presentation 3 manifest of a work: the toolkit's manifest for the
 * work, else for the first file that documents it, given the address it is
 * served at. Null when the records name no image to paint.
 */
export async function iiifManifest(
  input: StandardsInput,
  origin: string
): Promise<Record<string, unknown> | null> {
  if (input.subjectKind !== "work" || input.imageSizes.length === 0)
    return null;
  const { buildIiif } = await import("@/lib/provenance-core/iiif");
  const build = buildIiif(
    input.records.map((record) => ({
      payload: record.payload as never,
      subjectId: record.subjectId,
      version: record.version,
      cid: record.cid ?? undefined,
      digest: record.contentHash?.digest,
      digestAlgorithm: record.contentHash?.algorithm,
    })),
    {
      baseUri: `${origin}${input.href}/iiif/`,
      registry: input.registry,
      imageSizes: new Map(
        input.imageSizes.map((size) => [
          size.cid,
          { width: size.width, height: size.height },
        ])
      ),
      gateway: GATEWAY,
      providerId: `${origin}/museum/network`,
      providerHomepage: `${origin}/museum/network`,
    }
  );
  for (const subjectId of input.iiifSubjects) {
    const found = build.manifests.find(
      (file) => file.subjectId === subjectId.toLowerCase()
    );
    if (found === undefined) continue;
    // Served on its own, so it names its own address and no index Collection.
    const { partOf: _partOf, ...manifest } = found.json;
    return { ...manifest, id: iiifManifestUrl(origin, input.href) };
  }
  return null;
}

async function iiifDocument(
  input: StandardsInput,
  origin: string
): Promise<StandardDocument | null> {
  const manifest = await iiifManifest(input, origin);
  if (manifest === null) return null;
  const items = manifest["items"];
  const metadata = manifest["metadata"];
  return {
    kind: "iiif",
    text: JSON.stringify(manifest, null, 2),
    fileName: fileName(input, "iiif.json"),
    mediaType: "application/ld+json",
    summary: {
      kind: "iiif",
      images: Array.isArray(items) ? items.length : 0,
      fields: Array.isArray(metadata) ? metadata.length : 0,
    },
  };
}

async function lidoDocument(
  input: StandardsInput
): Promise<StandardDocument | null> {
  if (input.subjectKind !== "work") return null;
  const { toLido } = await import("@/lib/provenance-core/lido");
  const subject = input.subjectId.toLowerCase();
  // One LIDO record: the page's work, with the records around it.
  const records = catalogRecords(input).filter((record) => {
    const payload = record.payload as Record<string, unknown>;
    return (
      payload["kind"] !== "work" || record.subjectId.toLowerCase() === subject
    );
  });
  const result = toLido(records, {
    registry: input.registry,
    kinds: ["work"],
    gateway: GATEWAY,
  });
  if (result.subjects.length !== 1) return null;
  return {
    kind: "lido",
    text: result.xml,
    fileName: fileName(input, "lido.xml"),
    mediaType: "application/xml",
    summary: {
      kind: "lido",
      events: count(result.xml, "lido:eventSet"),
      files: count(result.xml, "lido:resourceSet"),
    },
  };
}

async function premisDocument(
  input: StandardsInput
): Promise<StandardDocument | null> {
  if (input.subjectKind !== "work" || !input.records.some(hasMedia))
    return null;
  const { toPremis } = await import("@/lib/provenance-core/premis");
  const result = toPremis(catalogRecords(input), { registry: input.registry });
  return {
    kind: "premis",
    text: result.xml,
    fileName: fileName(input, "premis.xml"),
    mediaType: "application/xml",
    summary: {
      kind: "premis",
      files: result.objects,
      events: result.events,
    },
  };
}

/**
 * The subject's record in one standard, or null when the exporter writes
 * nothing for it or fails: the page then leaves that standard out.
 */
export async function exportStandard(
  kind: StandardKind,
  input: StandardsInput,
  origin: string
): Promise<StandardDocument | null> {
  try {
    if (kind === "linkedArt") return await linkedArtDocument(input, origin);
    if (kind === "iiif") return await iiifDocument(input, origin);
    if (kind === "lido") return await lidoDocument(input);
    return await premisDocument(input);
  } catch {
    return null;
  }
}

/** Each standards input's documents, by origin: one export per snapshot. */
const written = new WeakMap<
  StandardsInput,
  Map<string, Promise<readonly (StandardDocument | null)[]>>
>();

/**
 * The subject's record in every standard, in `STANDARD_KINDS` order, each
 * null when left out. Written once per standards input and origin: the
 * catalogue keeps one input per subject per snapshot, so a page's server
 * renders reuse its first export instead of running the exporters again.
 */
export function exportStandards(
  input: StandardsInput,
  origin: string
): Promise<readonly (StandardDocument | null)[]> {
  let byOrigin = written.get(input);
  if (byOrigin === undefined) {
    byOrigin = new Map();
    written.set(input, byOrigin);
  }
  let documents = byOrigin.get(origin);
  if (documents === undefined) {
    // Never rejects: `exportStandard` turns a failure into null.
    documents = Promise.all(
      STANDARD_KINDS.map((kind) => exportStandard(kind, input, origin))
    );
    byOrigin.set(origin, documents);
  }
  return documents;
}
