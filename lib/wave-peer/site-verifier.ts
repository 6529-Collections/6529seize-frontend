// Verify a site-issued observation for one configured public Wave.
// The installation supplies the production signer independently of the
// response. There is no fallback endpoint or signing material in this file.
import {
  canonicalSiteHead,
  isSiteWord,
  parseSiteHead,
  sitePublisherPayload,
  siteViewerPayload,
  siteWavePayload,
  type SiteReceiptHead,
  type SignedSiteHead,
} from "./site-receipt";

type SiteSurface = "https://6529.io" | "6529 Desktop";

export type SitePins = Readonly<{
  origin: SiteSurface;
  epochId: string;
  waveUuid: string;
  networkId: string;
  waveId: string;
  policyHash: string;
  signingSpki: string;
  notBeforeMs: number;
  expiresAtMs: number;
}>;

export type DirectSiteSession = Readonly<{
  address: string;
  profileId: string;
  networkId: string;
  delegated: false;
}>;

export type SiteSelection = Readonly<{
  pins: SitePins;
  session: DirectSiteSession;
}>;

export function fixedRecord(
  value: unknown,
  fields?: readonly string[]
): value is object {
  if (typeof value !== "object" || !value || !Object.isFrozen(value))
    return false;
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) return false;
  const names = Reflect.ownKeys(value);
  return (
    (!fields || names.length === fields.length) &&
    names.every((k) => {
      const d = Object.getOwnPropertyDescriptor(value, k);
      return (
        typeof k === "string" &&
        (!fields || fields.includes(k)) &&
        d?.enumerable === true &&
        "value" in d
      );
    })
  );
}

function time(t: number) {
  return Number.isSafeInteger(t) && t > 0;
}

export function validSiteWindow(
  pins: Pick<SitePins, "expiresAtMs" | "notBeforeMs">
) {
  return (
    time(pins.notBeforeMs) &&
    time(pins.expiresAtMs) &&
    pins.notBeforeMs < pins.expiresAtMs &&
    pins.expiresAtMs - pins.notBeforeMs <= 30 * 86_400_000
  );
}

function allowedOrigin(origin: unknown) {
  return origin === "https://6529.io" || origin === "6529 Desktop";
}

export function validSiteSelection(s: SiteSelection): boolean {
  if (!fixedRecord(s, ["pins", "session"])) return false;
  const { session, pins } = s;
  if (
    !fixedRecord(pins, [
      "origin",
      "epochId",
      "waveUuid",
      "networkId",
      "waveId",
      "policyHash",
      "signingSpki",
      "notBeforeMs",
      "expiresAtMs",
    ]) ||
    !fixedRecord(session, ["address", "profileId", "networkId", "delegated"])
  )
    return false;
  if (!allowedOrigin(pins.origin)) return false;
  if (
    !isSiteWord(pins.epochId) ||
    pins.epochId !== pins.networkId ||
    !isSiteWord(pins.waveId) ||
    !isSiteWord(pins.policyHash) ||
    !validSiteWindow(pins) ||
    typeof pins.signingSpki !== "string" ||
    !/^0x3059301306072a8648ce3d020106082a8648ce3d03010703420004[0-9a-f]{128}$/.test(
      pins.signingSpki
    ) ||
    session.networkId !== pins.networkId ||
    !Object.is(session.delegated, false)
  )
    return false;
  try {
    siteViewerPayload(pins.epochId, pins.waveUuid, session);
    return true;
  } catch {
    return false;
  }
}

function encode(bytes: Uint8Array) {
  return (
    "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  );
}

function decode(word: string) {
  const bytes = new Uint8Array((word.length - 2) / 2);
  for (let i = 0; i < bytes.length; ++i)
    bytes[i] = Number.parseInt(word.slice(2 + 2 * i, 4 + 2 * i), 16);
  return bytes;
}

export function freshSiteChallenge(): string {
  const v = encode(globalThis.crypto.getRandomValues(new Uint8Array(32)));
  if (!isSiteWord(v)) throw new Error("Challenge unavailable");
  return v;
}

async function commitment(text: string) {
  const hash = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return encode(new Uint8Array(hash));
}

function packet(input: unknown) {
  // A transport may supply an ordinary JSON object. Never use getters or
  // retain a mutable network response across signature verification.
  if (
    input === null ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Reflect.ownKeys(input).length !== 2
  )
    return null;
  const text = Object.getOwnPropertyDescriptor(input, "payload");
  const signature = Object.getOwnPropertyDescriptor(input, "signature");
  if (
    !text?.enumerable ||
    !signature?.enumerable ||
    !("value" in text) ||
    !("value" in signature)
  )
    return null;
  const body: unknown = text.value;
  const proof: unknown = signature.value;
  return typeof body === "string" &&
    typeof proof === "string" &&
    /^0x[0-9a-f]{128}$/.test(proof)
    ? { body, proof }
    : null;
}

// This validates the immutable account binding and the signed response.
// The owner retains the challenge and the prior generation and enforces
// current permission and the original wall and monotonic clock deadlines.
export async function verifySiteHead(
  selection: SiteSelection,
  challenge: string,
  signed: SignedSiteHead,
  held: () => boolean,
  sha256: (text: string) => string
): Promise<SiteReceiptHead | null> {
  try {
    if (!held() || !validSiteSelection(selection) || !isSiteWord(challenge))
      return null;
    const { pins, session } = selection;
    const packetData = packet(signed);
    if (!packetData) return null;
    const h = parseSiteHead(packetData.body);
    if (
      h.challenge !== challenge ||
      h.epochId !== pins.epochId ||
      h.waveUuid !== pins.waveUuid ||
      h.policyHash !== pins.policyHash ||
      h.issuedAtMs < pins.notBeforeMs ||
      h.expiresAtMs > pins.expiresAtMs
    )
      return null;
    const subtle = globalThis.crypto.subtle;
    if (!held()) return null;
    const key = await subtle.importKey(
      "spki",
      decode(pins.signingSpki),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    if (!held()) return null;
    const ok = await subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      decode(packetData.proof),
      new TextEncoder().encode(canonicalSiteHead(h))
    );
    if (!held() || !ok) return null;
    const waveId = await commitment(siteWavePayload(h.epochId, h.waveUuid));
    if (!held() || waveId !== pins.waveId) return null;
    const viewer = await commitment(
      siteViewerPayload(h.epochId, h.waveUuid, session)
    );
    if (!held() || viewer !== h.viewerCommitment) return null;
    // Check the installed synchronous publisher digest against WebCrypto.
    // The caller still verifies the exact packet, consent and opted-in ref.
    const own = sitePublisherPayload(h.epochId, h.waveUuid, session.address);
    const expected = await commitment(own);
    return held() &&
      sha256(own) === expected &&
      validSiteSelection(selection) &&
      held()
      ? h
      : null;
  } catch {
    return null;
  }
}
