import { utf8Decode, utf8Encode } from "../bytes";
import { validActivityTime } from "../history-order";
import {
  isConversationPin,
  isConversationPinRank,
  mergeConversationPins,
  mergeConversationPinRanks,
  type ConversationPin,
  type ConversationPinRank,
  type PinRankVersions,
} from "../conversation-pins";
import {
  isPollRoster,
  isValidPollBallot,
  parsePollDefinition,
  type PayloadAttachment,
} from "../payload";
import type { StoredMessage, StoredNotice } from "../records";
import type { GroupMetadata } from "../wasm-types";
import { BackupError } from "./errors";

/**
 * Plaintext layout of a backup segment (the JSON inside one chunk, history
 * backup v2; the chunk header with its hash-chain link is in crypto.ts).
 * Only what is needed to display past history: conversation metadata and
 * member list, messages with their display fields, attachment references
 * with their keys, report evidence (body + signature), and inbox state.
 * MLS state, ratchets and the device's keys stay on the device.
 */

interface BackupMember {
  deviceKey: string;
  profileId: string | null;
  leaf: number;
  identity: string;
}

export interface BackupGroupRecord {
  lastActivityAt?: number;
  g: string;
  metadata: GroupMetadata;
  members: BackupMember[];
  epoch: number;
  epochFp: string;
  createdAt: number;
  joinedAt: number;
  updatedAt: number;
}

export type BackupMessageRecord = Omit<StoredMessage, "pending">;

/**
 * A read position (D175, design P60 §5): a chat handle and the highest log
 * seq read in it, so a restored device starts from what was read.
 */
export type BackupReadRecord = [g: string, seq: number];

export interface BackupSegment {
  v: 2;
  at: number;
  groups: BackupGroupRecord[];
  messages: BackupMessageRecord[];
  /** Added after v2 shipped; older decoders ignore the key. */
  reads?: BackupReadRecord[];
  pins?: ConversationPin[];
  pinRanks?: ConversationPinRank[];
}

/** What the engine hands to the backup module (copies, never live state). */
export interface BackupHistory {
  groups: BackupGroupRecord[];
  messages: BackupMessageRecord[];
  /** Read positions by chat handle (absent: none known). */
  reads?: Record<string, number>;
  /** Latest pin or unpin per thread. */
  pins?: ConversationPin[];
  /** Latest placement per pinned thread. */
  pinRanks?: ConversationPinRank[];
}

export const messageKey = (g: string, id: string): string => `${g}|${id}`;

/** 53-bit string hash (cyrb53): detects records changed since last backup. */
export function fingerprint(value: unknown): string {
  const text = JSON.stringify(value);
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  // Hashes UTF-16 code units on purpose: it only has to be deterministic
  // for the same JSON string, and code units cover every character.
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export interface EncodedSegment {
  json: Uint8Array;
  groups: BackupGroupRecord[];
  messages: BackupMessageRecord[];
  reads: BackupReadRecord[];
  pins: ConversationPin[];
  pinRanks: ConversationPinRank[];
}

/** Greedy packing of records into segments of at most `maxBytes` JSON. */
export function packSegments(
  history: BackupHistory,
  maxBytes: number,
  at: number
): EncodedSegment[] {
  const out: EncodedSegment[] = [];
  let groups: BackupGroupRecord[] = [];
  let messages: BackupMessageRecord[] = [];
  let reads: BackupReadRecord[] = [];
  let pins: ConversationPin[] = [];
  let pinRanks: ConversationPinRank[] = [];
  // Reserve enough overhead for a segment containing every record type.
  const base = utf8Encode(
    JSON.stringify({
      v: 2,
      at,
      groups: [],
      messages: [],
      reads: [],
      pins: [],
      pinRanks: [],
    })
  ).length;
  let size = base;

  const flush = () => {
    if (
      groups.length +
        messages.length +
        reads.length +
        pins.length +
        pinRanks.length ===
      0
    ) {
      return;
    }
    const segment: BackupSegment = {
      v: 2,
      at,
      groups,
      messages,
      ...(reads.length > 0 ? { reads } : {}),
      ...(pins.length > 0 ? { pins } : {}),
      ...(pinRanks.length > 0 ? { pinRanks } : {}),
    };
    out.push({
      json: utf8Encode(JSON.stringify(segment)),
      groups,
      messages,
      reads,
      pins,
      pinRanks,
    });
    groups = [];
    messages = [];
    reads = [];
    pins = [];
    pinRanks = [];
    size = base;
  };

  const add = (bytes: number, push: () => void) => {
    if (base + bytes > maxBytes) {
      throw new BackupError("E2EE_BACKUP_SEGMENT_TOO_LARGE");
    }
    if (size + bytes + 1 > maxBytes) {
      flush();
    }
    push();
    size += bytes + 1;
  };

  for (const group of history.groups) {
    add(utf8Encode(JSON.stringify(group)).length, () => groups.push(group));
  }
  for (const message of history.messages) {
    add(utf8Encode(JSON.stringify(message)).length, () =>
      messages.push(message)
    );
  }
  for (const read of Object.entries(history.reads ?? {})) {
    add(utf8Encode(JSON.stringify(read)).length, () => reads.push(read));
  }
  for (const pin of history.pins ?? []) {
    add(utf8Encode(JSON.stringify(pin)).length, () => pins.push(pin));
  }
  for (const rank of history.pinRanks ?? []) {
    add(utf8Encode(JSON.stringify(rank)).length, () => pinRanks.push(rank));
  }
  flush();
  return out;
}

// -- validation -------------------------------------------------------------

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isString);
const isNullable = <T>(
  value: unknown,
  check: (v: unknown) => v is T
): value is T | null => value === null || check(value);

