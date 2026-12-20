import { act, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import useFileUploader from "@/components/waves/memes/file-upload/hooks/useFileUploader";
import {
  fileUploaderReducer,
  initialFileUploaderState,
} from "@/components/waves/memes/file-upload/reducers/fileUploadReducer";
import { FILE_SIZE_LIMIT } from "@/components/waves/memes/file-upload/utils/constants";
import { isBrowserSupported } from "@/components/waves/memes/file-upload/utils/browserDetection";
import { validateFile } from "@/components/waves/memes/file-upload/utils/fileValidation";
import {
  getBrowserSpecificMessage,
  formatFileSize,
} from "@/components/waves/memes/file-upload/utils/formatHelpers";
import SubmissionProgress from "@/components/waves/memes/submission/ui/SubmissionProgress";

const french = ({ children }: { readonly children: ReactNode }) => (
  <RouteLanguageContext.Provider value="fr-FR">
    {children}
  </RouteLanguageContext.Provider>
);

describe("localized artwork uploads", () => {
  afterEach(() => jest.restoreAllMocks());

  it("passes the same localized size error to the form and toast without uploading", async () => {
    const file = new File(["x"], "任意.png", { type: "image/png" });
    Object.defineProperty(file, "size", { value: FILE_SIZE_LIMIT + 1 });
    const showToast = jest.fn();
    const onFileSelect = jest.fn();
    const { result } = renderHook(
      () =>
        useFileUploader({ onFileSelect, setUploaded: jest.fn(), showToast }),
      { wrapper: french }
    );
    await act(async () => result.current.processFile(file));
    const message = "La taille du fichier dépasse la limite de 250 Mo.";
    expect(result.current.state.error).toBe(message);
    expect(showToast).toHaveBeenCalledWith({ type: "error", message });
    expect(onFileSelect).not.toHaveBeenCalled();
    expect(result.current.state.hasRecoveryOption).toBe(false);
    expect(file.name).toBe("任意.png");
  });

  it("distinguishes a broken binary header from a retriable timeout", async () => {
    await expect(
      validateFile(new File(["x"], "art.glb"), "fr-FR")
    ).resolves.toEqual({
      valid: false,
      error:
        "Fichier GLB non valide. Impossible de vérifier l’en-tête binaire GLB.",
    });
    expect(
      fileUploaderReducer(initialFileUploaderState, {
        type: "PROCESSING_TIMEOUT",
        locale: "fr-FR",
      })
    ).toMatchObject({
      hasRecoveryOption: true,
      error: "Le traitement du fichier a expiré. Veuillez réessayer.",
    });
  });

  it("uses the browser and codec names only as preview context", () => {
    jest.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Chrome");
    const clip = new File(["clip"], "clip.mp4", { type: "video/mp4" });
    expect(getBrowserSpecificMessage(clip, "fr-FR")).toBe(
      "Ce MP4 utilise peut-être un codec incompatible avec Chrome (comme HEVC/H.265). Le fichier sera tout de même envoyé correctement."
    );
    expect(formatFileSize(1_250_000, "fr-FR")).toBe("1,25 Mo");
  });

  it("localizes browser capability warnings without enabling a missing API", () => {
    const old = Object.getOwnPropertyDescriptor(window.URL, "createObjectURL");
    Object.defineProperty(window.URL, "createObjectURL", {
      value: undefined,
      configurable: true,
    });
    try {
      expect(isBrowserSupported("fr-FR")).toEqual({
        supported: false,
        reason:
          "Votre navigateur ne prend pas en charge l’API URL nécessaire à l’aperçu des fichiers.",
      });
    } finally {
      if (old) Object.defineProperty(window.URL, "createObjectURL", old);
      else Reflect.deleteProperty(window.URL, "createObjectURL");
    }
  });

  it("keeps artist filenames and server text verbatim while formatting progress", () => {
    const name = "A {size} · 雪.jpg";
    const { rerender } = render(
      <SubmissionProgress
        phase="uploading"
        progress={12.5}
        fileInfo={{ name, size: 1_500_000 }}
      />,
      { wrapper: french }
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Envoi de A {size} · 雪.jpg (1,5 Mo)"
    );
    expect(screen.getByText("12,5 %")).toBeInTheDocument();
    rerender(
      <SubmissionProgress phase="error" progress={0} error="Remote X-42" />
    );
    expect(screen.getByRole("status")).toHaveTextContent("Remote X-42");
  });
});
