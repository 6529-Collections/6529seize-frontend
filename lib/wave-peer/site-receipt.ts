// Site authority for a single designated production public Wave.
// This module does not read browser state, sign messages or authorize delivery.
const SITE_HEAD_DOMAIN = "site.public-wave.head.1" as const;
const SITE_HEAD_AUDIENCE = "api.6529.io" as const;
export const SITE_MAX_AGE_MS = 60_000;
const SITE_MAX_REFS = 128;
const SITE_MAX_HEAD_BYTES = 10_240;

type SitePublicViewer = Readonly<{
  profileId: string;
  address: string;
}>;

export type SiteReceiptHead = Readonly<{
  epochId: string;
  waveUuid: string;
  policyHash: string;
  generation: number;
  revision: number;
  issuedAtMs: number;
  expiresAtMs: number;
  viewerCommitment: string;
  challenge: string;
  refs: readonly string[];
}>;

export type SignedSiteHead = Readonly<{
  payload: string;
  signature: string;
}>;

function check(value: boolean): asserts value {
  if (!value) throw new Error("Public Wave observation unavailable");
}

export function isSiteWord(s: unknown): s is string {
  return typeof s === "string" && /^0x(?!0{64}$)[0-9a-f]{64}$/.test(s);
}

function siteUuid(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      s
    )
  );
}

// A profile id is a UUID of any version: profiles created before random ids
// hold version-1 ids. Only the Wave id is required to be version 4.
function siteProfileId(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s) &&
    !/^[0-]+$/.test(s)
  );
}

function address(s: unknown): s is string {
  return typeof s === "string" && /^0x(?!0{40}$)[0-9a-f]{40}$/.test(s);
}

function positive(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0;
}

function scoped(epochId: string, waveUuid: string) {
  check(isSiteWord(epochId) && siteUuid(waveUuid));
}

// Hash each returned string as UTF-8, SHA-256, lowercase 0x-prefixed hex.
export function siteWavePayload(epochId: string, waveUuid: string): string {
  scoped(epochId, waveUuid);
  return JSON.stringify(["site.public-wave.id.1", epochId, waveUuid]);
}

// Only the currently signed-in viewer and the issuer use this preimage.
export function siteViewerPayload(
  epochId: string,
  waveUuid: string,
  viewer: SitePublicViewer
): string {
  scoped(epochId, waveUuid);
  const { profileId, address: wallet } = viewer;
  check(siteProfileId(profileId) && address(wallet));
  return JSON.stringify([
    "site.public-wave.viewer.1",
    SITE_HEAD_AUDIENCE,
    epochId,
    waveUuid,
    profileId,
    wallet,
  ]);
}

// This is a Wave-specific input for recomputing an opted-in publisher's
// principal from a signed public Post. It cannot prove that someone opted in.
export function sitePublisherPayload(
  epochId: string,
  waveUuid: string,
  wallet: string
): string {
  scoped(epochId, waveUuid);
  check(address(wallet));
  return JSON.stringify([
    "site.public-wave.publisher.1",
    SITE_HEAD_AUDIENCE,
    epochId,
    waveUuid,
    wallet,
  ]);
}

// Bound the incoming disclosure before iteration. Do not sort, truncate,
// deduplicate or otherwise repair an ambiguous or oversized roster.
function references(value: unknown): readonly string[] {
  check(Array.isArray(value) && value.length <= SITE_MAX_REFS);
  const refs: string[] = [];
  let previous = "";
  for (let i = 0; i < value.length; i++) {
    const item: unknown = value[i];
    check(isSiteWord(item) && item > previous);
    refs.push(item);
    previous = item;
  }
  return Object.freeze(refs);
}

export function canonicalSiteHead(head: SiteReceiptHead): string {
  const {
    epochId,
    waveUuid,
    policyHash,
    generation,
    revision,
    issuedAtMs,
    expiresAtMs,
    viewerCommitment,
    challenge,
    refs,
  } = head;
  scoped(epochId, waveUuid);
  check(isSiteWord(policyHash) && positive(generation) && positive(revision));
  check(
    positive(issuedAtMs) &&
      positive(expiresAtMs) &&
      expiresAtMs > issuedAtMs &&
      expiresAtMs - issuedAtMs <= SITE_MAX_AGE_MS
  );
  check(isSiteWord(viewerCommitment) && isSiteWord(challenge));
  const text = JSON.stringify([
    SITE_HEAD_DOMAIN,
    SITE_HEAD_AUDIENCE,
    epochId,
    waveUuid,
    policyHash,
    generation,
    revision,
    issuedAtMs,
    expiresAtMs,
    viewerCommitment,
    challenge,
    references(refs),
  ]);
  check(text.length <= SITE_MAX_HEAD_BYTES);
  return text;
}

// Strict decoding only. The caller verifies the independent production
// signing key, live challenge, audience, account, permission generation and
// deadlines. A receipt alone neither links a device nor authorizes a Post.
export function parseSiteHead(text: string): SiteReceiptHead {
  check(
    typeof text === "string" &&
      text.length <= SITE_MAX_HEAD_BYTES &&
      /^[\x20-\x7e]+$/.test(text)
  );
  const raw: unknown = JSON.parse(text);
  check(Array.isArray(raw) && raw.length === 12);
  const [
    domain,
    audience,
    epochId,
    waveUuid,
    policyHash,
    generation,
    revision,
    issuedAtMs,
    expiresAtMs,
    viewerCommitment,
    challenge,
    items,
  ] = raw as readonly unknown[];
  check(domain === SITE_HEAD_DOMAIN && audience === SITE_HEAD_AUDIENCE);
  check(isSiteWord(epochId) && siteUuid(waveUuid) && isSiteWord(policyHash));
  check(positive(generation) && positive(revision));
  check(positive(issuedAtMs) && positive(expiresAtMs));
  check(isSiteWord(viewerCommitment) && isSiteWord(challenge));
  const refs = references(items);
  const head = Object.freeze({
    epochId,
    waveUuid,
    policyHash,
    generation,
    revision,
    issuedAtMs,
    expiresAtMs,
    viewerCommitment,
    challenge,
    refs,
  });
  check(canonicalSiteHead(head) === text);
  return head;
}
