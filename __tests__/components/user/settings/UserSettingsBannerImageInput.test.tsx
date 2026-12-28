import { AuthContext } from "@/components/auth/Auth";
import UserSettingsBannerImageInput from "@/components/user/settings/UserSettingsBannerImageInput";
import { createMockAuthContext } from "@/__tests__/utils/testContexts";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("UserSettingsBannerImageInput", () => {
  it("announces and associates an invalid file-size message", async () => {
    const setFile = jest.fn();
    render(
      <AuthContext.Provider
        value={createMockAuthContext({ setToast: jest.fn() })}
      >
        <UserSettingsBannerImageInput imageToShow={null} setFile={setFile} />
      </AuthContext.Provider>
    );

    const input = screen.getByLabelText("Upload profile cover");
    const formats = screen.getByText("JPEG, JPG, PNG, GIF, WebP — max 2MB");
    expect(input).toHaveAccessibleName("Upload profile cover");
    expect(input).toHaveAccessibleDescription(formats.textContent!);
    expect(input).toHaveAttribute("aria-describedby", formats.id);

    const file = new File(["content"], "cover.png", { type: "image/png" });
    Object.defineProperty(file, "size", { value: 2_097_153 });
    await userEvent.upload(input, file);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "File size must be 2 MB or less"
    );
    expect(input).toHaveAttribute("aria-describedby", "banner-upload-error");
    expect(input).toHaveAccessibleDescription("File size must be 2 MB or less");
    expect(input).toBeInvalid();
    expect(setFile).not.toHaveBeenCalled();

    const languages = jest.spyOn(globalThis.navigator, "languages", "get");
    try {
      languages.mockReturnValue(["fr-FR"]);
      act(() => {
        globalThis.dispatchEvent(new Event("languagechange"));
      });
      const alert = screen.getByRole("alert");
      expect(alert).toHaveAttribute("lang", "fr-FR");
      expect(alert).toHaveTextContent("2 Mo");
      expect(input).toHaveAccessibleDescription(/2 Mo/);
    } finally {
      languages.mockRestore();
    }

    const accepted = new File([new ArrayBuffer(2_097_152)], "cover.png", {
      type: "image/png",
    });
    await userEvent.upload(input, accepted);
    expect(setFile).toHaveBeenCalledWith(accepted);
    expect(input).not.toHaveAttribute(
      "aria-describedby",
      "banner-upload-error"
    );
    expect(input).toHaveAttribute("aria-describedby", formats.id);
    expect(input).toHaveAccessibleDescription(formats.textContent!);
    expect(input).toBeValid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
