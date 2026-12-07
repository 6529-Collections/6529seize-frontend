/**
 * Names for the ids a 6529 Network signature carries (identities, waves and
 * entries), read from the public 6529 Network gateway (at its head, as the
 * gateway client reads) and the 6529 API, for the browser wallet page. They
 * help the user recognise what they sign; they are not part of the
 * signature, and the page says so. Handles must have the handle format and
 * wave names (free text from the wave's creator) are cut short. Plain
 * fetches with a timeout, so the page's checks load no chain client code;
 * any failure is simply no name.
 */

import type { Hex } from "viem";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { apiUrl } from "@/services/api/api-endpoints";
import { isNetworkHandle } from "./rules";

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ID = /^0x[0-9a-f]{64}$/;
const UUID = /^[0-9a-f-]{36}$/;
/** How long one lookup may take, as the gateway client allows. */
const TIMEOUT_MS = 15_000;
/** The longest wave name shown; longer ones end in an ellipsis. */
const MAX_WAVE_NAME = 80;

async function getJson(url: string, signal: AbortSignal): Promise<Json | null> {
  if (signal.aborted) return null;
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, TIMEOUT_MS);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return isRecord(body) ? body : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

/** A gateway record's `data` at the head, for an id of the 32-byte form. */
async function gatewayRecord(
  path: string,
  id: string,
  signal: AbortSignal
): Promise<Json | null> {
  const base = getChainGatewayUrl();
  if (base === null || !ID.test(id)) return null;
  const body = await getJson(`${base}/v1/${path}/${id}?at=head`, signal);
  return body !== null && isRecord(body["data"]) ? body["data"] : null;
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/** A handle, only when it has the handle format. */
const handle = (value: unknown): string | null => {
  const found = text(value);
  return found !== null && isNetworkHandle(found) ? found : null;
};

/**
 * Control, format (bidi, zero-width) and line-separator characters: a name
 * with them could reorder or hide text next to it, so they are removed.
 */
const HIDDEN = /[\p{Cc}\p{Cf}\u2028\u2029]/gu;

/** A wave name without hidden characters, cut to `MAX_WAVE_NAME` characters. */
const waveName = (value: unknown): string | null => {
  const found = text(
    typeof value === "string" ? value.replace(HIDDEN, "") : null
  );
  if (found === null) return null;
  const chars = [...found];
  return chars.length > MAX_WAVE_NAME
    ? `${chars.slice(0, MAX_WAVE_NAME).join("")}…`
    : found;
};

/** An identity's handle. */
export async function readIdentityName(
  principal: Hex,
  signal: AbortSignal
): Promise<string | null> {
  const identity = await gatewayRecord("identities", principal, signal);
  return handle(identity?.["handle"]);
}

/** A wave's name (the 6529 API keeps names of waves that moved). */
export async function readWaveName(
  waveId: string,
  signal: AbortSignal
): Promise<string | null> {
  const wave = await gatewayRecord("waves", waveId, signal);
  const legacyId = text(wave?.["legacyId"]);
  if (legacyId === null || !UUID.test(legacyId)) return null;
  const legacy = await getJson(apiUrl(`/api/waves/${legacyId}`), signal);
  return waveName(legacy?.["name"]);
}

/** The name of the wave a decision belongs to. */
export async function readDecisionWaveName(
  decisionId: string,
  signal: AbortSignal
): Promise<string | null> {
  const decision = await gatewayRecord("decisions", decisionId, signal);
  const waveId = text(decision?.["waveId"]);
  return waveId === null ? null : readWaveName(waveId, signal);
}

export interface NetworkEntryName {
  /** The entry's number on the whole 6529 Network (not within its decision). */
  readonly number: string;
  readonly author: string | null;
}

/** An entry's 6529 Network number and its author's handle. */
export async function readEntryName(
  entryId: string,
  signal: AbortSignal
): Promise<NetworkEntryName | null> {
  const entry = await gatewayRecord("entries", entryId, signal);
  const number = entry?.["number"];
  if (typeof number !== "number" || !Number.isSafeInteger(number)) return null;
  const author = text(entry?.["author"]);
  return {
    number: String(number),
    author:
      author !== null && ID.test(author)
        ? await readIdentityName(author as Hex, signal)
        : null,
  };
}

/**
 * The identity `wallet` belongs to at the head: its id (lower case), or
 * `"none"` when the gateway says the wallet is in no identity (404). Null
 * when that can't be read (no gateway, a failure or a malformed answer).
 */
export async function readWalletIdentity(
  wallet: string,
  signal: AbortSignal
): Promise<string | null> {
  const base = getChainGatewayUrl();
  if (base === null || !/^0x[0-9a-fA-F]{40}$/.test(wallet) || signal.aborted) {
    return null;
  }
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, TIMEOUT_MS);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const response = await fetch(
      `${base}/v1/identities/by-wallet/${wallet.toLowerCase()}?at=head`,
      { signal: controller.signal, credentials: "omit", cache: "no-store" }
    );
    if (response.status === 404) return "none";
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const data = isRecord(body) && isRecord(body["data"]) ? body["data"] : null;
    const principal = text(data?.["principalId"])?.toLowerCase() ?? null;
    return principal !== null && ID.test(principal) ? principal : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

/** The token the 6529 Network charges fees in now (`/v1/ops`). */
export async function readFeeCurrency(
  signal: AbortSignal
): Promise<string | null> {
  const base = getChainGatewayUrl();
  if (base === null) return null;
  const body = await getJson(`${base}/v1/ops`, signal);
  const data = body !== null && isRecord(body["data"]) ? body["data"] : null;
  const asset = text(data?.["currencyAsset"]);
  return asset !== null && ID.test(asset.toLowerCase())
    ? asset.toLowerCase()
    : null;
}
