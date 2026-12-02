/**
 * Names for the ids a 6529 Network signature carries (identities, waves,
 * decisions and entries), read from the public 6529 Network gateway and the
 * 6529 API for the browser wallet page. They help the user recognise what
 * they sign; they are not part of the signature, and the page says so. Plain
 * fetches only, so the page's checks load no chain client code. Any failure
 * is simply no name.
 */

import type { Hex } from "viem";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { apiUrl } from "@/services/api/api-endpoints";

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ID = /^0x[0-9a-f]{64}$/;
const UUID = /^[0-9a-f-]{36}$/;

async function getJson(url: string, signal: AbortSignal): Promise<Json | null> {
  try {
    const response = await fetch(url, {
      signal,
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return isRecord(body) ? body : null;
  } catch {
    return null;
  }
}

/** A gateway record's `data`, for an id of the 32-byte form. */
async function gatewayRecord(
  path: string,
  id: string,
  signal: AbortSignal
): Promise<Json | null> {
  const base = getChainGatewayUrl();
  if (base === null || !ID.test(id)) return null;
  const body = await getJson(`${base}/v1/${path}/${id}`, signal);
  return body !== null && isRecord(body["data"]) ? body["data"] : null;
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value : null;

/** An identity's handle. */
export async function readIdentityName(
  principal: Hex,
  signal: AbortSignal
): Promise<string | null> {
  const identity = await gatewayRecord("identities", principal, signal);
  return text(identity?.["handle"]);
}

/** A wave's name (the 6529 API keeps names of waves that moved). */
export async function readWaveName(
  waveId: string,
  signal: AbortSignal
): Promise<string | null> {
  const wave = await gatewayRecord("waves", waveId, signal);
  const legacyId = text(wave?.["legacyId"]);
  if (legacyId === null || !UUID.test(legacyId)) return null;
  const legacy = await getJson(apiUrl(`/waves/${legacyId}`), signal);
  return text(legacy?.["name"]);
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
  readonly number: string;
  readonly author: string | null;
}

/** An entry's number in its decision and its author's handle. */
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
