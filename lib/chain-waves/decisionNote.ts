import { isHex, type Hex } from "viem";
import { DEFAULT_TIMEOUT_MS } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";

/**
 * This browser's note of a step 1 it sent, kept under the draft's key apart
 * from its copy (6529.io doesn't save a draft in a wave that moved). It is
 * written as soon as the wallet signs step 1, so a page closed before a
 * block holds it opens again without Publish. A tab that reads where step 1
 * stands stamps its read under a key of its own, so other tabs take that
 * read rather than make their own.
 */

/** Where a step 1 stands, from its transaction (see `sentStepOne`). */
export type SentStage = "pending" | "in_block" | "final" | "failed" | "gone";

const STAGES: readonly SentStage[] = [
  "pending",
  "in_block",
  "final",
  "failed",
  "gone",
];

/**
 * A step 1 this browser sent: the decision it makes, its transaction, and
 * when that transaction's time to go into a block ends (ms; null when its
 * draft gave none).
 */
export interface StepOne {
  readonly decisionId: Hex;
  readonly createTxId: Hex;
  readonly expiresAt: number | null;
}

function stepOneOf(value: unknown): StepOne | null {
  const { decisionId, createTxId, expiresAt } = (value ?? {}) as {
    readonly decisionId?: unknown;
    readonly createTxId?: unknown;
    readonly expiresAt?: unknown;
  };
  if (!isHex(decisionId) || !isHex(createTxId)) {
    return null;
  }
  return {
    decisionId,
    createTxId,
    expiresAt:
      typeof expiresAt === "number" &&
      Number.isSafeInteger(expiresAt) &&
      expiresAt > 0
        ? expiresAt
        : null,
  };
}

/**
 * The step 1 that no block held yet when the wait ended, from the error
 * that says so: it may still land, so step 2 is offered on its decision,
 * never a second step 1.
 */
export function sentStepOneOf(failure: unknown): StepOne | null {
  if (
    !(failure instanceof ChainOperationError) ||
    failure.reason !== "timeout"
  ) {
    return null;
  }
  const { step, receipt, expiresAt } = failure as ChainOperationError & {
    readonly step?: unknown;
    readonly receipt?: unknown;
    readonly expiresAt?: unknown;
  };
  return step === 1
    ? stepOneOf({ ...(receipt as object | undefined), expiresAt })
    : null;
}

/** A draft that can't be opened any more: its first result time passed. */
export const tooLateOf = (failure: unknown): boolean =>
  (failure as { readonly tooLate?: unknown } | null)?.tooLate === true;

/** Whether step 1 went unsent because another tab of this browser sent its own. */
export const sentElsewhereOf = (failure: unknown): boolean =>
  (failure as { readonly sentElsewhere?: unknown } | null)?.sentElsewhere ===
  true;

/**
 * How long past its expiresAt a step 1 no node knows is still waited for,
 * as a pending session key's grant is: a node's finalized time trails the
 * clock.
 */
const PENDING_GRACE_MS = 60 * 60 * 1000;

/**
 * Whether a step 1 can't land any more, by the rule a pending session key
 * follows: a final block refused it, or the node doesn't know it
 * PENDING_GRACE_MS past its expiresAt. Before then, a node that doesn't
 * know it says only that it holds it in neither its chain nor its pool now.
 * With no expiresAt, only a refusal says so.
 */
export const stepOneLost = (
  stage: SentStage,
  expiresAt: number | null,
  nowMs: number = Date.now()
): boolean =>
  stage === "failed" ||
  (stage === "gone" &&
    expiresAt !== null &&
    nowMs > expiresAt + PENDING_GRACE_MS);

/** When a read that the node doesn't know step 1 can first bring Publish back. */
export const lostFrom = (expiresAt: number | null): number | null =>
  expiresAt === null ? null : expiresAt + PENDING_GRACE_MS;

const noteKey = (draftKey: string): string => `chain-decision:${draftKey}`;
/** A step 1's read stamp: under a key of its own, so a stamp never writes the note. */
const readKey = (createTxId: Hex): string =>
  `chain-decision-read:${createTxId}`;

function readStored(key: string): Readonly<Record<string, unknown>> | null {
  try {
    const value: unknown = JSON.parse(
      globalThis.localStorage.getItem(key) ?? "null"
    );
    return typeof value === "object" && value !== null
      ? (value as Readonly<Record<string, unknown>>)
      : null;
  } catch {
    return null;
  }
}

