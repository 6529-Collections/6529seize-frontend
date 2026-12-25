import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import AdditionalMediaUpload from "@/components/waves/memes/submission/components/AdditionalMediaUpload";
import type { MetadataValueLengthStatus } from "@/components/waves/memes/submission/utils/submissionMetadata";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";

jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({
  multiPartUpload: jest.fn(),
}));

describe("AdditionalMediaUpload", () => {
  const defaultProps = {
    supportingMedia: [],
    artworkCommentary: "",
    aboutArtist: "",
    previewImage: "",
    promoVideo: "",
    requiresPreviewImage: false,
    requiresPromoVideoOption: false,
    previewRequiredMediaType: null,
    onSupportingMediaChange: jest.fn(),
    onPreviewImageChange: jest.fn(),
    onPromoVideoChange: jest.fn(),
    onArtworkCommentaryChange: jest.fn(),
    onAboutArtistChange: jest.fn(),
  };

  it("renders supporting media section and commentary field", () => {
    render(<AdditionalMediaUpload {...defaultProps} />);
    expect(screen.getByText(/Supporting Media/i)).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: /Artwork Commentary/i })
    ).toBeInTheDocument();
  });

  it("renders a restored QuickTime supporting upload as video", () => {
    render(
      <AdditionalMediaUpload
        {...defaultProps}
        restoreUploads
        supportingMedia={[
          "/supporting-clip.qt?version=1",
          "/supporting-artwork.png",
        ]}
      />
    );

    expect(
      screen.getByLabelText("Supporting Media item 1 preview")
    ).toHaveProperty("tagName", "VIDEO");
    expect(
      screen.getByRole("img", { name: "Supporting Media item 2 preview" })
    ).toBeInTheDocument();
  });

  it("shows preview section when video submission", () => {
    render(
      <AdditionalMediaUpload
        {...defaultProps}
        requiresPreviewImage
        previewRequiredMediaType="Video"
      />
    );
    expect(screen.getByText(/Preview \*/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Video submissions require a preview image/i)
    ).toBeInTheDocument();
  });

  it("does not show preview section for regular submissions", () => {
    render(
      <AdditionalMediaUpload {...defaultProps} requiresPreviewImage={false} />
    );
    expect(screen.queryByText(/Preview \*/i)).not.toBeInTheDocument();
  });

  it("shows promo video section for HTML submissions", () => {
    render(
      <AdditionalMediaUpload
        {...defaultProps}
        requiresPreviewImage
        requiresPromoVideoOption
        previewRequiredMediaType="HTML"
      />
    );
    expect(screen.getByText("Promo Video")).toBeInTheDocument();
    expect(
      screen.getByText(
        /For HTML submissions, we recommend providing a promo video/i
      )
    ).toBeInTheDocument();
  });

  it("does not show promo video section for video submissions", () => {
    render(
      <AdditionalMediaUpload
        {...defaultProps}
        requiresPreviewImage
        requiresPromoVideoOption={false}
        previewRequiredMediaType="Video"
      />
    );
    expect(screen.queryByText("Promo Video")).not.toBeInTheDocument();
  });

  it("calls onArtworkCommentaryChange when commentary is updated", async () => {
    const user = userEvent.setup();
    const onArtworkCommentaryChange = jest.fn();
    render(
      <AdditionalMediaUpload
        {...defaultProps}
        onArtworkCommentaryChange={onArtworkCommentaryChange}
      />
    );

    const textarea = screen.getByRole("textbox", {
      name: /Artwork Commentary/i,
    });
    await user.type(textarea, "T");

    expect(onArtworkCommentaryChange).toHaveBeenCalled();
  });

  it("shows metadata warning hint for about artist", () => {
    const warningStatus: MetadataValueLengthStatus = {
      dataKey: "about_artist",
      length: 4700,
      maxLength: 5000,
      warningThreshold: 4500,
      remaining: 300,
      isWarning: true,
      isError: false,
    };

    render(
      <AdditionalMediaUpload
        {...defaultProps}
        aboutArtistLengthStatus={warningStatus}
      />
    );

    expect(screen.getByText("4,700/5,000 characters.")).toBeInTheDocument();
  });

  it("clears the parent's uploading flag when the section unmounts mid-upload", async () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => "blob:preview");
    URL.revokeObjectURL = jest.fn();
    let resolveUpload: (url: string) => void = () => {};
    jest.mocked(multiPartUpload).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpload = (url) => resolve({ url, mime_type: "image/png" });
        })
    );
    const onSupportingMediaChange = jest.fn();

    function Host() {
      const [showUploader, setShowUploader] = useState(true);
      const [uploading, setUploading] = useState(false);
      return (
        <>
          <span data-testid="uploading">{String(uploading)}</span>
          <button type="button" onClick={() => setShowUploader(false)}>
            Hide uploader
          </button>
          {showUploader && (
            <AdditionalMediaUpload
              {...defaultProps}
              onSupportingMediaChange={onSupportingMediaChange}
              onUploadsInProgressChange={setUploading}
            />
          )}
        </>
      );
    }

    try {
      const user = userEvent.setup();
      const { container } = render(<Host />);
      const input =
        container.querySelector<HTMLInputElement>('input[type="file"]');
      await user.upload(
        input!,
        new File(["a"], "one.png", { type: "image/png" })
      );
      expect(screen.getByTestId("uploading")).toHaveTextContent("true");

      await user.click(screen.getByRole("button", { name: "Hide uploader" }));
      expect(screen.getByTestId("uploading")).toHaveTextContent("false");

      await act(async () => {
        resolveUpload("https://cdn.example/one.png");
      });
      expect(screen.getByTestId("uploading")).toHaveTextContent("false");
      expect(onSupportingMediaChange).not.toHaveBeenCalledWith([
        "https://cdn.example/one.png",
      ]);
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
    }
  });
});
