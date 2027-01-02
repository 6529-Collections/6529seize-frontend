/**
 * Names for the ids a 6529 Network signature carries (identities, waves,
 * decisions, entries and the waiting change a cancel names), read from the
 * public 6529 Network gateway (at its head, as the gateway client reads)
 * and the 6529 API, for the browser wallet page. They help the user
 * recognise what they sign; they are not part of the signature, and the
 * page says so. Handles must have the handle format, and wave names and
 * decision titles (free text from their creators) are cut short. Plain
 * fetches with a timeout, so the page's checks load no chain client code;
 * any failure is simply no name.
 */

import { sha256, type Hex } from "viem";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { displayHandle, isKnownHandle } from "@/helpers/chainHandle";
import { SLOW_MODE_MIN_MS } from "@/helpers/waves/slow-mode.helpers";
import { canonicalJson } from "@/lib/device-signing/canonical-json";
import { apiUrl } from "@/services/api/api-endpoints";
import {
  gatewayRecord,
  getJson,
  ID,
  isRecord,
  TIMEOUT_MS,
  type Json,
} from "./gatewayJson";
import { readAdminChat, type ChatChange, type ChatSigner } from "./adminChat";

const UUID = /^[0-9a-f-]{36}$/;
/** The longest wave name shown; longer ones end in an ellipsis. */
const MAX_WAVE_NAME = 80;

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

/** A handle, only when it has the handle format. */
const handle = (value: unknown): string | null => {
  const found = text(value);
  return found !== null && isKnownHandle(found) ? displayHandle(found) : null;
};

/**
 * Control, format (bidi, zero-width), other ignorable and line-separator
 * characters: a name with them could reorder or hide text next to it, so
 * two names that differ only in them look the same.
 */