function store(key: string, value: object | null): void {
  try {
    if (value === null) {
      globalThis.localStorage.removeItem(key);
    } else {
      globalThis.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Storage that throws: nothing is noted.
  }
}

export function readNote(draftKey: string | undefined): StepOne | null {
  return draftKey === undefined
    ? null
    : stepOneOf(readStored(noteKey(draftKey)));
}

/**
 * Notes step 1 under the draft's key, or drops the note; true once done. A
 * note of a step 1 other than `heldTxId` stays: a tab drops or replaces
 * only the note it wrote or read, never a newer one another tab wrote.
 */
export function writeNote(
  draftKey: string | undefined,
  note: StepOne | null,
  heldTxId: Hex | null = null
): boolean {
  if (draftKey === undefined) {
    return false;
  }
  const stored = readNote(draftKey);
  if (stored !== null && stored.createTxId !== heldTxId) {
    return false;
  }
  if (stored !== null && stored.createTxId !== note?.createTxId) {
    store(readKey(stored.createTxId), null);
  }
  store(
    noteKey(draftKey),
    note === null
      ? null
      : {
          decisionId: note.decisionId,
          createTxId: note.createTxId,
          expiresAt: note.expiresAt,
        }
  );
  return true;
}

/** One tab's hold on the note of the step 1 it wrote or read. */
interface NoteHolder {
  /** The note now; this tab then holds it. */
  readonly read: () => StepOne | null;
  /** `writeNote`, for the note this tab holds. */
  readonly write: (note: StepOne | null) => void;
  /**
   * Calls `seen` when another tab notes a step 1 this one doesn't hold;
   * returns what stops it.
   */
  readonly watch: (seen: (note: StepOne) => void) => () => void;
}

/**
 * A tab's note for the draft. It writes a note where there is none, and
 * drops or replaces only the note of the step 1 it holds. It hears a note
 * another tab writes through a `storage` event, and one already written
 * when it begins to listen.
 */
export function noteHolder(draftKey: string | undefined): NoteHolder {
  let held: Hex | null = null;
  return {
    read: () => {
      const note = readNote(draftKey);
      held = note?.createTxId ?? null;
      return note;
    },
    write: (note) => {
      if (writeNote(draftKey, note, held)) {
        held = note?.createTxId ?? null;
      }
    },
    watch: (seen) => {
      if (draftKey === undefined) {
        return () => undefined;
      }
      const look = () => {
        const note = readNote(draftKey);
        if (note !== null && note.createTxId !== held) {
          held = note.createTxId;
          seen(note);
        }
      };
      const changed = (event: StorageEvent) => {
        if (event.key === null || event.key === noteKey(draftKey)) {
          look();
        }
      };
      globalThis.addEventListener("storage", changed);
      // A note another tab wrote before this listener began counts too.
      look();
      return () => globalThis.removeEventListener("storage", changed);
    },
  };
}

const TAB_ID = `${Date.now().toString(36)}-${Math.random()
  .toString(36)
  .slice(2)}`;
let readers = 0;

/** A name for one watch's reads, its own among this browser's tabs. */
export function newReader(): string {
  readers += 1;
  return `${TAB_ID}-${readers}`;
}

/**
 * Another reader's read of `createTxId`, made or begun less than `withinMs`
 * ago, which this one takes rather than reading again: N tabs make one
 * read. Its stage is null while that read runs, and such a read counts only
 * as long as a gateway request may take (`DEFAULT_TIMEOUT_MS`). Null when no
 * other reader read this transaction that recently, or the page keeps no note.
 */
export function sharedRead(
  draftKey: string | undefined,
  createTxId: Hex,
  reader: string,
  withinMs: number,
  nowMs: number = Date.now()
): { readonly checked: SentStage | null } | null {
  const stored =
    draftKey === undefined ? null : readStored(readKey(createTxId));
  if (
    stored === null ||
    stored["reader"] === reader ||
    typeof stored["checkedAt"] !== "number"
  ) {
    return null;
  }
  const age = nowMs - stored["checkedAt"];
  const checked = STAGES.find((stage) => stage === stored["checked"]) ?? null;
  // A read under way for longer than a request may take failed, or its tab
  // closed: it gives no stage, so this reader reads.
  const holds =
    checked === null ? Math.min(withinMs, DEFAULT_TIMEOUT_MS) : withinMs;
  if (age < 0 || age >= holds) {
    return null;
  }
  return { checked };
}

/**
 * Stamps a read of `createTxId`, as it begins (stage null) and once it
 * ends, for the other tabs, under the stamp's own key. Nothing is stamped
 * once the note is gone or names another step 1.
 */
export function stampRead(
  draftKey: string | undefined,
  createTxId: Hex,
  reader: string,
  checked: SentStage | null,
  nowMs: number = Date.now()
): void {
  if (readNote(draftKey)?.createTxId !== createTxId) {
    return;
  }
  store(readKey(createTxId), { reader, checkedAt: nowMs, checked });
}

/**
 * Takes back `reader`'s stamp of a read of `createTxId` still under way (no
 * stage), when its watch stops before the read ends: the other tabs then read
 * for themselves rather than wait on a read no one will finish.
 */
export function withdrawRead(createTxId: Hex, reader: string): void {
  const stored = readStored(readKey(createTxId));
  if (stored?.["reader"] === reader && stored["checked"] === null) {
    store(readKey(createTxId), null);
  }
}