function isMetadata(value: unknown): value is GroupMetadata {
  return (
    isObject(value) &&
    value["v"] === 1 &&
    isString(value["g"]) &&
    (value["kind"] === "dm" || value["kind"] === "group") &&
    isNullable(value["name"], isString) &&
    isStringArray(value["admins"]) &&
    isString(value["created_by"])
  );
}

function isMember(value: unknown): value is BackupMember {
  return (
    isObject(value) &&
    isString(value["deviceKey"]) &&
    isNullable(value["profileId"], isString) &&
    isNumber(value["leaf"]) &&
    isString(value["identity"])
  );
}

function isGroupRecord(value: unknown): value is BackupGroupRecord {
  return (
    isObject(value) &&
    isString(value["g"]) &&
    isMetadata(value["metadata"]) &&
    value["metadata"].g.toLowerCase() === value["g"].toLowerCase() &&
    Array.isArray(value["members"]) &&
    value["members"].every(isMember) &&
    isNumber(value["epoch"]) &&
    isString(value["epochFp"]) &&
    isNumber(value["createdAt"]) &&
    isNumber(value["joinedAt"]) &&
    (value["lastActivityAt"] === undefined ||
      isNumber(value["lastActivityAt"])) &&
    isNumber(value["updatedAt"])
  );
}

function isAttachment(value: unknown): value is PayloadAttachment {
  return (
    isObject(value) &&
    isString(value["blob"]) &&
    isString(value["k"]) &&
    isString(value["n"]) &&
    isNumber(value["chunks"]) &&
    isString(value["mime"]) &&
    isNumber(value["size"]) &&
    isString(value["name"])
  );
}

function isNotice(value: unknown): value is StoredNotice {
  return (
    isObject(value) &&
    isString(value["type"]) &&
    isNullable(value["actorProfileId"], isString) &&
    isStringArray(value["targetProfileIds"])
  );
}

function isReactions(value: unknown): value is Record<string, string[]> {
  return isObject(value) && Object.values(value).every(isStringArray);
}

function isMessageCore(value: Json): boolean {
  return (
    isString(value["id"]) &&
    isString(value["g"]) &&
    isNumber(value["seq"]) &&
    (value["kind"] === "message" || value["kind"] === "notice") &&
    isNullable(value["senderProfileId"], isString) &&
    isNullable(value["senderDeviceKey"], isString) &&
    isNumber(value["ts"]) &&
    isNumber(value["serverTs"]) &&
    isString(value["text"]) &&
    isStringArray(value["mentions"]) &&
    isNullable(value["reply"], isString)
  );
}

function isPollRecord(value: unknown): boolean {
  if (!isObject(value)) return false;
  const definition = parsePollDefinition(value);
  return (
    definition !== null &&
    typeof value["closed"] === "boolean" &&
    isPollRoster(value["eligibleDeviceKeys"]) &&
    isObject(value["ballots"]) &&
    Object.values(value["ballots"]).every(
      (ballot) =>
        isObject(ballot) &&
        isNumber(ballot["seq"]) &&
        Number.isSafeInteger(ballot["seq"]) &&
        ballot["seq"] > 0 &&
        isValidPollBallot(definition, ballot["options"])
    )
  );
}

