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

import { sha256, type Hex } from "viem";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { canonicalJson } from "@/lib/desktop/wallet-transactions/hash";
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

/** A wave setting a settings change shows, before and after. */
export type WaveSettingChange =
  | {
      readonly field: "name";
      readonly before: string | null;
      readonly after: string | null;
    }
  | {
      readonly field:
        | "adminDropDeletion"
        | "linksDisabled"
        | "repliesOpen"
        | "repliesCollapsed";
      readonly before: boolean;
      readonly after: boolean;
    }
  | {
      readonly field: "slowMode";
      /** Milliseconds between posts; null for off. */
      readonly before: number | null;
      readonly after: number | null;
    };

/**
 * What a wave settings change does, from 6529 Network data: "changes", the
 * settings its new document changes; "stale", the wave isn't open or its
 * version or groups aren't the ones signed; "other", a document that
 * isn't a wave's, doesn't match its CID, or changes anything besides the
 * settings the website changes there; "unavailable", no answer.
 */
export type WavePolicyCheck =
  | { readonly kind: "changes"; readonly changes: readonly WaveSettingChange[] }
  | { readonly kind: "stale" | "other" | "unavailable" };

/** The wave as the change signs it, for the check against the wave. */
export interface WavePolicySigned {
  readonly waveId: Hex;
  readonly expectedVersion: number;
  readonly readGroup: { readonly groupId: Hex; readonly version: number };
  readonly postGroup: { readonly groupId: Hex; readonly version: number };
  readonly adminGroup: { readonly groupId: Hex; readonly version: number };
  readonly metadataCid: Hex;
}

const RAW_SHA256_CID = /^0x01551220[0-9a-f]{64}$/;

/** A wave document's bytes, only when they hash to its CID. */
async function readWaveDocument(
  cid: string,
  signal: AbortSignal
): Promise<Json | null> {
  const base = getChainGatewayUrl();
  if (base === null || !RAW_SHA256_CID.test(cid) || signal.aborted) {
    return null;
  }
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, TIMEOUT_MS);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const response = await fetch(`${base}/v1/docs/${cid}`, {
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (`0x01551220${sha256(bytes).slice(2)}` !== cid) return null;
    const doc: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    );
    return isRecord(doc) && doc["kind"] === "wave" && doc["v"] === 1
      ? doc
      : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

const sameRef = (
  value: unknown,
  signed: { readonly groupId: Hex; readonly version: number }
): boolean =>
  isRecord(value) &&
  typeof value["groupId"] === "string" &&
  value["groupId"].toLowerCase() === signed.groupId &&
  value["version"] === signed.version;

const recordOf = (value: unknown): Json => (isRecord(value) ? value : {});

/** A document without the settings the website changes there. */
function withoutSettings(doc: Json): Json {
  const { name: _name, admin_drop_deletion_enabled: _admin, ...rest } = doc;
  if (!isRecord(doc["chat"])) return rest;
  const {
    links_disabled: _links,
    slow_mode_cooldown_ms: _slow,
    replies,
    ...chat
  } = doc["chat"];
  const { open: _open, collapsed: _collapsed, ...otherReplies } =
    recordOf(replies);
  return {
    ...rest,
    chat:
      Object.keys(otherReplies).length > 0
        ? { ...chat, replies: otherReplies }
        : chat,
  };
}

const flag = (value: unknown): boolean => value === true;

const slowMode = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;

/** The settings a new document changes, in the page's order. */
function settingChanges(before: Json, after: Json): WaveSettingChange[] {
  const changes: WaveSettingChange[] = [];
  const beforeName = waveName(before["name"]);
  const afterName = waveName(after["name"]);
  if (before["name"] !== after["name"]) {
    changes.push({ field: "name", before: beforeName, after: afterName });
  }
  const flags = [
    ["adminDropDeletion", before, after, "admin_drop_deletion_enabled"],
    ["linksDisabled", recordOf(before["chat"]), recordOf(after["chat"]), "links_disabled"],
    [
      "repliesOpen",
      recordOf(recordOf(before["chat"])["replies"]),
      recordOf(recordOf(after["chat"])["replies"]),
      "open",
    ],
    [
      "repliesCollapsed",
      recordOf(recordOf(before["chat"])["replies"]),
      recordOf(recordOf(after["chat"])["replies"]),
      "collapsed",
    ],
  ] as const;
  for (const [field, from, to, key] of flags) {
    if (flag(from[key]) !== flag(to[key])) {
      changes.push({ field, before: flag(from[key]), after: flag(to[key]) });
    }
  }
  const slowBefore = slowMode(recordOf(before["chat"])["slow_mode_cooldown_ms"]);
  const slowAfter = slowMode(recordOf(after["chat"])["slow_mode_cooldown_ms"]);
  if (slowBefore !== slowAfter) {
    changes.push({ field: "slowMode", before: slowBefore, after: slowAfter });
  }
  return changes;
}

/**
 * Checks a wave settings change against the wave at the head: open, the
 * version and the three groups signed, and a new document (checked against
 * its CID, as is the current one) that differs from the current one only in
 * the settings the website changes there (name, links, slow mode, replies,
 * admin post deletion), which it lists.
 */
export async function readWavePolicyChange(
  signed: WavePolicySigned,
  signal: AbortSignal
): Promise<WavePolicyCheck> {
  const wave = await gatewayRecord("waves", signed.waveId, signal);
  if (wave === null) return { kind: "unavailable" };
  if (
    wave["status"] !== "open" ||
    wave["version"] !== signed.expectedVersion ||
    !sameRef(wave["readGroup"], signed.readGroup) ||
    !sameRef(wave["postGroup"], signed.postGroup) ||
    !sameRef(wave["adminGroup"], signed.adminGroup)
  ) {
    return { kind: "stale" };
  }
  const currentCid = text(wave["metadataCid"])?.toLowerCase() ?? "";
  if (!RAW_SHA256_CID.test(currentCid)) return { kind: "other" };
  const [before, after] = await Promise.all([
    readWaveDocument(currentCid, signal),
    readWaveDocument(signed.metadataCid, signal),
  ]);
  if (before === null || after === null) return { kind: "unavailable" };
  if (
    canonicalJson(withoutSettings(before)) !==
    canonicalJson(withoutSettings(after))
  ) {
    return { kind: "other" };
  }
  const changes = settingChanges(before, after);
  return changes.length === 0 ? { kind: "other" } : { kind: "changes", changes };
}
