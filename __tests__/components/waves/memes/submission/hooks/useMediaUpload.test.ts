import { act, renderHook } from "@testing-library/react";
import { useMediaUpload } from "@/components/waves/memes/submission/hooks/useMediaUpload";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { MediaUploadRefusedError } from "@/services/uploads/MediaUploadRefusedError";

jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({
  multiPartUpload: jest.fn(),
}));

describe("useMediaUpload", () => {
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

  it("uploads a submission's supporting media as a decision entry", async () => {
    jest.mocked(multiPartUpload).mockResolvedValue({
      url: "https://cdn.example/process.jpg",
      mime_type: "image/jpeg",
    });
    const file = new File(["jpeg"], "process.jpg", { type: "image/jpeg" });
    const { result } = renderHook(() => useMediaUpload(4));

    await act(async () => {
      await result.current.addFiles([file]);
    });

    expect(multiPartUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        file,
        path: "drop",
        purpose: ApiMediaUploadPurpose.DecisionEntry,
      })
    );
    expect(result.current.getServerUrls()).toEqual([
      "https://cdn.example/process.jpg",
    ]);
  });

  const uploadError = async (error: unknown) => {
    jest.mocked(multiPartUpload).mockRejectedValueOnce(error);
    const file = new File(["jpeg"], "process.jpg", { type: "image/jpeg" });
    const { result } = renderHook(() => useMediaUpload(4));
    await act(async () => {
      await result.current.addFiles([file]);
    });
    return result.current.items[0]?.error;
  };

  it("shows the generic text for a server failure, never its response", async () => {
    const htmlPage = "<html><body>502 Bad Gateway</body></html>";
    await expect(
      uploadError(
        Object.assign(new Error(htmlPage), {
          status: 502,
          response: { status: 502, body: htmlPage },
        })
      )
    ).resolves.toBe("Upload failed");
    await expect(
      uploadError(
        Object.assign(new Error("Something went wrong"), { status: 500 })
      )
    ).resolves.toBe("Upload failed");
    await expect(uploadError("Bad Gateway")).resolves.toBe("Upload failed");
  });

  it("shows the upload-limit and size messages", async () => {
    await expect(
      uploadError(new MediaUploadRefusedError("Upload limit message"))
    ).resolves.toBe("Upload limit message");
    await expect(
      uploadError(new MediaUploadRefusedError("Size limit message"))
    ).resolves.toBe("Size limit message");
  });

  it("keeps restored uploads when a new file is added and reports only the new upload", async () => {
    let resolveUpload: (url: string) => void = () => {};
    jest.mocked(multiPartUpload).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpload = (url) => resolve({ url, mime_type: "image/png" });
        })
    );
    const onUploadingChange = jest.fn();
    const { result } = renderHook(() =>
      useMediaUpload(4, {
        savedUrls: ["https://cdn.example/a.png", "https://cdn.example/b.png"],
        onUploadingChange,
      })
    );
    expect(result.current.isUploading).toBe(false);
    expect(result.current.getServerUrls()).toEqual([
      "https://cdn.example/a.png",
      "https://cdn.example/b.png",
    ]);

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.addFiles([
        new File(["c"], "c.png", { type: "image/png" }),
      ]);
    });
    expect(onUploadingChange).toHaveBeenLastCalledWith(true);
    expect(result.current.items).toHaveLength(3);
    expect(result.current.getServerUrls()).toHaveLength(2);

    await act(async () => {
      resolveUpload("https://cdn.example/c.png");
      await pending;
    });
    expect(onUploadingChange).toHaveBeenLastCalledWith(false);
    expect(result.current.getServerUrls()).toEqual([
      "https://cdn.example/a.png",
      "https://cdn.example/b.png",
      "https://cdn.example/c.png",
    ]);
  });
});
