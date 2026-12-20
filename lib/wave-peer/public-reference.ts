import type { PublicRoute } from "./public-scope";

// The first-party service sees an opening only during deliberate enrollment.
// This commitment conceals a listing from other participants until a
// Post discloses its opening. The issuer still knows the account.
export const SCOPED_PROJECTION = "scoped_post_v1" as const;
export const OPENING_TAG = "6529.p2p.public.optin.v1" as const;

export interface PublicOpening {
  readonly opening: string;
  readonly createdAtMs: number;
  readonly notBeforeMs: number;
}
export interface LinkProof {
  readonly id: string;
  readonly wallet: string;
  readonly device_key: string;
  readonly wallet_signature: string;
}
const word = /^0x(?!0{64}$)[0-9a-f]{64}$/;
const wallet = /^0x(?!0{40}$)[0-9a-f]{40}$/;
const signature = /^0x[0-9a-f]{130}$/;
function hex(bytes: Uint8Array) {
  return (
    "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  );
}
function must(ok: unknown): asserts ok {
  if (!Boolean(ok)) throw new Error("Public message reference unavailable");
}

export function newOpening() {
  const value = hex(crypto.getRandomValues(new Uint8Array(32)));
  must(word.test(value));
  return value;
}

function checked(value: PublicOpening) {
  must(
    word.test(value.opening) &&
      Number.isSafeInteger(value.createdAtMs) &&
      Number.isSafeInteger(value.notBeforeMs) &&
      value.createdAtMs > 0 &&
      value.createdAtMs <= value.notBeforeMs
  );
  return value;
}

export function openingEntry(value: PublicOpening) {
  const { opening, createdAtMs, notBeforeMs } = checked(value);
  return Object.freeze({
    data_key: OPENING_TAG,
    data_value: [opening, createdAtMs, notBeforeMs].join("|"),
  });
}

export function parseOpening(encoded: string): PublicOpening {
  const match =
    /^(0x[0-9a-f]{64})\|([1-9][0-9]{0,15})\|([1-9][0-9]{0,15})$/.exec(encoded);
  must(match?.[1] && match[0] === encoded);
  const result = checked({
    opening: match[1],
    createdAtMs: Number(match[2]),
    notBeforeMs: Number(match[3]),
  });
  must(openingEntry(result).data_value === encoded);
  return Object.freeze(result);
}

async function hash(value: readonly unknown[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

function route(pin: PublicRoute) {
  // The signed Wave assignment fixes every field of the reference.
  must(
    pin.network === "6529.io" &&
      word.test(pin.networkId) &&
      word.test(pin.waveId) &&
      word.test(pin.policyHash) &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        pin.legacyId
      )
  );
  return [pin.network, pin.networkId, pin.legacyId, pin.waveId, pin.policyHash];
}

export async function publicReference(
  pin: PublicRoute,
  principal: string,
  proof: LinkProof,
  value: PublicOpening
) {
  const { opening, createdAtMs, notBeforeMs } = checked(value);
  must(
    word.test(principal) &&
      wallet.test(proof.wallet) &&
      word.test(proof.id) &&
      word.test(proof.device_key) &&
      signature.test(proof.wallet_signature)
  );
  return hash([
    "6529.public.optin.v1",
    ...route(pin),
    principal,
    proof.wallet,
    proof.id,
    proof.device_key,
    proof.wallet_signature,
    opening,
    createdAtMs,
    notBeforeMs,
  ]);
}
