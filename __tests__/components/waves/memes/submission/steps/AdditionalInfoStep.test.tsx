import { act, render, screen } from "@testing-library/react";
import { Profiler, useRef, useState } from "react";
import userEvent from "@testing-library/user-event";
import { getSubmissionFormCopy } from "@/components/waves/memes/submission/edit/entryEditPresentation";
import AdditionalInfoStep from "@/components/waves/memes/submission/steps/AdditionalInfoStep";
import type { TraitsData } from "@/components/waves/memes/submission/types/TraitsData";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import { MediaUploadRefusedError } from "@/services/uploads/MediaUploadRefusedError";

jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({
  multiPartUpload: jest.fn(),
}));

jest.mock("@/hooks/useEnsResolution", () => ({
  useEnsResolution: ({ initialValue = "" } = {}) => ({
    inputValue: initialValue,
    address: initialValue,
    handleInputChange: jest.fn(),
    ensNameQuery: { isLoading: false, isError: false },
    ensAddressQuery: { isLoading: false, isError: false },
  }),
}));

describe("AdditionalInfoStep", () => {
  const baseTraits = {
    title: "Title",
    description: "Description",
  } as TraitsData;

  const baseProps = {
    traits: baseTraits,
    isAdditionalActionPromised: false,
    additionalActionPlan: "",
    airdropEntries: [
      {
        id: "a1",
        address: "0x1234567890123456789012345678901234567890",
        count: 20,
      },
    ],
    onAirdropEntriesChange: jest.fn(),
    paymentInfo: {
      payment_address: "0x1234567890123456789012345678901234567890",
      has_designated_payee: false,
      designated_payee_name: "",
    },
    onPaymentInfoChange: jest.fn(),
    allowlistBatches: [],
    supportingMedia: [],
    artworkCommentary: "commentary",
    aboutArtist: "about",
    previewImage: "",
    promoVideo: "",
    requiresPreviewImage: false,
    requiresPromoVideoOption: false,
    previewRequiredMediaType: null,
    onBatchesChange: jest.fn(),
    onSupportingMediaChange: jest.fn(),
    onPreviewImageChange: jest.fn(),
    onPromoVideoChange: jest.fn(),
    onArtworkCommentaryChange: jest.fn(),
    onAboutArtistChange: jest.fn(),
    onBack: jest.fn(),
    onPreview: jest.fn(),
    onSubmit: jest.fn(),
    identity: {
      status: "eligible",
      profileStatus: "eligible",
      profile: { id: "profile-a", handle: "alice", display: "Alice" },
      address: "0x1234567890123456789012345678901234567890",
      walletName: "MetaMask",
      canSubmit: true,
      connectWallet: jest.fn(),
      verifyProfile: jest.fn(),
      retryEligibility: jest.fn(),
    } as any,
    isSubmitting: false,
    submissionPhase: "idle" as const,
    uploadProgress: 0,
  };

  it("disables preview and submit when metadata exceeds 5000 chars", () => {
    render(
      <AdditionalInfoStep {...baseProps} artworkCommentary={"x".repeat(5001)} />
    );

    expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Submit Artwork" })
    ).toBeDisabled();

    expect(screen.getByRole("button", { name: "Back" })).toHaveClass(
      "tw-h-10",
      "tw-text-sm",
      "!tw-bg-transparent",
      "!tw-border-transparent"
    );
    expect(screen.getByRole("button", { name: "Preview" })).toHaveClass(
      "tw-h-10",
      "tw-text-sm",
      "tw-bg-white/[0.07]"
    );
    expect(screen.getByRole("button", { name: "Submit Artwork" })).toHaveClass(
      "tw-h-10",
      "tw-text-sm",
      "tw-bg-iron-200"
    );
  });

  it.each(["artworkCommentary", "aboutArtist"] as const)(
    "blocks whitespace-only required %s before preview or submission",
    (field) => {
      const { rerender } = render(<AdditionalInfoStep {...baseProps} />);

      expect(screen.getByRole("button", { name: "Preview" })).toBeEnabled();
      expect(
        screen.getByRole("button", { name: "Submit Artwork" })
      ).toBeEnabled();

      rerender(
        <AdditionalInfoStep {...baseProps} {...{ [field]: "\u00a0 \t\n" }} />
      );

      expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Submit Artwork" })
      ).toBeDisabled();
    }
  );

  it("keeps the text Back action operable and disabled during submission", async () => {
    const user = userEvent.setup();
    const onBack = jest.fn();
    const { rerender } = render(
      <AdditionalInfoStep {...baseProps} onBack={onBack} />
    );
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);

    rerender(
      <AdditionalInfoStep {...baseProps} onBack={onBack} isSubmitting />
    );
    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("reviews the plan before direct submit, keeps blank plans optional, and ignores unchecked drafts", () => {
    const { rerender } = render(
      <AdditionalInfoStep
        {...baseProps}
        isAdditionalActionPromised
        additionalActionPlan="A free exhibition if selected."
      />
    );
    expect(
      screen.getByText("A free exhibition if selected.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Submit Artwork" })
    ).toBeEnabled();
    rerender(
      <AdditionalInfoStep
        {...baseProps}
        isAdditionalActionPromised
        additionalActionPlan=""
      />
    );
    expect(
      screen.getByText("Additional Action marked. No separate plan provided.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Submit Artwork" })
    ).toBeEnabled();
    rerender(
      <AdditionalInfoStep
        {...baseProps}
        isAdditionalActionPromised
        additionalActionPlan={"p".repeat(5001)}
      />
    );
    expect(
      screen.getByRole("button", { name: "Submit Artwork" })
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
    rerender(
      <AdditionalInfoStep
        {...baseProps}
        additionalActionPlan={"p".repeat(5001)}
      />
    );
    expect(
      screen.getByText("No additional action marked.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Submit Artwork" })
    ).toBeEnabled();
  });

  it.each([
    [
      "on the 6529 Network",
      true,
      "Wallet signature · Fee in $fake6529",
      "Wallet signature · No gas fee",
    ],
    [
      "on 6529.io",
      false,
      "Wallet signature · No gas fee",
      "Wallet signature · Fee in $fake6529",
    ],
  ])(
    "opens an edit's signing note with its own fee line %s",
    (_where, onNetwork, shown, absent) => {
      const { editCopy, submitLabel } = getSubmissionFormCopy({
        locale: "en-US",
        isEdit: true,
        isResubmission: false,
        minutesLeft: 12,
        succeeded: false,
        isCheckingEdit: false,
        onNetwork,
      });
      render(
        <AdditionalInfoStep
          {...baseProps}
          submitLabel={submitLabel}
          editCopy={editCopy}
        />
      );

      expect(screen.getByText(shown)).toBeInTheDocument();
      expect(screen.queryByText(absent)).not.toBeInTheDocument();
    }
  );

  it("says calmly that nothing was submitted when signing was cancelled", () => {
    render(<AdditionalInfoStep {...baseProps} signingOutcome="cancelled" />);

    const note = screen.getByText(
      "Signing was cancelled. Nothing was submitted."
    );
    expect(note.closest("output")).not.toBeNull();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains a failed signature in the form without wallet details", () => {
    render(
      <AdditionalInfoStep
        {...baseProps}
        signingOutcome="failed"
        submissionPhase="error"
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "We couldn’t sign your submission. Nothing was submitted and no fee was charged. Try again."
    );
    expect(screen.queryByText(/JSON-RPC|viem/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Submit Artwork" })
    ).toBeEnabled();
  });

  describe("while supporting media is uploading", () => {
    const UPLOADS_IN_PROGRESS =
      "Wait for media uploads to finish before you preview or submit.";
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;

    beforeAll(() => {
      URL.createObjectURL = jest.fn(() => "blob:preview");
      URL.revokeObjectURL = jest.fn();
    });

    afterAll(() => {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    });

    it("blocks preview and submit until the last file finishes uploading", async () => {
      const user = userEvent.setup();
      const resolvers: Array<(url: string) => void> = [];
      jest.mocked(multiPartUpload).mockImplementation(
        () =>
          new Promise((resolve) => {
            resolvers.push((url) => resolve({ url, mime_type: "image/png" }));
          })
      );
      const onSupportingMediaChange = jest.fn();
      const onSubmit = jest.fn();
      const { container } = render(
        <AdditionalInfoStep
          {...baseProps}
          onSupportingMediaChange={onSupportingMediaChange}
          onSubmit={onSubmit}
        />
      );
      const input =
        container.querySelector<HTMLInputElement>('input[type="file"]');
      expect(input).not.toBeNull();

      await user.upload(input!, [
        new File(["a"], "one.png", { type: "image/png" }),
        new File(["b"], "two.png", { type: "image/png" }),
      ]);

      const preview = screen.getByRole("button", { name: "Preview" });
      const submit = screen.getByRole("button", { name: "Submit Artwork" });
      expect(preview).toBeDisabled();
      expect(submit).toBeDisabled();
      // Announced through a polite live region (<output> has role="status").
      const note = screen.getByText(UPLOADS_IN_PROGRESS).closest("output");
      expect(note).not.toBeNull();
      expect(screen.getAllByRole("status")).toContain(note);

      // Files upload one at a time: the first finishing must not unblock.
      await act(async () => {
        resolvers[0]!("https://cdn.example/one.png");
      });
      expect(onSupportingMediaChange).toHaveBeenLastCalledWith([
        "https://cdn.example/one.png",
      ]);
      expect(preview).toBeDisabled();
      expect(submit).toBeDisabled();
      await user.click(submit);
      expect(onSubmit).not.toHaveBeenCalled();

      await act(async () => {
        resolvers[1]!("https://cdn.example/two.png");
      });
      expect(onSupportingMediaChange).toHaveBeenLastCalledWith([
        "https://cdn.example/one.png",
        "https://cdn.example/two.png",
      ]);
      expect(preview).toBeEnabled();
      expect(submit).toBeEnabled();
      expect(screen.queryByText(UPLOADS_IN_PROGRESS)).not.toBeInTheDocument();
    });

    const deferUploads = () => {
      const pending: Array<{
        resolve: (url: string) => void;
        reject: (error: Error) => void;
      }> = [];
      jest.mocked(multiPartUpload).mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            pending.push({
              resolve: (url) => resolve({ url, mime_type: "image/png" }),
              reject,
            });
          })
      );
      return pending;
    };

    const fileInputs = (container: HTMLElement) =>
      Array.from(
        container.querySelectorAll<HTMLInputElement>('input[type="file"]')
      );

    it("gates an edit's Save Changes the same way, in the edit's words", async () => {
      const user = userEvent.setup();
      const pending = deferUploads();
      const { editCopy, submitLabel } = getSubmissionFormCopy({
        locale: "en-US",
        isEdit: true,
        isResubmission: false,
        minutesLeft: 12,
        succeeded: false,
        isCheckingEdit: false,
      });
      const { container } = render(
        <AdditionalInfoStep
          {...baseProps}
          supportingMedia={["https://cdn.example/existing.png"]}
          submitLabel={submitLabel}
          editCopy={editCopy}
        />
      );
      const save = screen.getByRole("button", { name: "Save Changes" });
      expect(save).toBeEnabled();
      await user.upload(fileInputs(container)[0]!, [
        new File(["a"], "replacement.png", { type: "image/png" }),
      ]);
      expect(save).toBeDisabled();
      expect(
        screen.getByText(
          "Wait for media uploads to finish before you preview or save your changes."
        )
      ).toBeInTheDocument();
      await act(async () => {
        pending[0]!.resolve("https://cdn.example/replacement.png");
      });
      expect(save).toBeEnabled();
    });

    it("unblocks as soon as the uploading file is removed", async () => {
      const user = userEvent.setup();
      const pending = deferUploads();
      const onSupportingMediaChange = jest.fn();
      const { container } = render(
        <AdditionalInfoStep
          {...baseProps}
          onSupportingMediaChange={onSupportingMediaChange}
        />
      );

      await user.upload(
        fileInputs(container)[0]!,
        new File(["a"], "one.png", { type: "image/png" })
      );
      const submit = screen.getByRole("button", { name: "Submit Artwork" });
      expect(submit).toBeDisabled();

      await user.click(screen.getByRole("button", { name: "Remove media" }));
      expect(submit).toBeEnabled();
      expect(screen.getByRole("button", { name: "Preview" })).toBeEnabled();
      expect(screen.queryByText(UPLOADS_IN_PROGRESS)).not.toBeInTheDocument();

      // The removed file finishing later neither re-blocks nor reappears.
      await act(async () => {
        pending[0]!.resolve("https://cdn.example/one.png");
      });
      expect(submit).toBeEnabled();
      expect(onSupportingMediaChange).not.toHaveBeenCalledWith([
        "https://cdn.example/one.png",
      ]);
    });

    it("unblocks when an upload fails and keeps the failure visible", async () => {
      const user = userEvent.setup();
      const pending = deferUploads();
      const { container } = render(<AdditionalInfoStep {...baseProps} />);

      await user.upload(
        fileInputs(container)[0]!,
        new File(["a"], "one.png", { type: "image/png" })
      );
      const submit = screen.getByRole("button", { name: "Submit Artwork" });
      expect(submit).toBeDisabled();

      await act(async () => {
        pending[0]!.reject(
          Object.assign(new Error("<html>502</html>"), { status: 502 })
        );
      });
      expect(submit).toBeEnabled();
      expect(screen.getByRole("button", { name: "Preview" })).toBeEnabled();
      expect(
        screen.getByRole("button", { name: "Remove media" })
      ).toBeVisible();

      // The failed tile shows the failure and the file name, not a broken
      // image, and the message says what to do next.
      expect(screen.queryByAltText("Media preview")).not.toBeInTheDocument();
      expect(screen.getByText("Upload failed")).toBeVisible();
      expect(screen.getByTitle("one.png")).toHaveTextContent("one.png");
      expect(screen.getByRole("alert")).toHaveTextContent(
        "one.png didn’t upload. Remove it and try again."
      );
      expect(screen.queryByText(/502/)).not.toBeInTheDocument();
    });

    it("names the reason when the upload was refused for a known cause", async () => {
      const user = userEvent.setup();
      const pending = deferUploads();
      const { container } = render(<AdditionalInfoStep {...baseProps} />);

      await user.upload(
        fileInputs(container)[0]!,
        new File(["a"], "big.png", { type: "image/png" })
      );
      await act(async () => {
        pending[0]!.reject(
          new MediaUploadRefusedError("Media files must be 50 MB or smaller.")
        );
      });

      expect(screen.getByRole("alert")).toHaveTextContent(
        "big.png didn’t upload. Media files must be 50 MB or smaller."
      );
    });

    it("also waits for the preview image upload", async () => {
      const user = userEvent.setup();
      const pending = deferUploads();
      const { container } = render(
        <AdditionalInfoStep
          {...baseProps}
          requiresPreviewImage
          previewRequiredMediaType="HTML"
          previewImage="https://cdn.example/existing-preview.png"
        />
      );
      const [previewInput] = fileInputs(container);

      await user.upload(
        previewInput!,
        new File(["p"], "preview.png", { type: "image/png" })
      );
      const submit = screen.getByRole("button", { name: "Submit Artwork" });
      expect(submit).toBeDisabled();

      await act(async () => {
        pending[0]!.resolve("https://cdn.example/preview.png");
      });
      expect(submit).toBeEnabled();
    });
    it("writes nothing after the step unmounts mid-upload", async () => {
      const user = userEvent.setup();
      const pending = deferUploads();
      const onSupportingMediaChange = jest.fn();
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      const { container, unmount } = render(
        <AdditionalInfoStep
          {...baseProps}
          onSupportingMediaChange={onSupportingMediaChange}
        />
      );

      await user.upload(
        fileInputs(container)[0]!,
        new File(["a"], "one.png", { type: "image/png" })
      );
      expect(
        screen.getByRole("button", { name: "Submit Artwork" })
      ).toBeDisabled();
      unmount();

      await act(async () => {
        pending[0]!.resolve("https://cdn.example/one.png");
      });
      expect(onSupportingMediaChange).not.toHaveBeenCalledWith([
        "https://cdn.example/one.png",
      ]);
      expect(consoleError).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it("also waits for the promo video upload", async () => {
      const user = userEvent.setup();
      const pending = deferUploads();
      const { container } = render(
        <AdditionalInfoStep
          {...baseProps}
          requiresPreviewImage
          requiresPromoVideoOption
          previewRequiredMediaType="HTML"
          previewImage="https://cdn.example/existing-preview.png"
        />
      );
      // Sections render in order: preview, promo video, supporting media.
      const promoInput = fileInputs(container)[1]!;
      expect(promoInput).toHaveAttribute("accept", "video/*");

      await user.upload(
        promoInput,
        new File(["v"], "promo.mp4", { type: "video/mp4" })
      );
      const preview = screen.getByRole("button", { name: "Preview" });
      const submit = screen.getByRole("button", { name: "Submit Artwork" });
      expect(preview).toBeDisabled();
      expect(submit).toBeDisabled();

      await act(async () => {
        pending[0]!.resolve("https://cdn.example/promo.mp4");
      });
      expect(preview).toBeEnabled();
      expect(submit).toBeEnabled();
    });

    it("shows the wait note only when the primary action is Submit", async () => {
      const user = userEvent.setup();
      deferUploads();
      const { container } = render(
        <AdditionalInfoStep
          {...baseProps}
          identity={{ ...baseProps.identity, status: "needs-auth" }}
        />
      );

      await user.upload(
        fileInputs(container)[0]!,
        new File(["a"], "one.png", { type: "image/png" })
      );
      expect(screen.getByRole("button", { name: "Preview" })).toBeDisabled();
      expect(screen.queryByText(UPLOADS_IN_PROGRESS)).not.toBeInTheDocument();
    });

    it("never enables Submit before the form holds the finished URL", async () => {
      const user = userEvent.setup();
      const pending = deferUploads();
      const submittedMedia: string[][] = [];
      const enabledWithoutUrl: string[][] = [];
      const URL_TWO = "https://cdn.example/two.png";

      // Holds the form value like the real container. A Profiler callback
      // runs in every commit of the step, before passive effects, and clicks
      // Submit the first time it is enabled after an upload.
      function Host() {
        const [media, setMedia] = useState<string[]>([]);
        const renderedMediaRef = useRef<string[]>(media);
        renderedMediaRef.current = media;
        const clickedRef = useRef(false);
        const onCommit = () => {
          const submit = screen.queryByRole<HTMLButtonElement>("button", {
            name: "Submit Artwork",
          });
          if (!submit || submit.disabled) return;
          const current = renderedMediaRef.current;
          if (current.length === 0) return;
          if (!current.includes(URL_TWO)) enabledWithoutUrl.push(current);
          if (!clickedRef.current) {
            clickedRef.current = true;
            submit.click();
          }
        };
        return (
          <Profiler id="step" onRender={onCommit}>
            <AdditionalInfoStep
              {...baseProps}
              supportingMedia={media}
              onSupportingMediaChange={setMedia}
              onSubmit={() => submittedMedia.push(renderedMediaRef.current)}
            />
          </Profiler>
        );
      }

      const { container } = render(<Host />);
      await user.upload(fileInputs(container)[0]!, [
        new File(["a"], "one.png", { type: "image/png" }),
        new File(["b"], "two.png", { type: "image/png" }),
      ]);

      await act(async () => {
        pending[0]!.resolve("https://cdn.example/one.png");
      });
      await act(async () => {
        pending[1]!.resolve(URL_TWO);
      });

      expect(enabledWithoutUrl).toEqual([]);
      expect(submittedMedia).toEqual([
        ["https://cdn.example/one.png", URL_TWO],
      ]);
    });
  });
});
