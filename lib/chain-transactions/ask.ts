import {
  keccak256,
  recoverMessageAddress,
  stringToBytes,
  type Hex,
} from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

/**
 * Payment requests, as the 6529 validator app makes them (wallet.js, Part
 * C 3.4): a request binds the wallet, the currency, the amount, the end
 * time and a request id, and the wallet signs its digest. One prompt, no
 * fee, nothing sent. The validator app signs with a passkey (keyType 6);
 * here the wallet signs the same digest with personal_sign, and the link
 * says so (`kt` 1). The payer's page recovers the signer and checks it is
 * the wallet named, or for a wallet with rules, one of its members.
 */

/** How long a request is open. */
export const REQUEST_LIFE_MS = 24 * 3_600_000;
/** The longest note. */
export const NOTE_MAX = 80;
/** Where a request link opens. */
export const REQUEST_PATH = "/transactions/send";

/** The request as it is signed, its fields in this order. */
export interface PayRequest {
  readonly v: 1;
  readonly wallet: Hex;
  readonly asset: Hex;
  readonly amount: string;
  readonly until: number;
  readonly id: Hex;
  readonly note: string;
}

/**
 * The request as a link carries it, as the validator app's links do:
 * `ask` "pay" and the request's fields, without `v`, which the digest adds.
 */
export interface PayAsk extends Omit<PayRequest, "v"> {
  readonly ask: "pay";
  /** The signer's key type: 1, a wallet's personal_sign. */
  readonly kt: 1;
  readonly sig: Hex;
}

const lower = (value: string): string => value.toLowerCase();

/** The request's body, in the validator's field order. */
export function requestBody(o: Omit<PayRequest, "v"> | PayRequest): PayRequest {
  return {
    v: 1,
    wallet: lower(o.wallet) as Hex,
    asset: lower(o.asset) as Hex,
    amount: String(o.amount),
    until: Number(o.until),
    id: lower(o.id) as Hex,
    note: String(o.note || ""),
  };
}

/** keccak256("6529.PayRequest.v1" + the body's JSON), as requestDigest. */
export const requestDigest = (o: Omit<PayRequest, "v"> | PayRequest): Hex =>
  keccak256(
    stringToBytes(`6529.PayRequest.v1${JSON.stringify(requestBody(o))}`)
  );

/** 16 random bytes, as the request's id. */
export function newRequestId(random: (n: number) => Uint8Array): Hex {
  return `0x${Array.from(random(16), (x) => x.toString(16).padStart(2, "0")).join("")}`;
}

function base64url(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The link's hash: the request's JSON in base64url (encodeAsk). */
export const encodeAsk = (ask: PayAsk): string =>
  base64url(new TextEncoder().encode(JSON.stringify(ask)));

/** A signed request as its link carries it. */
export function payAsk(request: Omit<PayRequest, "v">, sig: Hex): PayAsk {
  const b = requestBody(request);
  return {
    ask: "pay",
    wallet: b.wallet,
    asset: b.asset,
    amount: b.amount,
    until: b.until,
    id: b.id,
    note: b.note,
    kt: 1,
    sig: lower(sig) as Hex,
  };
}

/** A link's hash back to what it carries; null when it isn't JSON. */
export function decodeAsk(text: string): unknown {
  const t = text
    .trim()
    .replace(/^.*#/, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  try {
    const padded = t + "===".slice((t.length + 3) % 4);
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The note a request link carries, read back from the link, as whoever
 * pays sees it; "" for none.
 */
export const linkNote = (link: string): string =>
  payAskOf(decodeAsk(link))?.note ?? "";

/** A decoded link checked for the request's shape; null when it isn't one. */
export function payAskOf(value: unknown): PayAsk | null {
  if (!isRecord(value) || value["ask"] !== "pay") {
    return null;
  }
  const ok =
    typeof value["wallet"] === "string" &&
    /^0x[0-9a-fA-F]{40}$/.test(value["wallet"]) &&
    typeof value["asset"] === "string" &&
    /^0x[0-9a-fA-F]{64}$/.test(value["asset"]) &&
    typeof value["amount"] === "string" &&
    /^[1-9]\d{0,38}$/.test(value["amount"]) &&
    typeof value["until"] === "number" &&
    Number.isSafeInteger(value["until"]) &&
    typeof value["id"] === "string" &&
    /^0x[0-9a-fA-F]{32}$/.test(value["id"]) &&
    typeof value["note"] === "string" &&
    value["note"].length <= NOTE_MAX &&
    value["kt"] === 1 &&
    typeof value["sig"] === "string" &&
    /^0x[0-9a-fA-F]{130}$/.test(value["sig"]);
  return ok ? (value as unknown as PayAsk) : null;
}

/** What a request link's check found. */
export type RequestCheck =
  | { readonly ok: true; readonly signer: Hex }
  | { readonly ok: false; readonly key: MessageKey };

/**
 * checkRequest: the link is a request, still open, signed by the wallet it
 * names or, for a wallet with rules, by one of its members (`members`:
 * their addresses, or null for a wallet without rules).
 */
export async function checkRequest(
  value: unknown,
  nowMs: number,
  members: (wallet: Hex) => Promise<readonly string[] | null>
): Promise<RequestCheck> {
  const ask = payAskOf(value);
  if (ask === null) {
    return { ok: false, key: "transactions.ask.check.notRequest" };
  }
  if (ask.until <= nowMs) {
    return { ok: false, key: "transactions.ask.check.ended" };
  }
  let signer: Hex;
  try {
    signer = lower(
      await recoverMessageAddress({
        message: { raw: requestDigest(ask) },
        signature: ask.sig,
      })
    ) as Hex;
  } catch {
    return { ok: false, key: "transactions.ask.check.notByWallet" };
  }
  const list = await members(lower(ask.wallet) as Hex);
  const member =
    list === null
      ? signer === lower(ask.wallet)
      : list.some((address) => lower(address) === signer);
  return member
    ? { ok: true, signer }
    : { ok: false, key: "transactions.ask.check.notSigned" };
}