function isMessageRecord(value: unknown): value is BackupMessageRecord {
  return (
    isObject(value) &&
    isMessageCore(value) &&
    Array.isArray(value["attachments"]) &&
    value["attachments"].every(isAttachment) &&
    isNullable(value["editedAt"], isNumber) &&
    typeof value["deleted"] === "boolean" &&
    isReactions(value["reactions"]) &&
    typeof value["sigOk"] === "boolean" &&
    typeof value["undecryptable"] === "boolean" &&
    (value["notice"] === undefined || isNotice(value["notice"])) &&
    (value["poll"] === undefined || isPollRecord(value["poll"])) &&
    (value["pollVoteIds"] === undefined ||
      (isObject(value["pollVoteIds"]) &&
        Object.values(value["pollVoteIds"]).every(isString))) &&
    (value["pollVoteHistory"] === undefined ||
      (isObject(value["pollVoteHistory"]) &&
        Object.values(value["pollVoteHistory"]).every(isStringArray))) &&
    isNullable(value["epoch"], isNumber) &&
    isNullable(value["body"], isString) &&
    isNullable(value["sig"], isString)
  );
}

const GROUP_HANDLE = /^0x[0-9a-f]{64}$/u;

function isReadRecord(value: unknown): value is BackupReadRecord {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    isString(value[0]) &&
    GROUP_HANDLE.test(value[0].toLowerCase()) &&
    Number.isSafeInteger(value[1]) &&
    (value[1] as number) >= 0
  );
}

/** Parses one decrypted segment; malformed records are dropped. */
export function decodeSegment(json: Uint8Array): BackupSegment {
  let parsed: unknown;
  try {
    parsed = JSON.parse(utf8Decode(json));
  } catch {
    throw new BackupError("E2EE_BACKUP_CORRUPT");
  }
  if (
    !isObject(parsed) ||
    parsed["v"] !== 2 ||
    !Array.isArray(parsed["groups"]) ||
    !Array.isArray(parsed["messages"])
  ) {
    throw new BackupError("E2EE_BACKUP_CORRUPT");
  }
  const reads = Array.isArray(parsed["reads"])
    ? parsed["reads"].filter(isReadRecord)
    : [];
  const pins = Array.isArray(parsed["pins"])
    ? parsed["pins"].filter(isConversationPin)
    : [];
  const pinRanks = Array.isArray(parsed["pinRanks"])
    ? parsed["pinRanks"].filter(isConversationPinRank)
    : [];
  return {
    v: 2,
    at: isNumber(parsed["at"]) ? parsed["at"] : 0,
    groups: parsed["groups"].filter(isGroupRecord),
    messages: parsed["messages"].filter(isMessageRecord),
    ...(reads.length > 0 ? { reads } : {}),
    ...(pins.length > 0 ? { pins } : {}),
    ...(pinRanks.length > 0 ? { pinRanks } : {}),
  };
}

/**
 * Later segments win: a record seen again is a newer version of it. The
 * order is the verified hash-chain order (chain.ts), so the server cannot
 * reorder, replay or drop segments to bring back an older version. Read
 * positions and inbox activity only move forward, so the highest per
 * chat wins, whichever device wrote it (P60 §3).
 */
export function mergeSegments(
  segments: readonly BackupSegment[]
): BackupHistory {
  const groups = new Map<string, BackupGroupRecord>();
  const messages = new Map<string, BackupMessageRecord>();
  const reads: Record<string, number> = {};
  let pins: Readonly<Record<string, ConversationPin>> = {};
  let pinRanks: PinRankVersions = {};
  for (const segment of segments) {
    for (const { lastActivityAt, ...group } of segment.groups) {
      const key = group.g.toLowerCase();
      const at = Math.max(
        groups.get(key)?.lastActivityAt ?? 0,
        validActivityTime(lastActivityAt)
      );
      groups.set(key, at ? { ...group, lastActivityAt: at } : group);
    }
    for (const message of segment.messages) {
      messages.set(messageKey(message.g.toLowerCase(), message.id), message);
    }
    for (const [g, seq] of segment.reads ?? []) {
      const key = g.toLowerCase();
      reads[key] = Math.max(reads[key] ?? 0, seq);
    }
    pins = mergeConversationPins(pins, segment.pins ?? []);
    pinRanks = mergeConversationPinRanks(pinRanks, segment.pinRanks ?? []);
  }
  const pinVersions = Object.values(pins);
  const rankVersions = Object.values(pinRanks);
  return {
    groups: [...groups.values()],
    messages: [...messages.values()],
    ...(Object.keys(reads).length > 0 ? { reads } : {}),
    ...(pinVersions.length > 0 ? { pins: pinVersions } : {}),
    ...(rankVersions.length > 0 ? { pinRanks: rankVersions } : {}),
  };
}
