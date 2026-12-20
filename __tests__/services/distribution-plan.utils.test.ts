import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { makeErrorToast } from "@/services/distribution-plan.utils";

const mockShowAppToast = jest.fn();

jest.mock("@/components/utils/toast/AppToast", () => ({
  showAppToast: (toast: unknown) => mockShowAppToast(toast),
}));

describe("makeErrorToast", () => {
  beforeEach(() => {
    mockShowAppToast.mockClear();
  });

  it("uses the selected language at dispatch and preserves details", async () => {
    await loadLocaleMessages("de-DE");
    try {
      setLanguagePreference("de-DE");
      makeErrorToast("Request timed out");
      expect(mockShowAppToast).toHaveBeenCalledWith({
        type: "error",
        title: t("de-DE", "interface.feedback.timeout"),
        description: t("de-DE", "common.pleaseTryAgain"),
        details: "Request timed out.",
      });
    } finally {
      setLanguagePreference(null);
    }
  });

  it("routes errors through the shared toast helper", () => {
    makeErrorToast("Something went wrong");

    expect(mockShowAppToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        title: "Couldn't complete this action.",
        description: "Please try again.",
      })
    );
  });
});