const INVISIBLE =
  /[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu;
/**
 * The invisible characters a shown name loses: all of them but the ones
 * emoji are made of, the zero-width joiner (U+200D) and the text and emoji
 * presentation selectors (U+FE0E, U+FE0F). Those reorder nothing, and
 * without them "\ud83d\udc69\u200d\ud83c\udf3e" would show as two emoji and "\u2764\ufe0f" in another form
 * than 6529.io shows.
 */
const HIDDEN =
  /(?!\u200d|\ufe0e|\ufe0f)[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu;
/**
 * Bidirectional controls (marks, embeddings, overrides, isolates): a new
 * name with any is refused, since it can make the name read differently
 * from its characters. The joiners emoji use (ZWJ, ZWNJ) are not among
 * them.
 */
const BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;

/**
 * A wave name or decision title (free text from its creator) without hidden
 * characters, cut to `MAX_WAVE_NAME` characters.
 */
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

/** A wave's id in the 6529 API (which keeps names of waves that moved). */
async function readWaveApiId(
  waveId: string,
  signal: AbortSignal
): Promise<string | null> {
  const wave = await gatewayRecord("waves", waveId, signal);
  const legacyId = text(wave?.["legacyId"]);
  return legacyId !== null && UUID.test(legacyId) ? legacyId : null;
}

/** A wave's name from the 6529 API, by its id there. */
async function readApiWaveName(
  apiWaveId: string,
  signal: AbortSignal
): Promise<string | null> {
  const wave = await getJson(apiUrl(`/api/waves/${apiWaveId}`), signal);
  return waveName(wave?.["name"]);
}

/** A wave's name. */
export async function readWaveName(
  waveId: string,
  signal: AbortSignal
): Promise<string | null> {
  const apiWaveId = await readWaveApiId(waveId, signal);
  return apiWaveId === null ? null : readApiWaveName(apiWaveId, signal);
}

/**
 * A decision's title, as its page on 6529.io shows it: the 6529 API's
 * decision of that wave whose 6529 Network id is `decisionId`.
 */
async function readDecisionTitle(
  apiWaveId: string,
  decisionId: string,
  signal: AbortSignal
): Promise<string | null> {
  const decision = await getJson(
    apiUrl(`/api/v3/waves/${apiWaveId}/competitions/${decisionId}`),
    signal
  );
  return decision?.["wave_id"] === apiWaveId &&
    text(decision["chain_id"])?.toLowerCase() === decisionId
    ? waveName(decision["title"])
    : null;
}

export interface NetworkDecisionName {
  /** The decision's wave. */
  readonly wave: string | null;
  /** The decision's title on 6529.io. */
  readonly title: string | null;
  /** The decision's number on the whole 6529 Network. */
  readonly number: string | null;
}

/**
 * A decision's wave, title and 6529 Network number, so two decisions of
 * one wave read apart; null when none can be read.
 */
export async function readDecisionName(
  decisionId: string,
  signal: AbortSignal
): Promise<NetworkDecisionName | null> {
  const id = decisionId.toLowerCase();
  const decision = await gatewayRecord("decisions", id, signal);
  const waveId = text(decision?.["waveId"]);
  const found = decision?.["number"];
  const number =
    typeof found === "number" && Number.isSafeInteger(found)
      ? String(found)
      : null;
  const apiWaveId =
    waveId === null ? null : await readWaveApiId(waveId, signal);
  const [wave, title] =
    apiWaveId === null
      ? [null, null]
      : await Promise.all([
          readApiWaveName(apiWaveId, signal),
          readDecisionTitle(apiWaveId, id, signal),
        ]);
  return wave === null && title === null && number === null
    ? null
    : { wave, title, number };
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

/** A change the identity control rule holds, as a cancel names it. */
export interface NetworkWaitingChange {
  readonly kind: "join" | "remove" | "firstPolicy" | "other";
  /** The wallet joining or removed (lower case); null for the others. */
  readonly wallet: Hex | null;
  /**
   * When it applies (Unix ms): 00:00 UTC the day after it is due, as
   * `appliesFromMs` in `controlChanges.ts` counts it.
   */
  readonly appliesFromMs: number;
  /**
   * The latest a cancel of it may stay valid (Unix ms): one minute before
   * it applies, as `cancelEndsMs` in `controlChanges.ts` counts it.
   */
  readonly cancelEndsMs: number;
}

const DAY_MS = 86_400_000;
/** How long before a change applies its cancel must end (`cancelEndsMs`). */
const CANCEL_LEAD_MS = 60_000;
const WAITING_KINDS = new Set(["join", "remove", "firstPolicy"]);

/**
 * Whether a cancel valid until `expiresAtMs` ends in time for `change`: no
 * later than one minute before the change applies. A block from 00:00 UTC
 * that day applies the change before its transactions, so a cancel still
 * valid then could be refused with its fee charged; one that has ended is
 * refused as expired, with nothing charged. A cancel with no end never
 * ends in time.
 */
export const cancelEndsInTime = (
  change: NetworkWaitingChange,
  expiresAtMs: bigint | null
): boolean =>
  expiresAtMs !== null && expiresAtMs <= BigInt(change.cancelEndsMs);

/**
 * The identity's waiting change `changeId`, from its control read at the
 * head: the change; "notWaiting" when the read lists none with that id (it
 * applied, didn't apply or was cancelled); null when that can't be read.
 */
export async function readWaitingChange(
  principal: Hex,
  changeId: Hex,
  signal: AbortSignal
): Promise<NetworkWaitingChange | "notWaiting" | null> {
  const base = getChainGatewayUrl();
  if (base === null || !ID.test(principal) || !ID.test(changeId)) return null;
  const body = await getJson(
    `${base}/v1/identities/${principal}/control?at=head`,
    signal
  );
  const pending =
    body !== null && isRecord(body["data"]) ? body["data"]["pending"] : null;
  if (!Array.isArray(pending)) return null;
  const change: unknown = pending.find(
    (item) =>
      isRecord(item) && text(item["changeId"])?.toLowerCase() === changeId
  );
  if (!isRecord(change)) return "notWaiting";
  const dueMs = change["dueMs"];
  const wallet = text(change["wallet"])?.toLowerCase() ?? null;
  if (typeof dueMs !== "number" || !Number.isSafeInteger(dueMs) || dueMs < 0) {
    return null;
  }
  const kind = text(change["kind"]) ?? "";
  const known = WAITING_KINDS.has(kind) ? kind : "other";
  const named = known === "join" || known === "remove";
  if (named && (wallet === null || !/^0x[0-9a-f]{40}$/.test(wallet))) {
    return null;
  }
  const appliesFromMs = (Math.floor(dueMs / DAY_MS) + 1) * DAY_MS;
  return {
    kind: known as NetworkWaitingChange["kind"],
    wallet: named ? (wallet as Hex) : null,
    appliesFromMs,
    cancelEndsMs: appliesFromMs - CANCEL_LEAD_MS,
  };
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

/**
 * A wave setting a settings change shows, before and after. A reply setting
 * the document doesn't hold is null: 6529.io then keeps its own value.
 */
export type WaveSettingChange =
  | ChatChange
  | {
      readonly field: "name";
      readonly before: string;
      readonly after: string;
    }
  | {
      readonly field: "adminDropDeletion" | "linksDisabled";
      readonly before: boolean;
      readonly after: boolean;
    }
  | {
      readonly field: "repliesOpen" | "repliesCollapsed";
      readonly before: boolean | null;
      readonly after: boolean | null;
    }
  | {
      readonly field: "slowMode";
      /** Milliseconds between posts; null for off. */
      readonly before: number | null;
      readonly after: number | null;
    };

/**
 * What a wave settings change does, from 6529 Network data: "changes", the
 * settings its new document changes; "stale", the request doesn't match the
 * wave (it isn't open, or its version or groups differ from the ones
 * signed); "other", a change this page can't show in full (a document that
 * isn't a wave's as the website writes it, a change to anything besides
 * those settings, a change that would look the same before and after, or
 * no change); "unavailable", no answer, or a document that doesn't match
 * its CID.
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

type DocumentRead =
  | { readonly kind: "doc"; readonly doc: Json }
  | { readonly kind: "other" | "unavailable" };

/** A document's bytes by its CID, or null without an answer. */
async function fetchDocument(
  base: string,
  cid: string,
  signal: AbortSignal
): Promise<Uint8Array | null> {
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
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

/**
 * A wave document by its CID: "unavailable" without an answer or when the
 * bytes don't hash to the CID; "other" unless it is a wave's document in
 * the canonical form the website writes (canonical JSON and a newline, as
 * the writer's own check requires), so two forms of one document can't
 * pass as one.
 */
async function readWaveDocument(
  cid: string,
  signal: AbortSignal
): Promise<DocumentRead> {
  const base = getChainGatewayUrl();
  if (base === null || !RAW_SHA256_CID.test(cid) || signal.aborted) {
    return { kind: "unavailable" };
  }
  const bytes = await fetchDocument(base, cid, signal);
  if (bytes === null || `0x01551220${sha256(bytes).slice(2)}` !== cid) {
    return { kind: "unavailable" };
  }
  try {
    // ignoreBOM keeps a byte-order mark in the text, so the canonical
    // check below refuses it (the writer never writes one).
    const source = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    const doc: unknown = JSON.parse(source);
    if (
      !isRecord(doc) ||
      doc["kind"] !== "wave" ||
      doc["v"] !== 1 ||
      `${canonicalJson(doc)}\n` !== source
    ) {
      return { kind: "other" };
    }
    return { kind: "doc", doc };
  } catch {
    return { kind: "other" };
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

/** The longest name the website writes (6529.io's limit). */
const MAX_NAME = 250;

/** The settings a wave document holds, as the website writes them. */
interface WaveSettings {
  readonly name: string;
  readonly adminDropDeletion: boolean | undefined;
  readonly linksDisabled: boolean | undefined;
  readonly slowMode: number | null | undefined;
  readonly repliesOpen: boolean | undefined;
  readonly repliesCollapsed: boolean | undefined;
}

/** Absent or a boolean; anything else is not a setting the website writes. */
const isOptionalFlag = (value: unknown): value is boolean | undefined =>
  value === undefined || typeof value === "boolean";

const isSlowMode = (value: unknown): value is number | null | undefined =>
  value === undefined ||
  value === null ||
  (typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= SLOW_MODE_MIN_MS);

/**
 * A wave document's settings, read as strictly as the website writes them:
 * the name a string of 1 to 250 characters; each flag absent or a boolean;
 * slow mode absent, null or a whole number of ms from 6529.io's floor
 * (1000); `chat` and
 * `chat.replies` absent or objects. Null when any is otherwise, so a value
 * 6529.io could read one way and this page another is never shown.
 */
function settingsOf(doc: Json): WaveSettings | null {
  const name = doc["name"];
  const chat = doc["chat"];
  if (
    typeof name !== "string" ||
    name.trim() === "" ||
    name.length > MAX_NAME ||
    (chat !== undefined && !isRecord(chat))
  ) {
    return null;
  }
  const replies = chat?.["replies"];
  if (replies !== undefined && !isRecord(replies)) return null;
  const adminDropDeletion = doc["admin_drop_deletion_enabled"];
  const linksDisabled = chat?.["links_disabled"];
  const slowMode = chat?.["slow_mode_cooldown_ms"];
  const repliesOpen = replies?.["open"];
  const repliesCollapsed = replies?.["collapsed"];
  if (
    !isOptionalFlag(adminDropDeletion) ||
    !isOptionalFlag(linksDisabled) ||
    !isSlowMode(slowMode) ||
    !isOptionalFlag(repliesOpen) ||
    !isOptionalFlag(repliesCollapsed)
  ) {
    return null;
  }
  return {
    name,
    adminDropDeletion,
    linksDisabled,
    slowMode,
    repliesOpen,
    repliesCollapsed,
  };
}

/**
 * A document without the settings the website changes there; a chat or its
 * replies left empty compares as absent, as 6529.io reads them alike.
 */
function withoutSettings(doc: Json): Json {
  const {
    name: _name,
    admin_drop_deletion_enabled: _admin,
    chat: docChat,
    ...rest
  } = doc;
  if (docChat === undefined) return rest;
  // settingsOf refuses a chat that isn't an object first; a guard only.
  if (!isRecord(docChat)) return { ...rest, chat: docChat };
  const {
    links_disabled: _links,
    slow_mode_cooldown_ms: _slow,
    replies,
    ...otherChat
  } = docChat;
  let chat: Json = otherChat;
  if (isRecord(replies)) {
    const { open: _open, collapsed: _collapsed, ...otherReplies } = replies;
    // A `replies` holding only the two settings compares as none at all, so
    // adding a reply setting to a document without one reads as that change.
    if (Object.keys(otherReplies).length > 0) {
      chat = { ...otherChat, replies: otherReplies };
    }
  }
  // Likewise a `chat` holding only settings compares as none at all, so
  // adding a chat setting to a document without `chat` reads as that change.
  return Object.keys(chat).length === 0 ? rest : { ...rest, chat };
}

/**
 * A name as the page shows it: hidden characters removed (emoji keep their
 * joiners and presentation selectors), runs of spaces (no-break spaces too)
 * read as one, never cut.
 */
const shownName = (value: string): string =>
  value.replace(HIDDEN, "").replace(/\s+/gu, " ").trim();

/**
 * A name as the page compares it: every invisible character removed too,
 * so a rename that only adds or drops one reads as no change.
 */
const comparedName = (value: string): string =>
  shownName(value.replace(INVISIBLE, ""));

/**
 * The settings a new document changes, in the page's order, or null when
 * one changes in a way the page would show as no change (hidden characters
 * in a name, or a key that appears or disappears with the same meaning on
 * 6529.io): such a change is refused, not shown. 6529.io reads an absent
 * flag as off and an absent or null slow mode as off, and keeps its own
 * reply settings when the document has none.
 */
function settingChanges(
  before: WaveSettings,
  after: WaveSettings
): WaveSettingChange[] | null {
  const changes: WaveSettingChange[] = [];
  // Set inside `add`: a change that would look the same before and after.
  const unshowable: unknown[] = [];
  const add = <T>(
    raw: readonly [unknown, unknown],
    shown: readonly [T, T],
    change: (from: T, to: T) => WaveSettingChange,
    compared: readonly [T, T] = shown
  ) => {
    if (raw[0] === raw[1]) return;
    if (compared[0] === compared[1]) {
      unshowable.push(raw[1]);
      return;
    }
    changes.push(change(shown[0], shown[1]));
  };
  add(
    [before.name, after.name],
    [shownName(before.name), shownName(after.name)],
    (from, to) => ({ field: "name", before: from, after: to }),
    [comparedName(before.name), comparedName(after.name)]
  );
  for (const field of ["adminDropDeletion", "linksDisabled"] as const) {
    add(
      [before[field], after[field]],
      [before[field] === true, after[field] === true],
      (from, to) => ({ field, before: from, after: to })
    );
  }
  for (const field of ["repliesOpen", "repliesCollapsed"] as const) {
    add(
      [before[field], after[field]],
      [before[field] ?? null, after[field] ?? null],
      (from, to) => ({ field, before: from, after: to })
    );
  }
  add(
    [before.slowMode, after.slowMode],
    [before.slowMode ?? null, after.slowMode ?? null],
    (from, to) => ({ field: "slowMode", before: from, after: to })
  );
  return unshowable.length > 0 ? null : changes;
}

/**
 * Checks the current open wave. A post group change requires separate
 * approval checks at the head and at finality, with the document unchanged.
 * A document edit keeps all three group references and uses a new document (checked against
 * its CID, as is the current one, and canonical) that differs from the
 * current one only in the settings the website changes there (name, links,
 * slow mode, replies, admin post deletion), each of the type the website
 * writes, which it lists.
 */
export async function readWavePolicyChange(
  signed: WavePolicySigned,
  signal: AbortSignal,
  actor?: ChatSigner
): Promise<WavePolicyCheck> {
  const wave = await gatewayRecord("waves", signed.waveId, signal);
  if (wave === null) return { kind: "unavailable" };
  if (
    wave["status"] !== "open" ||
    wave["version"] !== signed.expectedVersion ||
    !sameRef(wave["readGroup"], signed.readGroup) ||
    !sameRef(wave["adminGroup"], signed.adminGroup)
  ) {
    return { kind: "stale" };
  }
  if (!sameRef(wave["postGroup"], signed.postGroup)) {
    const old = wave["postGroup"];
    if (
      !actor ||
      !isRecord(old) ||
      typeof old["groupId"] !== "string" ||
      old["version"] !== 0 ||
      wave["metadataCid"] !== signed.metadataCid ||
      signed.postGroup.groupId !== signed.adminGroup.groupId
    ) {
      return { kind: "stale" };
    }
    const doc = await readWaveDocument(signed.metadataCid, signal);
    if (doc.kind !== "doc") return { kind: doc.kind };
    const chat = doc.doc["chat"];
    if (
      !isRecord(chat) ||
      chat["enabled"] !== true ||
      settingsOf(doc.doc) === null
    ) {
      return { kind: "other" };
    }
    const change = await readAdminChat(signed, actor, old["groupId"], signal);
    if (change === "unavailable") return { kind: "unavailable" };
    return change === null
      ? { kind: "stale" }
      : { kind: "changes", changes: [change] };
  }
  const currentCid = text(wave["metadataCid"])?.toLowerCase() ?? "";
  if (!RAW_SHA256_CID.test(currentCid)) return { kind: "other" };
  const [before, after] = await Promise.all([
    readWaveDocument(currentCid, signal),
    readWaveDocument(signed.metadataCid, signal),
  ]);
  if (before.kind === "unavailable" || after.kind === "unavailable") {
    return { kind: "unavailable" };
  }
  if (before.kind !== "doc" || after.kind !== "doc") return { kind: "other" };
  const beforeSettings = settingsOf(before.doc);
  const afterSettings = settingsOf(after.doc);
  if (
    beforeSettings === null ||
    afterSettings === null ||
    canonicalJson(withoutSettings(before.doc)) !==
      canonicalJson(withoutSettings(after.doc))
  ) {
    return { kind: "other" };
  }
  // A new name with bidirectional controls can read unlike its characters.
  if (
    afterSettings.name !== beforeSettings.name &&
    BIDI_CONTROLS.test(afterSettings.name)
  ) {
    return { kind: "other" };
  }
  const changes = settingChanges(beforeSettings, afterSettings);
  return changes === null || changes.length === 0
    ? { kind: "other" }
    : { kind: "changes", changes };
}
