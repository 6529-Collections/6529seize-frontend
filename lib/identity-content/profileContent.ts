import {
  chainGateway,
  ChainGatewayError,
  type ChainIdentity,
} from "@/lib/chain-identity/gateway";
import { isImportedVersionOne } from "@/lib/chain-identity/importedDocument";
import {
  decodeProfileDoc,
  matchesCid,
  PROFILE_DOC_KEYS,
  type ProfileDoc,
} from "@/lib/chain-identity/profileDoc";
import {
  BUILT_IN_BLOCKED_CIDS,
  IDENTITY_BLOCK_LIST_URL,
  IDENTITY_IMAGE_BASE,
} from "./config";
import { signedDetails, type NetworkStatement } from "./networkStatements";
import type { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import type { Hex } from "viem";
import {
  BLOCK_LIST_MAX_BYTES,
  cidDigest,
  EMPTY_BLOCK_LIST,
  isBlocked,
  parseBlockList,
  type BlockList,
} from "./blockList";
import { bytesMatchCid, parseContentCid, type ContentCid } from "./contentCid";
import { IMAGE_MAX_BYTES, imageTypeOf } from "./imageBytes";

/**
 * What an identity's profile document says about its picture, banner and
 * About. The chain names the document by its CID (`Profile[p].docCid`), and
 * the document names its images by theirs:
 *
 * - `avatar`: the picture, as a CID. Any other value, such as the URL the
 *   move from 6529.io copied, names no picture here.
 * - `banner1`, `banner2`: two colours (`#` and 6 hex digits), drawn as a
 *   gradient; or `banner1` a CID, for a banner image.
 * - `bio`: the About text.
 * - `website`: the website, read only from a document the holder signed.
 *
 * Each part the document doesn't give is null. A document the holder
 * signed is complete: a part it leaves out is empty. `imported` marks the
 * import's own version-1 document, a snapshot of 6529.io: there 6529.io's
 * current values come first, and the document only fills what 6529.io lacks.
 */
export interface IdentityContent {
  readonly about: string | null;
  readonly classification?: ApiProfileClassification;
  readonly statements?: readonly NetworkStatement[];
  readonly picture: ContentCid | null;
  readonly bannerImage: ContentCid | null;
  readonly bannerColors: readonly [string, string] | null;
  readonly website: string | null;
  /**
   * The document names a picture, or a banner, in a form this page doesn't
   * read, such as the URL the move copied: 6529.io's own stands.
   */
  readonly sitePicture: boolean;
  readonly siteBanner: boolean;
  readonly imported: boolean;
}

/** 6529.io's About editor takes at most 500 characters; a document's About shows as much. */
const ABOUT_SHOWN_MAX = 500;

function shownAbout(bio: string | null): string | null {
  if (bio === null) return null;
  const characters = Array.from(bio);
  return characters.length <= ABOUT_SHOWN_MAX
    ? bio
    : `${characters.slice(0, ABOUT_SHOWN_MAX).join("").trimEnd()}…`;
}

const COLOUR = /^#[0-9a-fA-F]{6}$/;

export function contentOfDoc(
  doc: ProfileDoc,
  imported = false
): IdentityContent {
  const field = (key: string): string | null => {
    const value = doc.fields.get(key) ?? null;
    return value === null || value.trim() === "" ? null : value;
  };
  const avatar = field(PROFILE_DOC_KEYS.avatar);
  const banner1 = field(PROFILE_DOC_KEYS.banner1);
  const banner2 = field(PROFILE_DOC_KEYS.banner2);
  const picture = parseContentCid(avatar);
  const bannerImage = parseContentCid(banner1);
  const bannerColors: readonly [string, string] | null =
    banner1 !== null &&
    banner2 !== null &&
    COLOUR.test(banner1) &&
    COLOUR.test(banner2)
      ? [banner1, banner2]
      : null;
  return {
    ...(imported ? {} : signedDetails(doc.fields)),
    about: shownAbout(field(PROFILE_DOC_KEYS.bio)),
    picture,
    bannerImage,
    bannerColors,
    website: imported ? null : field(PROFILE_DOC_KEYS.website),
    sitePicture: avatar !== null && picture === null,
    // A colour is a form read here: one without its pair is a gap.
    siteBanner:
      banner1 !== null && bannerImage === null && !COLOUR.test(banner1),
    imported,
  };
}

/**
 * The profile document a CID names, from the gateway's document store:
 * null when the store doesn't hold it (404), or its bytes aren't that
 * CID's or aren't a whole ProfileDoc.v1. Any other failure throws.
 */
export async function readProfileDocument(
  cid: Hex,
  signal?: AbortSignal
): Promise<ProfileDoc | null> {
  let bytes: Uint8Array;
  try {
    bytes = await chainGateway.getDoc(cid, signal);
  } catch (error) {
    if (error instanceof ChainGatewayError && error.status === 404) {
      return null;
    }
    throw error;
  }
  return matchesCid(bytes, cid) ? decodeProfileDoc(bytes) : null;
}

/** The height at which the import from 6529.io was done, as the gateway gives it. */
export async function readImportDoneHeight(
  signal?: AbortSignal
): Promise<unknown> {
  const membership = await chainGateway.getMembership(signal);
  return membership?.import?.doneHeight;
}

/** The two reads a profile document's content takes; the server caches them. */
export interface ContentReads {
  readonly document: typeof readProfileDocument;
  readonly importDoneHeight: typeof readImportDoneHeight;
}

const GATEWAY_READS: ContentReads = {
  document: readProfileDocument,
  importDoneHeight: readImportDoneHeight,
};

/**
 * The identity's profile document, from the gateway's document store.
 *
 * The document counts only when its bytes are the ones the chain's CID
 * names, it is a whole ProfileDoc.v1, it names this identity and it is the
 * version the chain holds. The chain named it under the identity's signed
 * PROFILE_REPLACE, so the document's own `sig` isn't read.
 *
 * Null when the identity names no document, the store doesn't hold it
 * (404), or it fails a check; the page then shows 6529.io's values. Any
 * other failure throws, and the page shows 6529.io's values meanwhile.
 */
export async function readIdentityContent(
  identity: ChainIdentity,
  signal?: AbortSignal,
  reads: ContentReads = GATEWAY_READS
): Promise<IdentityContent | null> {
  const profile = identity.profile;
  const cid = profile?.docCid;
  if (!profile || typeof cid !== "string" || cid === "0x") {
    return null;
  }
  const doc = await reads.document(cid, signal);
  if (doc === null) {
    return null;
  }
  // The document must be this identity's, at the version the chain names.
  const named =
    doc.principal.toLowerCase() === identity.principalId.toLowerCase() &&
    doc.version === profile.version;
  if (!named) {
    return null;
  }
  return contentOfDoc(doc, await importedDocument(identity, reads, signal));
}

/**
 * Whether the chain names the import's own version-1 document. A failed
 * read of the import's state counts as the import's, so 6529.io's current
 * values come first.
 */
async function importedDocument(
  identity: ChainIdentity,
  reads: ContentReads,
  signal?: AbortSignal
): Promise<boolean> {
  if (identity.profile?.version !== 1) {
    return false;
  }
  const doneHeight = await reads.importDoneHeight(signal).catch(() => null);
  return isImportedVersionOne(identity, doneHeight);
}

/**
 * The content 6529.io never shows: the built-in list's CIDs, and what
 * 6529's block list blocks once it is served. A set list that can't be read, or
 * that is refused whole, throws, so no document image shows until it can.
 */
export async function readBlockedCids(
  signal?: AbortSignal
): Promise<BlockList> {
  const builtIn = BUILT_IN_BLOCKED_CIDS.map(cidDigest).filter(
    (digest): digest is Hex => digest !== null
  );
  if (IDENTITY_BLOCK_LIST_URL === null) {
    return { ...EMPTY_BLOCK_LIST, digests: new Set(builtIn) };
  }
  const response = await fetch(IDENTITY_BLOCK_LIST_URL, {
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: signal ?? null,
  });
  if (response.status !== 200) {
    throw new Error(`The block list answered ${response.status}.`);
  }
  const bytes = await readCapped(response, BLOCK_LIST_MAX_BYTES);
  if (!bytes) throw new Error("The block list exceeds the size limit.");
  if (bytes.length === 0) throw new Error("The block list was empty.");
  const list = parseBlockList(bytes);
  return { ...list, digests: new Set([...builtIn, ...list.digests]) };
}

/**
 * A document image as the page gets it: its checked bytes; "blocked",
 * when 6529 doesn't show it; or "missing", when it couldn't be read or
 * failed a check, and the page keeps 6529.io's own image.
 */
type ContentImage =
  | { readonly kind: "shown"; readonly blob: Blob }
  | { readonly kind: "blocked" }
  | { readonly kind: "missing" };

/** 6529's identity content service answers this for a CID on its block list. */
const BLOCKED_STATUS = 451;

async function readCapped(
  response: Response,
  max: number
): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) {
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) {
    const whole = new Uint8Array(await response.arrayBuffer());
    return whole.length > max ? null : whole;
  }
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    length += value.length;
    if (length > max) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

