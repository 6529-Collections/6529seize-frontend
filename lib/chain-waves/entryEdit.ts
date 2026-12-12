import type { Hex } from "viem";
import type { ApiCreateDropMedia } from "@/generated/models/ApiCreateDropMedia";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropAttachmentReference } from "@/generated/models/ApiDropAttachmentReference";
import { isTakingEntries } from "./entryGateway";
import { SUBMISSION_EDIT_ON_CHAIN } from "./entryEditRelease";
import type { EntryFields } from "./entryManifest";
import type { ChainDecision, ChainEntry } from "./gateway";

/**
 * Editing an entry on the 6529 Network (P61 "Submission edits: rule version
 * 17"): who may, and until when. An edit is a withdrawal and a new entry in
 * one step: the new entry takes the old one's place, starts with no votes,
 * and keeps its first submission time, from which the window counts.
 */

/** The first rule version that takes SUBMISSION_EDIT; earlier ones refuse it. */
export const SUBMISSION_EDIT_RULE_VERSION = 17;

/**
 * Whether the chain at `ruleVersion` takes SUBMISSION_EDIT: its validator
 * release runs it (SUBMISSION_EDIT_ON_CHAIN), and the rule version is
 * SUBMISSION_EDIT_RULE_VERSION or later. False while the version is unknown.
 */
export const chainTakesEdits = (ruleVersion: number | null): boolean =>
  SUBMISSION_EDIT_ON_CHAIN &&
  ruleVersion !== null &&
  ruleVersion >= SUBMISSION_EDIT_RULE_VERSION;

/**
 * EDIT_WINDOW_MS, a rule constant: 15 minutes of block time from the
 * entry's first submission (`createdMs`). An edit at createdMs + 899,999 is
 * taken; one at createdMs + 900,000 is refused.
 */
export const EDIT_WINDOW_MS = 900_000;

const MINUTE_MS = 60_000;

/** When the edit window closes (exclusive), or null without a first time. */
export function editWindowEnd(
  createdMs: number | null | undefined
): number | null {
  return typeof createdMs === "number" &&
    Number.isSafeInteger(createdMs) &&
    createdMs > 0
    ? createdMs + EDIT_WINDOW_MS
    : null;
}

/** Whether `nowMs` is still inside the entry's edit window. */
export function isEditWindowOpen(
  createdMs: number | null | undefined,
  nowMs: number
): boolean {
  const end = editWindowEnd(createdMs);
  return end !== null && nowMs < end;
}

/** Whole minutes left in the window, rounded up; 0 once it has closed. */
export function editMinutesLeft(
  createdMs: number | null | undefined,
  nowMs: number
): number {
  const end = editWindowEnd(createdMs);
  return end === null || nowMs >= end
    ? 0
    : Math.ceil((end - nowMs) / MINUTE_MS);
}

/**
 * The latest expiresAt an edit may carry: the window's end, so an edit that
 * comes too late is never taken into a block, rather than taken, refused
 * and charged. Before it, the node's own validity applies.
 */
export const editExpiresAt = (
  createdMs: number | null | undefined
): number | null => editWindowEnd(createdMs);

const lower = (value: string): string => value.toLowerCase();

/**
 * How close to a counted decision's result time no edit is offered or
 * signed: the page's read of the decision can be a few seconds old and its
 * clock a little off, and from that time on the chain refuses an edit
 * (RESULT_PENDING) and still takes its fee.
 */
export const RESULT_MARGIN_MS = 60_000;

/**
 * When the decision next counts its result (ms): a ranked decision with a
 * first result counts one (chain-exec `decisions::counted`). Null for one
 * that counts none, or when the gateway gave no time.
 */
export function resultDueAt(decision: ChainDecision): number | null {
  const first = decision.config["firstResult"];
  const counted =
    decision.kind === "rank" &&
    (typeof first === "string" || typeof first === "number") &&
    String(first) !== "0";
  const next = decision.nextResultTime;
  return counted && typeof next === "number" && next > 0 ? next : null;
}

/** Whether the decision counts its result within the margin of `nowMs`. */
export const isResultDueSoon = (
  decision: ChainDecision,
  nowMs: number
): boolean => {
  const dueAt = resultDueAt(decision);
  return dueAt !== null && nowMs >= dueAt - RESULT_MARGIN_MS;
};

/** What the Edit action reads before it shows. */
export interface EntryEditGate {
  /** The chain's rule version, or null while it is unknown. */
  readonly ruleVersion: number | null;
  /** The signed-in identity's principal on the chain, or null. */
  readonly viewer: Hex | null;
  readonly entry: ChainEntry | null;
  readonly decision: ChainDecision | null;
  readonly nowMs: number;
}

/**
 * The chain's name for why the signed-in identity may not edit the entry
 * now, in the order SUBMISSION_EDIT's handler checks, or null when it may:
 * once the chain takes edits (`chainTakesEdits`), its own ACTIVE entry, in
 * a PUBLISHED decision that isn't counting a result, nor about to
 * (RESULT_MARGIN_MS), and is taking entries, NATIVE and inside its window.
 * What the page couldn't read counts as a refusal. The submit group
 * (check 9) takes a read of its own: the Edit action reads it beside this,
 * and the writer again.
 */
