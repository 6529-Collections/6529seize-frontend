import type { Hex } from "viem";
import {
  readNote,
  sharedRead,
  stampRead,
  stepOneLost,
  writeNote,
} from "@/lib/chain-waves/decisionNote";

const DRAFT_KEY = "competition-editor:v1:viewer:wave-uuid:new";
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

    // A stamp for another transaction isn't written into this note.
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

  it("stamps nothing once the note is gone", () => {
    stampRead(DRAFT_KEY, CREATE_TX, "tab-a", "in_block", NOW);
    expect(localStorage.length).toBe(0);
  });
});
