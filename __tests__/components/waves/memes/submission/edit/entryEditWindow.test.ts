import {
  formatEntryEditTimeLeft,
  getEntryEditErrorMessageKey,
} from "@/components/waves/memes/submission/edit/entryEditMessages";
import {
  ENTRY_EDIT_WINDOW_MS,
  getEntryEditDeadline,
  getEntryEditMinutesLeft,
  getSubmissionMode,
  isMissingEditTarget,
} from "@/components/waves/memes/submission/edit/entryEditWindow";

const submittedAt = Date.UTC(2026, 11, 1, 12, 0, 0);
const structuredError = (code: string) => ({
  response: { body: JSON.stringify({ error: "Refused", code }) },
});

describe("entry edit window", () => {
  it("closes 15 minutes after submitting", () => {
    expect(ENTRY_EDIT_WINDOW_MS).toBe(900_000);
    expect(getEntryEditDeadline(submittedAt)).toBe(submittedAt + 900_000);
    expect(getEntryEditDeadline(Number.NaN)).toBeNull();
  });

  it("rounds the time left up to whole minutes and is closed at 15:00", () => {
    const deadline = getEntryEditDeadline(submittedAt);
    expect(getEntryEditMinutesLeft(deadline, submittedAt)).toBe(15);
    expect(getEntryEditMinutesLeft(deadline, submittedAt + 60_001)).toBe(14);
    expect(getEntryEditMinutesLeft(deadline, submittedAt + 899_999)).toBe(1);
    expect(getEntryEditMinutesLeft(deadline, submittedAt + 900_000)).toBe(0);
    expect(getEntryEditMinutesLeft(deadline, submittedAt + 3_600_000)).toBe(0);
    expect(getEntryEditMinutesLeft(null, submittedAt)).toBe(0);
  });

  it("tells an edit from a resubmission and a new submission", () => {
    const drop = { created_at: submittedAt };
    expect(getSubmissionMode(undefined, true)).toEqual({
      isEdit: false,
      isResubmission: false,
      editDeadline: null,
    });
    expect(getSubmissionMode(drop, false)).toEqual({
      isEdit: false,
      isResubmission: true,
      editDeadline: null,
    });
    expect(getSubmissionMode(drop, true)).toEqual({
      isEdit: true,
      isResubmission: false,
      editDeadline: submittedAt + 900_000,
    });
  });

  it("stops an edit submit that lost its entry, never a new submission", () => {
    expect(isMissingEditTarget(true, undefined)).toBe(true);
    expect(
      isMissingEditTarget(true, { entryId: "entry", dropId: "drop" })
    ).toBe(false);
    expect(isMissingEditTarget(false, undefined)).toBe(false);
  });

  it("localizes the shared refusals an edit can meet inside its window", () => {
    for (const [code, key] of [
      [
        "COMPETITION_PARTICIPATION_CLOSED",
        "memes.entryEdit.error.participationClosed",
      ],
      ["COMPETITION_NOT_ACCEPTING", "memes.entryEdit.error.notAccepting"],
      ["COMPETITION_DECISION_PENDING", "memes.entryEdit.error.decisionPending"],
      ["COMPETITION_CONFIG_CHANGED", "memes.entryEdit.error.rulesChanged"],
      [
        "MEME_COLLABORATION_ARTWORK_LOCKED",
        "memes.entryEdit.error.artworkLocked",
      ],
      [
        "COMPETITION_SIGNATURE_REQUIRED",
        "memes.entryEdit.error.signatureRequired",
      ],
      [
        "COMPETITION_SIGNATURE_WALLET_REQUIRED",
        "memes.entryEdit.error.signatureWalletRequired",
      ],
      [
        "COMPETITION_SIGNATURE_INVALID",
        "memes.entryEdit.error.signatureInvalid",
      ],
      [
        "COMPETITION_SIGNATURE_EXPIRED",
        "memes.entryEdit.error.signatureExpired",
      ],
      [
        "COMPETITION_SIGNATURE_NONCE_USED",
        "memes.entryEdit.error.signatureReused",
      ],
    ])
      expect(getEntryEditErrorMessageKey(structuredError(code!))).toBe(key);
  });

  it("formats the time left with plural forms", () => {
    expect(formatEntryEditTimeLeft("en-US", 1)).toBe("1 minute left");
    expect(formatEntryEditTimeLeft("en-US", 12)).toBe("12 minutes left");
  });

  it("maps the backend's refusals to messages and leaves other errors alone", () => {
    expect(
      getEntryEditErrorMessageKey(
        structuredError("COMPETITION_ENTRY_EDIT_WINDOW_CLOSED")
      )
    ).toBe("memes.entryEdit.error.windowClosed");
    expect(
      getEntryEditErrorMessageKey(
        structuredError("COMPETITION_ENTRY_EDIT_NOT_AUTHOR")
      )
    ).toBe("memes.entryEdit.error.notAuthor");
    expect(
      getEntryEditErrorMessageKey(
        structuredError("COMPETITION_ENTRY_EDIT_NOT_ACTIVE")
      )
    ).toBe("memes.entryEdit.error.notActive");
    expect(
      getEntryEditErrorMessageKey(
        structuredError("COMPETITION_ENTRY_EDIT_WAVE_MOVED")
      )
    ).toBe("memes.entryEdit.error.waveMoved");
    expect(getEntryEditErrorMessageKey(structuredError("OTHER"))).toBeNull();
    expect(getEntryEditErrorMessageKey(new Error("network"))).toBeNull();
  });
});