export function editRefusalOf({
  ruleVersion,
  viewer,
  entry,
  decision,
  nowMs,
}: EntryEditGate): string | null {
  if (!chainTakesEdits(ruleVersion)) {
    return "UNKNOWN_VERSION";
  }
  if (
    entry === null ||
    decision === null ||
    lower(entry.decisionId) !== lower(decision.decisionId)
  ) {
    return "NOT_FOUND";
  }
  if (viewer === null || lower(entry.author) !== lower(viewer)) {
    return "NOT_AUTHORIZED_FOR_OBJECT";
  }
  if (entry.status !== "active") {
    return "ENTRY_NOT_ACTIVE";
  }
  if (decision.status !== "published") {
    return "DECISION_NOT_OPEN";
  }
  if (decision.due || isResultDueSoon(decision, nowMs)) {
    return "RESULT_PENDING";
  }
  if (!isTakingEntries(decision, nowMs)) {
    return "PARTICIPATION_CLOSED";
  }
  // An imported entry's first submission is days before rule version 17.
  if (entry.origin !== "native" || !isEditWindowOpen(entry.createdMs, nowMs)) {
    return "EDIT_WINDOW_CLOSED";
  }
  return null;
}

/** Whether the signed-in identity may edit the entry now (editRefusalOf). */
export const canEditEntry = (gate: EntryEditGate): boolean =>
  editRefusalOf(gate) === null;

/** What an edit keeps of one part when the author picks no new file. */
interface KeptEntryPart {
  readonly media: readonly ApiCreateDropMedia[];
  readonly attachments: readonly ApiDropAttachmentReference[];
}

/** A stored part's attached files, as a request names them. */
function attachedFilesOf(part: unknown): ApiDropAttachmentReference[] {
  const files =
    typeof part === "object" && part !== null
      ? (part as Readonly<Record<string, unknown>>)["attachments"]
      : undefined;
  if (!Array.isArray(files)) {
    return [];
  }
  return files.flatMap((file: unknown) => {
    const id =
      typeof file === "object" && file !== null
        ? (file as Readonly<Record<string, unknown>>)["attachment_id"]
        : undefined;
    return typeof id === "string" && id !== "" ? [{ attachment_id: id }] : [];
  });
}

/**
 * The entry's media and attachments, part by part, as a request names
 * them. The media are the drop's. The attached files are the latest
 * version's own, from its stored content (`latest`): 6529.io lists none
 * for an entry on the 6529 Network. Files of a part the drop doesn't have
 * go with its last part.
 */
export function keptEntryParts(
  drop: ApiDrop,
  latest: EntryFields
): readonly KeptEntryPart[] {
  const stored = latest["parts"];
  const files = Array.isArray(stored) ? stored.map(attachedFilesOf) : [];
  const kept = drop.parts.map((part, index) => ({
    media: part.media.map((media) => ({
      url: media.url,
      mime_type: media.mime_type,
      ...(media.media_upload_id
        ? { media_upload_id: media.media_upload_id }
        : {}),
    })),
    attachments: files[index] ?? [],
  }));
  const extra = files.slice(kept.length).flat();
  const last = kept.at(-1);
  if (last !== undefined && extra.length > 0) {
    kept[kept.length - 1] = {
      ...last,
      attachments: [...last.attachments, ...extra],
    };
  }
  return kept;
}

/**
 * The edit's request with the entry's media kept: each part's media and
 * attachments go back into the part of the same place, ahead of anything
 * new; a part the edit no longer has gives them to the last part, after
 * those of the parts before it, so they keep the entry's order. So an
 * edit of the words alone leaves the media as they stand.
 */
export function withKeptMedia(
  request: ApiCreateDropRequest,
  kept: readonly KeptEntryPart[]
): ApiCreateDropRequest {
  const parts = request.parts.map((part) => ({ ...part }));
  // How many kept media and attachments each part has taken so far.
  const placed = new Map<number, { media: number; attachments: number }>();
  kept.forEach((part, index) => {
    if (part.media.length === 0 && part.attachments.length === 0) {
      return;
    }
    if (parts.length === 0) {
      parts.push({ content: null, media: [] });
    }
    const at = Math.min(index, parts.length - 1);
    const target = parts[at];
    if (target === undefined) {
      return;
    }
    const before = placed.get(at) ?? { media: 0, attachments: 0 };
    const files = target.attachments ?? [];
    parts[at] = {
      ...target,
      media: [
        ...target.media.slice(0, before.media),
        ...part.media,
        ...target.media.slice(before.media),
      ],
      ...(part.attachments.length > 0 || target.attachments
        ? {
            attachments: [
              ...files.slice(0, before.attachments),
              ...part.attachments,
              ...files.slice(before.attachments),
            ],
          }
        : {}),
    };
    placed.set(at, {
      media: before.media + part.media.length,
      attachments: before.attachments + part.attachments.length,
    });
  });
  return { ...request, parts };
}

