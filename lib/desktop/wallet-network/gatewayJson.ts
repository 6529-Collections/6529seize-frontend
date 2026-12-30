/**
 * Plain JSON reads for the browser wallet page's names and checks: a fetch
 * with a timeout and no credentials, and a 6529 Network gateway record's
 * `data` at the head, as the gateway client reads it. Any failure is null,
 * so the page's checks load no chain client code.
 */

import { getChainGatewayUrl } from "@/lib/chain-identity/config";

export type Json = Readonly<Record<string, unknown>>;

export const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A 32-byte id as the gateway writes it. */
export const ID = /^0x[0-9a-f]{64}$/;
/** How long one read may take, as the gateway client allows. */
export const TIMEOUT_MS = 15_000;

/** A JSON object from `url`, or null on any failure. */
export async function getJson(
  url: string,
  signal: AbortSignal
): Promise<Json | null> {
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

/** The gateway's `data` for `path` (after `/v1/`) at the head. */
export async function gatewayData(
  path: string,
  signal: AbortSignal
): Promise<Json | null> {
  const base = getChainGatewayUrl();
  if (base === null) return null;
  const body = await getJson(`${base}/v1/${path}?at=head`, signal);
  return body !== null && isRecord(body["data"]) ? body["data"] : null;
}

/** A gateway record's `data` at the head, for an id of the 32-byte form. */
export const gatewayRecord = (
  path: string,
  id: string,
  signal: AbortSignal
): Promise<Json | null> =>
  ID.test(id) ? gatewayData(`${path}/${id}`, signal) : Promise.resolve(null);
