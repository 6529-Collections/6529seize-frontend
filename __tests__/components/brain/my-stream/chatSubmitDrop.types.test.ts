import { getChatSubmitDropLabels } from "@/components/brain/my-stream/chatSubmitDrop.types";
import { WaveSubmissionExperience } from "@/helpers/waves/wave-submission-experience.helpers";
import { t } from "@/i18n/messages";

describe("getChatSubmitDropLabels", () => {
  it("translates defaults but preserves author-provided labels verbatim", () => {
    expect(
      getChatSubmitDropLabels(WaveSubmissionExperience.DEFAULT, null, "es-ES")
    ).toEqual({
      label: t("es-ES", "waves.submissionButtonLabel.defaultSubmitDrop"),
      compactLabel: t("es-ES", "waves.submissionButtonLabel.defaultDrop"),
    });
    const custom = "Mi OBRA {count}";
    expect(
      getChatSubmitDropLabels(WaveSubmissionExperience.DEFAULT, custom, "es-ES")
    ).toEqual({ label: custom, compactLabel: custom });
  });

  it("keeps the default drop labels", () => {
    expect(getChatSubmitDropLabels(WaveSubmissionExperience.DEFAULT)).toEqual({
      label: "Submit drop",
      compactLabel: "Drop",
    });
  });

  it("keeps the quorum proposal default label", () => {
    expect(
      getChatSubmitDropLabels(WaveSubmissionExperience.QUORUM_PROPOSAL)
    ).toEqual({
      label: "Create Proposal",
      compactLabel: "Create Proposal",
    });
  });

  it("uses a custom submission label for both display sizes", () => {
    expect(
      getChatSubmitDropLabels(WaveSubmissionExperience.DEFAULT, "Apply")
    ).toEqual({
      label: "Apply",
      compactLabel: "Apply",
    });
  });
});
