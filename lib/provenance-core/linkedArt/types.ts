// Copied from 6529-Collections/6529-provenance-app src/linkedArt/types.ts at commit 87df70feabb864a94a1e2e9d312ef9d3c256e8f9.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import type { Address, Hex } from "viem";

/** A language map: BCP 47 tag to text. */
export type LangMap = Readonly<Record<string, string>>;

/** A subject in the same registry: `{record_type, local_id}`, with `ns` when it differs. */
export interface SubjectRef {
  ns?: string;
  record_type: string;
  local_id: string;
}

/** A record in any registry, by CAIP-10 registry and subject ID, pinned when it has a version. */
export interface RecordRef {
  registry: string;
  subject: Hex;
  version?: number;
  digest?: string;
}

/** A profile reference: a URI or chain identifier, a record reference or a subject reference. */
export type ProfileRef = string | RecordRef | SubjectRef;

export interface AgentRole {
  agent: ProfileRef;
  role: string;
  /** V1.2: vocabulary terms for the role, such as a Getty AAT URI. */
  role_classified_as?: string[];
}

export interface ContentRef {
  cid: string;
  sha256: Hex;
  bytes: number;
  media_type: string;
  canonicalization: string;
}

/**
 * The parts of a profile V1.1 payload the export reads. The payload must already be verified
 * against the registry's digest; the export reads it as given.
 */
export interface ProfilePayload {
  profile: string;
  record_type: string;
  kind: string;
  subject: { ns: string; local_id: string };
  about?: ReadonlyArray<{ role: string; ref: ProfileRef }>;
  effective_at: string;
  status: string;
  lang: string;
  visibility: string;
  body?: Readonly<Record<string, unknown>>;
  [field: string]: unknown;
}

/** One version of a record: the parsed payload and the chain facts a reader already holds. */
export interface ProfileVersion {
  /** The registry as a CAIP-10 account ID, such as `eip155:11155111:0x10e1…`. */
  registry: string;
  subjectId: Hex;
  version: number;
  /** The version's CID as text (`bafk…`), when it has one. */
  cid?: string | undefined;
  /** The account that published the version. */
  publisher?: Address | undefined;
  /** The block time of the publishing transaction, in Unix seconds. */
  publishedAt?: number | undefined;
  /**
   * The registry's digest of the version's content. A pinned reference, `{registry, subject,
   * version, digest}`, resolves to this version only when its digest equals this one.
   */
  digest?: Hex | undefined;
  payload: ProfilePayload;
}

export interface LinkedArtOptions {
  /**
   * The URI the documents are published under, ending in "/". Each document's `id` starts with it.
   * Document ids hold the subject ID, which two registries can share, so one export maps the
   * versions of one registry, and each registry needs a base URI of its own.
   */
  baseUri: string;
  /** Turns a CID into the URL of its bytes. The default is `ipfs://<cid>`. */
  contentUrl?: (cid: string) => string;
  /** Where the profile's own terms are defined. Kinds, roles and outcomes become Types under it. */
  termBase?: string;
}

/** A Linked Art JSON-LD document or node. */
export type LinkedArtNode = { [property: string]: unknown };

export interface LinkedArtSkip {
  registry: string;
  subjectId: Hex;
  version: number;
  reason: string;
}

export interface LinkedArtNote {
  subjectId: Hex;
  version: number;
  note: string;
}

export interface LinkedArtExport {
  /** One document per mapped subject, sorted by `id`. */
  documents: LinkedArtNode[];
  /** Versions the export did not map, and why. */
  skipped: LinkedArtSkip[];
  /** Fields and references the export could not carry into Linked Art, per version. */
  notes: LinkedArtNote[];
}
