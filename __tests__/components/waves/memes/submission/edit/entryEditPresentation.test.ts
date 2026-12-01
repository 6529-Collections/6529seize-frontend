import {
  formatResetVotersMessage,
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
