import {
  getFriendlyToastContent,
  getToastAutoClose,
  getToastErrorDetails,
  normalizeToastText,
} from "@/helpers/toast.helpers";
import { t } from "@/i18n/messages";

describe("toast.helpers", () => {
  it.each([
    t("en-US", "home.nowMinting.status.unavailable"),
    "Error uploading file.",
    "Error updating profile.",
    "Error requesting authentication. Please try again.",
  ])(
    "keeps a complete error label without a second retry prompt: %s",
    (message) => {
      expect(getFriendlyToastContent({ message, type: "error" })).toEqual({
        title: message,
      });
    }
  );

  it("keeps retry guidance localized for English error labels in other locales", () => {
    expect(
      getFriendlyToastContent({
        message: "Error uploading file.",
        type: "error",
        locale: "fr-FR",
      })
    ).toEqual({
      title: t("fr-FR", "interface.feedback.incomplete"),
      description: t("fr-FR", "common.pleaseTryAgain"),
      details: "Error uploading file.",
    });
  });

  it("normalizes sentence casing and punctuation", () => {
    expect(normalizeToastText("Saved")).toBe("Saved.");
    expect(normalizeToastText("Saved!")).toBe("Saved.");
    expect(normalizeToastText("  Saved   now  ")).toBe("Saved now.");
  });

  it("keeps localized sentence endings and localizes an empty fallback", () => {
    expect(normalizeToastText("保存しました。", "ja-JP")).toBe(
      "保存しました。"
    );
    expect(normalizeToastText("完成！", "zh-Hans")).toBe("完成！");
    expect(normalizeToastText("   ", "fr-FR")).toBe(
      t("fr-FR", "interface.feedback.update")
    );
    expect(normalizeToastText("")).toBe("Update.");
  });

  it("localizes the headline and leaves the provider detail intact", () => {
    expect(
      getFriendlyToastContent({
        message: "Failed to save profile: backend unavailable",
        type: "error",
        locale: "de-DE",
      })
    ).toEqual({
      title: t("de-DE", "interface.feedback.actionFailed", {
        action: "save profile",
      }),
      description: t("de-DE", "common.pleaseTryAgain"),
      details: "backend unavailable.",
    });
  });

  it("keeps wave refusals ahead of network error handling in other languages", () => {
    expect(
      getFriendlyToastContent({
        message:
          "This wave moved to the 6529 Network, so this change is made there now, not through this route.",
        type: "error",
        locale: "fr-FR",
      })
    ).toEqual({ title: t("fr-FR", "wavesMove.onChainRefused") });
  });

  it("uses longer auto-close timing for errors", () => {
    expect(getToastAutoClose("success")).toBe(3000);
    expect(getToastAutoClose("error")).toBe(8000);
  });

  it("maps vague errors to clear user-facing copy", () => {
    expect(
      getFriendlyToastContent({
        type: "error",
        message: "Something went wrong",
      })
    ).toEqual({
      title: "Couldn't complete this action.",
      description: "Please try again.",
    });
  });

  it("keeps actionable provider details out of the headline", () => {
    expect(
      getFriendlyToastContent({
        type: "error",
        message: "Failed to save profile: backend unavailable",
      })
    ).toEqual({
      title: "Couldn't save profile.",
      description: "Please try again.",
      details: "backend unavailable.",
    });
  });

  it("treats wallet rejections as canceled actions", () => {
    expect(
      getFriendlyToastContent({
        type: "error",
        message: "User rejected the request",
      })
    ).toEqual({
      title: "Request canceled in your wallet.",
      description: "No changes were made.",
    });
  });

  it("only maps clear insufficient balance errors to balance copy", () => {
    expect(
      getFriendlyToastContent({
        type: "error",
        message: "Insufficient funds for gas",
      })
    ).toEqual({
      title: "Insufficient balance.",
      description: "Check your wallet balance and try again.",
      details: "Insufficient funds for gas.",
    });

    expect(
      getFriendlyToastContent({
        type: "error",
        message: "Unable to read wallet balance",
      })
    ).toEqual({
      title: "Couldn't complete this action.",
      description: "Please try again.",
      details: "Unable to read wallet balance.",
    });
  });

  it("sanitizes error details", () => {
    expect(getToastErrorDetails(new Error("Unauthorized"))).toBe(
      "Authorization failed. Please reconnect your wallet."
    );
  });

  it("does not show generic sanitizer output as details", () => {
    expect(getToastErrorDetails(null)).toBeUndefined();
    expect(getToastErrorDetails(null, "Use another wallet")).toBe(
      "Use another wallet."
    );
  });

  it("shows a sentence about the 6529 Network as written, ahead of the wallet checks", () => {
    expect(
      getFriendlyToastContent({
        message:
          "The 6529 Network refused this change: the request was denied.",
        type: "error",
      })
    ).toEqual({
      title: "The 6529 Network refused this change: the request was denied.",
    });
  });
});