// REST API Gateway delivers JSON. Bound both the transport envelope
// and the decoded image, including when there is no Content-Length.
const MAX_BASE64 = 4 * Math.ceil(IMAGE_MAX_BYTES / 3);
async function readImageEnvelope(
  response: Response
): Promise<Uint8Array | null> {
  const bytes = await readCapped(response, MAX_BASE64 + 64);
  if (!bytes) return null;
  try {
    const result: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    );
    if (typeof result !== "object" || result === null || !("data" in result))
      return null;
    const data = result.data;
    if (
      typeof data !== "string" ||
      data.length > MAX_BASE64 ||
      data.length % 4 !== 0
    )
      return null;
    const raw = atob(data);
    if (raw.length > IMAGE_MAX_BYTES || btoa(raw) !== data) return null;
    return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
}

/**
 * Reads a document image from 6529's identity content service, and
 * keeps it only when it is at most 1 MiB, its sha256 is the CID's and its
 * first bytes are a PNG, JPEG, WebP or GIF. A blocked CID is never
 * fetched.
 */
export async function readContentImage(
  cid: ContentCid,
  blocked: BlockList,
  signal?: AbortSignal
): Promise<ContentImage> {
  if (isBlocked(blocked, cid.digest)) {
    return { kind: "blocked" };
  }
  // Pictures show only with both 6529's service and its block list set.
  if (IDENTITY_IMAGE_BASE === null || IDENTITY_BLOCK_LIST_URL === null) {
    return { kind: "missing" };
  }
  const response = await fetch(
    `${IDENTITY_IMAGE_BASE}/${cid.text}?format=base64`,
    {
      credentials: "omit",
      headers: { Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: signal ?? null,
    }
  );
  if (response.status === BLOCKED_STATUS) {
    return { kind: "blocked" };
  }
  if (!response.ok) {
    return { kind: "missing" };
  }
  const bytes = await readImageEnvelope(response);
  const type = bytes === null ? null : imageTypeOf(bytes);
  if (bytes === null || type === null || !bytesMatchCid(bytes, cid)) {
    return { kind: "missing" };
  }
  return { kind: "shown", blob: new Blob([bytes as BlobPart], { type }) };
}
