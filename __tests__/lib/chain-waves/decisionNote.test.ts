import type { Hex } from "viem";
import {
  noteHolder,
  readNote,
  sharedRead,
  stampRead,
  stepOneLost,
  withdrawRead,
  writeNote,
} from "@/lib/chain-waves/decisionNote";

const DRAFT_KEY = "competition-editor:v1:viewer:wave-uuid:new";
const NOTE_KEY = `chain-decision:${DRAFT_KEY}`;
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const CREATE_TX: Hex = `0x${"c1".repeat(32)}`;
const OTHER_TX: Hex = `0x${"c9".repeat(32)}`;
const HOUR = 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

beforeEach(() => {
  localStorage.clear();
});

describe("stepOneLost: when Publish may come back", () => {
  it.each([
    ["refused once final", "failed", NOW, NOW, true],
    ["not held, before its time", "gone", NOW + HOUR, NOW, false],
    ["not held, within the hour past its time", "gone", NOW, NOW + HOUR, false],
    [
      "not held, past the hour after its time",
      "gone",
      NOW,
      NOW + HOUR + 1,
      true,
    ],
    ["not held, with no time given", "gone", null, NOW + 48 * HOUR, false],
    ["on its way, long past its time", "pending", NOW, NOW + 48 * HOUR, false],
    ["in a block, long past its time", "in_block", NOW, NOW + 48 * HOUR, false],
  ] as const)("%s: %s", (_name, stage, expiresAt, nowMs, lost) => {
    expect(stepOneLost(stage, expiresAt, nowMs)).toBe(lost);
  });
});

describe("the note and its shared read", () => {
  const note = { decisionId: DECISION, createTxId: CREATE_TX, expiresAt: NOW };

  it("keeps step 1's expiresAt", () => {
    writeNote(DRAFT_KEY, note);
    expect(readNote(DRAFT_KEY)).toEqual(note);
  });

  it("gives another reader a read made within the wait, and not after it", () => {
    writeNote(DRAFT_KEY, note);
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", "in_block", NOW);

    expect(
      sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 15_000, NOW + 14_999)
    ).toEqual({ checked: "in_block" });
    expect(
      sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 15_000, NOW + 15_000)
    ).toBeNull();
  });

  it("doesn't give a reader its own read", () => {
    writeNote(DRAFT_KEY, note);
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", "in_block", NOW);
    expect(
      sharedRead(DRAFT_KEY, CREATE_TX, "tab-a", 15_000, NOW + 1)
    ).toBeNull();
  });

  it("shares a read only for the transaction the note names", () => {
    writeNote(DRAFT_KEY, note);
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", "in_block", NOW);
    expect(
      sharedRead(DRAFT_KEY, OTHER_TX, "tab-b", 15_000, NOW + 1)
    ).toBeNull();

    // A read of another transaction isn't stamped while this note stands.
    stampRead(DRAFT_KEY, OTHER_TX, "tab-c", "gone", NOW + 2);
    expect(sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 15_000, NOW + 3)).toEqual({
      checked: "in_block",
    });
  });

  it("says a read is under way, with no stage, while it runs", () => {
    writeNote(DRAFT_KEY, note);
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", null, NOW);
    expect(sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 15_000, NOW + 1)).toEqual({
      checked: null,
    });
  });

  it("takes back only its own read, and only while it's under way", () => {
    writeNote(DRAFT_KEY, note);
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", null, NOW);
    withdrawRead(CREATE_TX, "tab-b");
    expect(sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 15_000, NOW + 1)).toEqual({
      checked: null,
    });
    withdrawRead(CREATE_TX, "tab-a");
    expect(
      sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 15_000, NOW + 1)
    ).toBeNull();

    // A read that ended stays for the other tabs.
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", "in_block", NOW);
    withdrawRead(CREATE_TX, "tab-a");
    expect(sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 15_000, NOW + 1)).toEqual({
      checked: "in_block",
    });
  });

  it("takes a read under way only as long as a gateway request may take", () => {
    writeNote(DRAFT_KEY, note);
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", null, NOW);
    expect(
      sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 300_000, NOW + 14_999)
    ).toEqual({ checked: null });
    expect(
      sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 300_000, NOW + 15_000)
    ).toBeNull();

    // A read that ended counts for the whole wait.
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", "in_block", NOW);
    expect(
      sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 300_000, NOW + 299_999)
    ).toEqual({ checked: "in_block" });
  });

  it("stamps nothing once the note is gone", () => {
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", "in_block", NOW);
    expect(localStorage.length).toBe(0);
  });

  it("leaves the note as it was when a read is stamped", () => {
    writeNote(DRAFT_KEY, note);
    const written = localStorage.getItem(NOTE_KEY);
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", "in_block", NOW);
    expect(localStorage.getItem(NOTE_KEY)).toBe(written);
    expect(sharedRead(DRAFT_KEY, CREATE_TX, "tab-b", 15_000, NOW + 1)).toEqual({
      checked: "in_block",
    });
  });
});

describe("which tab may drop or replace the note", () => {
  const note = { decisionId: DECISION, createTxId: CREATE_TX, expiresAt: NOW };
  const newer = { decisionId: DECISION, createTxId: OTHER_TX, expiresAt: NOW };

  it("drops a note only for the step 1 it holds", () => {
    writeNote(DRAFT_KEY, note);
    expect(writeNote(DRAFT_KEY, null, OTHER_TX)).toBe(false);
    expect(readNote(DRAFT_KEY)).toEqual(note);
    expect(writeNote(DRAFT_KEY, null, CREATE_TX)).toBe(true);
    expect(readNote(DRAFT_KEY)).toBeNull();
  });

  it("leaves a newer note another tab wrote after this one read its own", () => {
    writeNote(DRAFT_KEY, note);
    const older = noteHolder(DRAFT_KEY);
    expect(older.read()).toEqual(note);
    writeNote(DRAFT_KEY, newer, CREATE_TX);

    older.write(null);
    expect(readNote(DRAFT_KEY)).toEqual(newer);
  });

  it("hears a note another tab wrote before it began to listen", () => {
    writeNote(DRAFT_KEY, note);
    const seen = jest.fn();
    const stop = noteHolder(DRAFT_KEY).watch(seen);
    expect(seen).toHaveBeenCalledWith(note);
    stop();
  });

  it("hears a note another tab writes for a step 1 it doesn't hold", () => {
    const tab = noteHolder(DRAFT_KEY);
    tab.read();
    const seen = jest.fn();
    const stop = tab.watch(seen);

    writeNote(DRAFT_KEY, note);
    window.dispatchEvent(new StorageEvent("storage", { key: "elsewhere" }));
    expect(seen).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent("storage", { key: NOTE_KEY }));
    expect(seen).toHaveBeenCalledWith(note);
    window.dispatchEvent(new StorageEvent("storage", { key: NOTE_KEY }));
    expect(seen).toHaveBeenCalledTimes(1);

    stop();
    writeNote(DRAFT_KEY, newer, CREATE_TX);
    window.dispatchEvent(new StorageEvent("storage", { key: NOTE_KEY }));
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
