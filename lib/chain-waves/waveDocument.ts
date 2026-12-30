import type { Hex } from "viem";
import { SLOW_MODE_MIN_MS } from "@/helpers/waves/slow-mode.helpers";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { WaveSettingsRefusal } from "./settingsRefusal";
import { docBytes, docCid } from "./docs";

/**
 * A wave's document on the 6529 Network (P40 5.2 docClass 3), named by the
 * wave's metadataCid: canonical JSON and a newline, `kind` "wave", `v` 1, as
 * the waves import writes it and 6529.io's mirror reads it (name, picture,
 * description, chat settings, admin post deletion). A settings change is a
 * new document with only the edited fields changed; every other field,
 * known here or not, is kept as it is.
 */

type WaveDocument = Readonly<Record<string, unknown>>;

/** The document fields a settings editor changes; absent ones stay. */
export interface WaveDocumentEdit {
  /** The wave's name: 1 to 250 characters, as 6529.io takes it. */
  readonly name?: string | undefined;
  readonly adminDropDeletionEnabled?: boolean | undefined;
  readonly linksDisabled?: boolean | undefined;
  /** null turns slow mode off. */
  readonly slowModeCooldownMs?: number | null | undefined;
  readonly repliesOpen?: boolean | undefined;
  readonly repliesCollapsed?: boolean | undefined;
}

const NOT_A_WAVE_DOCUMENT =
  "This wave's document on the 6529 Network isn't one this site can change.";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((byte, index) => byte === b[index]);

/**
 * The wave's document from bytes read for `cid`. The bytes must hash to the
 * CID, so the gateway that served them can't change what is edited; the
 * document must be a wave's, and canonical, so re-writing it changes only
 * what an edit changes.
 */
export function readWaveDocument(bytes: Uint8Array, cid: Hex): WaveDocument {
  if (docCid(bytes).toLowerCase() !== cid.toLowerCase()) {
    throw new ChainOperationError(
      "draft_mismatch",
      "The 6529 Network gateway sent a wave document that doesn't match the wave. Nothing was signed."
    );
  }
  let doc: unknown;
  try {
    doc = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new WaveSettingsRefusal("notWaveDocument", NOT_A_WAVE_DOCUMENT);
  }
  if (
    !isRecord(doc) ||
    doc["kind"] !== "wave" ||
    doc["v"] !== 1 ||
    typeof doc["name"] !== "string" ||
    !sameBytes(docBytes(doc), bytes)
  ) {
    throw new WaveSettingsRefusal("notWaveDocument", NOT_A_WAVE_DOCUMENT);
  }
  return doc;
}

/** Slow mode as 6529.io takes it: off, or a whole number of ms from 1000. */
function checkedSlowMode(value: number | null): number | null {
  if (
    value !== null &&
    (!Number.isSafeInteger(value) || value < SLOW_MODE_MIN_MS)
  ) {
    throw new WaveSettingsRefusal(
      "slowMode",
      "That slow mode isn't one this site can set."
    );
  }
  return value;
}

const NAME_MIN = 1;
const NAME_MAX = 250;

function checkedName(value: string): string {
  if (value.trim() === "" || value.length > NAME_MAX) {
    throw new WaveSettingsRefusal(
      "nameLength",
      `A wave's name has ${NAME_MIN} to ${NAME_MAX} characters.`,
      { min: String(NAME_MIN), max: String(NAME_MAX) }
    );
  }
  return value;
}

/** `record` with `key` set to `value`, or without `key` when value is null. */
function withField(
  record: Readonly<Record<string, unknown>>,
  key: string,
  value: unknown
): Readonly<Record<string, unknown>> {
  const { [key]: _dropped, ...rest } = record;
  return value === null ? rest : { ...rest, [key]: value };
}

/**
 * The document with `edit` applied, or null when the edit changes nothing.
 * Chat fields go under `chat` (replies under `chat.replies`), the name and
 * the admin post deletion flag at the top, as 6529.io's mirror reads them.
 */
export function editWaveDocument(
  doc: WaveDocument,
  edit: WaveDocumentEdit
): WaveDocument | null {
  let next: Readonly<Record<string, unknown>> = doc;
  if (edit.name !== undefined) {
    next = withField(next, "name", checkedName(edit.name));
  }
  if (edit.adminDropDeletionEnabled !== undefined) {
    next = withField(
      next,
      "admin_drop_deletion_enabled",
      edit.adminDropDeletionEnabled
    );
  }
  const chatEdited =
    edit.linksDisabled !== undefined ||
    edit.slowModeCooldownMs !== undefined ||
    edit.repliesOpen !== undefined ||
    edit.repliesCollapsed !== undefined;
  const docChat = next["chat"];
  const hadChat = isRecord(docChat);
  let chat = hadChat ? docChat : {};
  if (edit.linksDisabled !== undefined) {
    chat = withField(chat, "links_disabled", edit.linksDisabled);
  }
  if (edit.slowModeCooldownMs !== undefined) {
    const slowMode = checkedSlowMode(edit.slowModeCooldownMs);
    // A slow mode already null reads as off on 6529.io: off keeps it.
    if (slowMode !== null || chat["slow_mode_cooldown_ms"] !== null) {
      chat = withField(chat, "slow_mode_cooldown_ms", slowMode);
    }
  }
  if (edit.repliesOpen !== undefined || edit.repliesCollapsed !== undefined) {
    let replies = isRecord(chat["replies"]) ? chat["replies"] : {};
    if (edit.repliesOpen !== undefined) {
      replies = withField(replies, "open", edit.repliesOpen);
    }
    if (edit.repliesCollapsed !== undefined) {
      replies = withField(replies, "collapsed", edit.repliesCollapsed);
    }
    chat = withField(chat, "replies", replies);
  }
  // A document whose chat isn't an object (none, null or a list) gets one
  // only when the edit leaves a setting in it: slow mode turned off there
  // would add an empty chat, which 6529.io reads as none, and still ask
  // for a signature.
  if (chatEdited && (hadChat || Object.keys(chat).length > 0)) {
    next = withField(next, "chat", chat);
  }
  return sameBytes(docBytes(next), docBytes(doc)) ? null : next;
}
