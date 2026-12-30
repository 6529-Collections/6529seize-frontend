import {
  formatResetVotersMessage,
  getEntryEditOutcome,
  getSubmissionFormCopy,
} from "@/components/waves/memes/submission/edit/entryEditPresentation";

const base = {
  locale: "en-US" as const,
  isEdit: true,
  isResubmission: false,
  minutesLeft: 12,
  succeeded: false,
  isCheckingEdit: false,
};

describe("submission form copy", () => {
  it("keeps the new submission and resubmission copy", () => {
    expect(getSubmissionFormCopy({ ...base, isEdit: false })).toMatchObject({
      submitLabel: "Submit Artwork",
      editDescription: undefined,
      editStatus: "",
    });
    expect(
      getSubmissionFormCopy({ ...base, isEdit: false, isResubmission: true })
    ).toMatchObject({ submitLabel: "Submit New Version" });
  });

  it("shows the time left while editing and announces only the last minutes", () => {
    const open = getSubmissionFormCopy(base);
    expect(open).toMatchObject({
      title: "Edit Submission",
      submitLabel: "Save Changes",
      editStatus: "",
    });
    expect(open.editDescription).toContain("12 minutes left");
    expect(getSubmissionFormCopy({ ...base, minutesLeft: 2 }).editStatus).toBe(
      "2 minutes left"
    );
    expect(
      getSubmissionFormCopy({ ...base, isCheckingEdit: true }).editStatus
    ).toBe("Checking your submission…");
  });

  it("says when the window has closed", () => {
    const closed = getSubmissionFormCopy({ ...base, minutesLeft: 0 });
    expect(closed.editDescription).toBe(
      "The 15-minute edit window has closed. Your submission was not changed."
    );
    expect(closed.editStatus).toBe(closed.editDescription);
    expect(
      getSubmissionFormCopy({ ...base, succeeded: true }).editDescription
    ).toBeUndefined();
  });

  it("counts voters with plural forms", () => {
    expect(formatResetVotersMessage("en-US", 1)).toBe(
      "The vote from 1 voter will be removed. They can vote again on the edited version."
    );
    expect(formatResetVotersMessage("en-US", 4)).toMatch(
      /^Votes from 4 voters/
    );
  });
});

describe("edit labels and signing guidance", () => {
  it("names each step of a save, and offers no Save once closed", () => {
    expect(getSubmissionFormCopy({ ...base, isEdit: false }).editCopy).toBe(
      undefined
    );
    const copy = getSubmissionFormCopy({ ...base, isCheckingEdit: true });
    expect(copy.editCopy?.actionLabels).toEqual({
      checking: "Checking…",
      signing: "Sign in Wallet…",
      processing: "Saving…",
      success: "Saved",
      closed: undefined,
    });
    expect(
      getSubmissionFormCopy({ ...base, closed: true }).editCopy?.actionLabels
        .closed
    ).toBe("Editing Closed");
  });

  it("describes the message the wallet really shows", () => {
    const note = getSubmissionFormCopy(base).editCopy?.signingNote;
    // 6529.io's edit keeps its own lines, with nothing of the network's.
    expect(note?.review).toBe(
      "Your wallet shows a 6529 message with the action ENTRY_CREATE, this entry's ID and your wallet address. Signing it saves your edit to this entry. It moves no funds and costs no gas."
    );
    expect(note?.notice).toBeUndefined();
    expect(JSON.stringify(note)).not.toMatch(/Submit a Meme Card|terms/);
    expect(JSON.stringify(note)).not.toContain("$fake6529");
  });

  it("names the fee of an edit on the 6529 Network, and the consent message without an entry ID", () => {
    const note = getSubmissionFormCopy({ ...base, onNetwork: true }).editCopy
      ?.signingNote;
    expect(note?.notice).toBe("Wallet signature · Fee in $fake6529");
    expect(note?.review).toContain("the edit costs a fee in $fake6529");
    // The fee is named, not who pays it: the identity's $fake6529 may.
    expect(note?.review).not.toMatch(/wallet .*pays/);
    expect(note?.review).toContain("ENTRY_CREATE");
    expect(note?.review).not.toContain("this entry's ID");
    expect(note?.wallets).toBe(
      getSubmissionFormCopy(base).editCopy?.signingNote.wallets
    );
  });
});

describe("edit outcome", () => {
  const idle = {
    isEdit: true,
    minutesLeft: 12,
    isChecking: false,
    checkError: null,
    checkClosedReason: null,
    submissionPhase: "idle" as const,
    submissionError: undefined,
    submissionErrorCode: null,
  };

  it("keeps the last save's failure in the form until the next check", () => {
    const failed = {
      ...idle,
      submissionPhase: "error" as const,
      submissionError: "This decision's rules changed.",
      submissionErrorCode: "COMPETITION_CONFIG_CHANGED",
    };
    expect(getEntryEditOutcome(failed)).toEqual({
      minutesLeft: 12,
      closed: false,
      error: "This decision's rules changed.",
      notice: null,
    });
    expect(getEntryEditOutcome({ ...failed, isChecking: true }).error).toBe(
      null
    );
  });

  it("closes the form on a refusal a new try can't change", () => {
    const refused = (code: string) =>
      getEntryEditOutcome({
        ...idle,
        submissionPhase: "error",
        submissionError: "Refused",
        submissionErrorCode: code,
      });
    expect(refused("COMPETITION_NOT_ACCEPTING")).toMatchObject({
      minutesLeft: 12,
      closed: true,
    });
    // Locked artwork still lets traits and other fields change: retryable.
    expect(refused("MEME_COLLABORATION_ARTWORK_LOCKED").closed).toBe(false);
    // The server's clock wins: the form says the window closed.
    expect(refused("COMPETITION_ENTRY_EDIT_WINDOW_CLOSED")).toMatchObject({
      minutesLeft: 0,
      closed: true,
    });
    expect(
      getEntryEditOutcome({ ...idle, checkClosedReason: "entry" }).closed
    ).toBe(true);
    expect(getEntryEditOutcome({ ...idle, minutesLeft: 0 }).closed).toBe(true);
  });

  it("says a declined signature calmly, as a notice", () => {
    expect(
      getEntryEditOutcome({
        ...idle,
        submissionError: "Signature declined. Nothing was saved.",
        submissionErrorCode: "SIGNATURE_DECLINED",
      })
    ).toMatchObject({
      error: null,
      notice: "Signature declined. Nothing was saved.",
      closed: false,
    });
  });

  it("does nothing outside an edit", () => {
    expect(
      getEntryEditOutcome({
        ...idle,
        isEdit: false,
        submissionPhase: "error",
        submissionError: "x",
      })
    ).toEqual({ minutesLeft: 12, closed: false, error: null, notice: null });
  });
});

describe("window copy after a save or another closure", () => {
  it("announces nothing about the window once the edit saved", () => {
    expect(
      getSubmissionFormCopy({ ...base, succeeded: true, minutesLeft: 0 })
    ).toMatchObject({ editDescription: undefined, editStatus: "" });
    expect(
      getSubmissionFormCopy({ ...base, succeeded: true, minutesLeft: 1 })
        .editStatus
    ).toBe("");
  });

  it("shows no time left when the entry closed for another reason", () => {
    expect(
      getSubmissionFormCopy({ ...base, minutesLeft: 2, closed: true })
    ).toMatchObject({ editDescription: undefined, editStatus: "" });
    // The window itself closing still says so.
    expect(
      getSubmissionFormCopy({ ...base, minutesLeft: 0, closed: true })
        .editDescription
    ).toBe(
      "The 15-minute edit window has closed. Your submission was not changed."
    );
  });
});
