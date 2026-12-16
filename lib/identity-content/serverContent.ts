import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import type { ProfileDoc } from "@/lib/chain-identity/profileDoc";
import {
  readChainIdentityOf,
  type ChainIdentityRead,
} from "@/lib/identity-page/chainReads";
import { walletsOf } from "@/lib/identity-page/wallets";
import { apiUrl } from "@/services/api/api-endpoints";
import { cache } from "react";
import {
  readIdentityContent,
  readImportDoneHeight,
  readProfileDocument,
  type ContentReads,
  type IdentityContent,
} from "./profileContent";

/** How long the page waits for the document before it renders without it. */
const SERVER_READ_MS = 1200;
/** How long an identity, a missing document or the import's height is kept. */
const SHORT_KEEP_MS = 60_000;
/** Kept documents' fields together, in characters (about 16 MB). */
const DOCUMENT_ROOM = 8 * 1024 * 1024;
const IDENTITY_ROOM = 5000;

interface Kept<T> {
  readonly value: T;
  readonly until: number;
  readonly size: number;
}

/**
 * Answers kept in this server's memory for a while, so pages that many
 * visitors (and crawlers) open don't read the gateway each time. The
 * oldest go first once the room is full. A read that fails is not kept.
 */
class KeptReads<T> {
  private readonly kept = new Map<string, Kept<T>>();
  private used = 0;

  constructor(
    private readonly room: number,
    private readonly keep: (value: T) => {
      readonly ms: number;
      readonly size: number;
    }
  ) {}

  async read(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.kept.get(key);
    if (hit !== undefined && hit.until > Date.now()) {
      return hit.value;
    }
    const value = await load();
    this.drop(key);
    const { ms, size } = this.keep(value);
    if (size <= this.room) {
      this.kept.set(key, { value, until: Date.now() + ms, size });
      this.used += size;
      for (const oldest of this.kept.keys()) {
        if (this.used <= this.room) {
          break;
        }
        this.drop(oldest);
      }
    }
    return value;
  }

  private drop(key: string): void {
    const kept = this.kept.get(key);
    if (kept !== undefined) {
      this.kept.delete(key);
      this.used -= kept.size;
    }
  }
}

const documentSize = (doc: ProfileDoc): number =>
  [...doc.fields].reduce(
    (size, [key, value]) => size + key.length + value.length,
    1024
  );

// A CID names the same bytes for good, so a document read is kept until
// room runs out. One the store doesn't hold yet is kept only briefly.
const documents = new KeptReads<ProfileDoc | null>(DOCUMENT_ROOM, (doc) =>
  doc === null
    ? { ms: SHORT_KEEP_MS, size: 1024 }
    : { ms: Number.POSITIVE_INFINITY, size: documentSize(doc) }
);
const identities = new KeptReads<ChainIdentityRead | null>(
  IDENTITY_ROOM,
  () => ({ ms: SHORT_KEEP_MS, size: 1 })
);
const importHeight = new KeptReads<unknown>(1, () => ({
  ms: SHORT_KEEP_MS,
  size: 1,
}));

const SERVER_READS: ContentReads = {
  document: (cid, signal) =>
    documents.read(cid.toLowerCase(), () => readProfileDocument(cid, signal)),
  importDoneHeight: (signal) =>
    importHeight.read("import", () => readImportDoneHeight(signal)),
};

/**
 * The identity's profile document as the server reads it for the page, so
 * the header's server HTML already has the document's About and colours
 * and nothing moves after hydration. The identity is found by its wallets,
 * the primary first, as the browser finds it. Null when this build reads no
 * chain, the identity has no wallet or names no document, the read takes
 * over 1.2 s or anything fails: the browser then reads it after hydration.
 */
export async function readServerIdentityContent(
  profile: ApiIdentity,
  signal: AbortSignal = AbortSignal.timeout(SERVER_READ_MS)
): Promise<IdentityContent | null> {
  const wallets = walletsOf(profile);
  if (getChainGatewayUrl() === null || wallets.length === 0) {
    return null;
  }
  try {
    const identity = await identities.read(wallets.join(" "), () =>
      readChainIdentityOf(wallets, signal)
    );
    return identity === null
      ? null
      : await readIdentityContent(identity, signal, SERVER_READS);
  } catch {
    return null;
  }
}

/**
 * readServerIdentityContent once per request for an identity, so the
 * page's header and its metadata share one read.
 */
export const readPageIdentityContent = cache(
  (profile: ApiIdentity): Promise<IdentityContent | null> =>
    readServerIdentityContent(profile)
);

/** A 6529.io identity and its profile document, as the server read them. */
export interface ServerIdentityContent {
  readonly profile: ApiIdentity;
  readonly content: IdentityContent | null;
}

/**
 * The same read for a page that has only the identity's name, such as the
 * link card: the identity first, then its document, both inside the one
 * 1.2 s limit and with the same kept reads. Null when this build reads no
 * chain or anything fails, and the caller shows 6529.io's values.
 */
export async function readServerIdentityContentOf(
  identity: string,
  headers: Readonly<Record<string, string>>
): Promise<ServerIdentityContent | null> {
  if (getChainGatewayUrl() === null) {
    return null;
  }
  const signal = AbortSignal.timeout(SERVER_READ_MS);
  try {
    const response = await fetch(
      apiUrl(`/api/identities/${encodeURIComponent(identity)}`),
      { headers, redirect: "error", cache: "no-store", signal }
    );
    if (!response.ok) {
      return null;
    }
    const profile = (await response.json()) as ApiIdentity;
    return {
      profile,
      content: await readServerIdentityContent(profile, signal),
    };
  } catch {
    return null;
  }
}