/**
 * The edit's request with what the entry form can't show kept as the
 * entry has it: each part's quoted drop, the drop it replies to, whether
 * its link preview is hidden and whether it promised more. The author
 * changes the words, the title, the details and the media; these stay.
 */
export function withKeptEntryLinks(
  request: ApiCreateDropRequest,
  drop: ApiDrop
): ApiCreateDropRequest {
  const parts = request.parts.map((part, index) => {
    const quoted = drop.parts[index]?.quoted_drop ?? null;
    return part.quoted_drop || quoted === null
      ? part
      : {
          ...part,
          quoted_drop: {
            drop_id: quoted.drop_id,
            drop_part_id: quoted.drop_part_id,
          },
        };
  });
  return {
    ...request,
    parts,
    ...(drop.reply_to
      ? {
          reply_to: {
            drop_id: drop.reply_to.drop_id,
            drop_part_id: drop.reply_to.drop_part_id,
          },
        }
      : {}),
    ...(drop.hide_link_preview ? { hide_link_preview: true } : {}),
    ...(drop.is_additional_action_promised === null
      ? {}
      : { is_additional_action_promised: drop.is_additional_action_promised }),
  };
}

/**
 * The words of each part as the form's editor shows the entry, before any
 * input: null unless the editor shows every part, with words in each part
 * that has them. The editor writes words back as its
 * own markdown, which can differ from the entry's in bytes (spacing,
 * escapes, line breaks) but not in what they say.
 */
export function editorStartWordsOf(
  parts: readonly { readonly content?: string | null | undefined }[],
  drop: ApiDrop
): readonly string[] | null {
  if (
    parts.length !== drop.parts.length ||
    drop.parts.some((part, index) => !!part.content && !parts[index]?.content)
  ) {
    return null;
  }
  return parts.map((part) => part.content ?? "");
}

/**
 * The edit's request with the entry's own words, byte for byte, in each
 * part whose words the author left as they were: `start` is the editor's
 * words before the author typed (editorStartWordsOf), `now` the same at
 * Save. A part the author changed keeps the editor's words, and so does a
 * part the entry has no words in: words added to it always go out. With
 * no start, or parts added or taken away, the request stands as the editor
 * wrote it.
 */
export function withUntouchedWords(
  request: ApiCreateDropRequest,
  drop: ApiDrop,
  start: readonly string[] | null,
  now: readonly string[]
): ApiCreateDropRequest {
  const kept = entryWordsKept(drop, start, now);
  if (kept?.length !== request.parts.length) {
    return request;
  }
  return {
    ...request,
    parts: request.parts.map((part, index) => {
      const entryWords = kept[index] ?? null;
      return entryWords === null ? part : { ...part, content: entryWords };
    }),
  };
}

/**
 * The words an edit sends in each part, as withUntouchedWords puts them
 * in its request: the entry's own in a part the author left as it was,
 * the editor's in the rest. A drop's size limits hold for these.
 */
export function wordsSent(
  drop: ApiDrop,
  start: readonly string[] | null,
  now: readonly string[]
): readonly string[] {
  const kept = entryWordsKept(drop, start, now);
  return now.map((words, index) => kept?.[index] ?? words);
}

/**
 * For each part, the entry's own words if the author left the part as it
 * was and the entry has words in it, else null; null in all when the
 * start is unknown or parts were added or taken away.
 */
function entryWordsKept(
  drop: ApiDrop,
  start: readonly string[] | null,
  now: readonly string[]
): readonly (string | null)[] | null {
  if (start?.length !== drop.parts.length || now.length !== start.length) {
    return null;
  }
  return now.map((words, index) => {
    const entryWords = drop.parts[index]?.content;
    return !!entryWords?.trim() && words === start[index] ? entryWords : null;
  });
}

/** One of the viewer's Vote records in a decision, as the chain holds it. */
interface HeldVoteRecord {
  readonly entryId: string;
  readonly value: string;
}

/**
 * The credit an edit reset that the viewer can use again: the size of each
 * Vote record the viewer still holds on a version an edit replaced. A vote
 * a later vote's walk released has no record any more, so it counts 0;
 * one that fit beside the new vote stays, counting nothing, and is counted
 * here. Read from the chain's current records, never from past votes.
 */
export function resetVoteCredit(
  records: readonly HeldVoteRecord[],
  replaced: readonly string[]
): bigint {
  const ids = new Set(replaced.map((id) => id.toLowerCase()));
  let total = 0n;
  for (const record of records) {
    if (!ids.has(record.entryId.toLowerCase())) {
      continue;
    }
    try {
      const value = BigInt(record.value);
      total += value < 0n ? -value : value;
    } catch {
      // A record the gateway gave without a whole number counts nothing.
    }
  }
  // Exact: a sum above 2^53 is no float.
  return total;
}
