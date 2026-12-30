import { act, render, fireEvent, screen } from "@testing-library/react";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import userEvent from "@testing-library/user-event";
import React from "react";
import UserSettingsImgSelectFile from "@/components/user/settings/UserSettingsImgSelectFile";
import { AuthContext } from "@/components/auth/Auth";

const setToast = jest.fn();
const setFile = jest.fn();
const Wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthContext.Provider value={{ setToast } as any}>
    {children}
  </AuthContext.Provider>
);

describe("UserSettingsImgSelectFile", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it.each([3, 2_097_152])("accepts a valid file of %i bytes", async (size) => {
    const { container } = render(
      <UserSettingsImgSelectFile imageToShow={null} setFile={setFile} />,
      { wrapper: Wrapper }
    );
    const input = container.querySelector(
      "#pfp-upload-input"
    ) as HTMLInputElement;
    const file = new File([new ArrayBuffer(size)], "file.png", {
      type: "image/png",
    });
    await userEvent.upload(input, file);
    expect(setFile).toHaveBeenCalledWith(file);
  });

  it("shows error for large files", async () => {
    const { container, findByText } = render(
      <UserSettingsImgSelectFile imageToShow={null} setFile={setFile} />,
      { wrapper: Wrapper }
    );
    const input = container.querySelector(
      "#pfp-upload-input"
    ) as HTMLInputElement;
    const bigFile = new File(["a".repeat(10)], "big.png", {
      type: "image/png",
    });
    Object.defineProperty(bigFile, "size", { value: 2_097_153 });
    await userEvent.upload(input, bigFile);
    expect(
      await findByText("File size must be 2 MB or less")
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "File size must be 2 MB or less"
    );
    expect(input).toBeInvalid();
    expect(input).toHaveAttribute("aria-describedby", "pfp-upload-error");
    expect(setFile).not.toHaveBeenCalled();
  });

  it.each([
    {
      compact: false,
      english: "Upload profile picture",
      spanish: "Subir foto de perfil",
    },
    { compact: true, english: "Upload image", spanish: "Subir imagen" },
  ])(
    "updates the file input and validation toast after switching language (compact: $compact)",
    async ({ compact, english, spanish }) => {
      await loadLocaleMessages("es-ES");
      render(
        <UserSettingsImgSelectFile
          compact={compact}
          imageToShow={null}
          setFile={setFile}
        />,
        { wrapper: Wrapper }
      );
      const input = screen.getByLabelText(english);
      expect(screen.getByText(english)).toBeVisible();
      try {
        act(() => setLanguagePreference("es-ES"));
        expect(screen.getByLabelText(spanish)).toBe(input);
        expect(screen.getByText(spanish)).toBeVisible();
        const file = new File(["text"], "example.txt", { type: "text/plain" });
        fireEvent.change(input, { target: { files: [file] } });
        const title = t("es-ES", "profileDisplay.controls.unsupportedFileType");
        expect(title).not.toBe("This file type is not supported.");
        expect(setToast).toHaveBeenCalledWith({ type: "error", title });
        expect(setFile).not.toHaveBeenCalled();
      } finally {
        act(() => setLanguagePreference(null));
      }
    }
  );

  it("rejects invalid file type", async () => {
    const { container } = render(
      <UserSettingsImgSelectFile imageToShow={null} setFile={setFile} />,
      { wrapper: Wrapper }
    );
    const input = container.querySelector(
      "#pfp-upload-input"
    ) as HTMLInputElement;
    const bad = new File(["1"], "file.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [bad] } });
    await new Promise((r) => setTimeout(r, 0));
    expect(setToast).toHaveBeenCalledWith({
      type: "error",
      title: "This file type is not supported.",
    });
    expect(setFile).not.toHaveBeenCalled();
  });
});
