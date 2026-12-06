import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Download from "@/components/download/Download";

const mockDownload = jest.fn();
const mockCancel = jest.fn();
const mockUseDownloader = jest.fn(() => ({
  size: 0,
  elapsed: 0,
  percentage: 42,
  download: mockDownload,
  cancel: mockCancel,
  error: null,
  isInProgress: false,
}));

jest.mock("react-use-downloader", () => ({
  __esModule: true,
  default: () => mockUseDownloader(),
}));

let mockIsCapacitor = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
}));

// Android app versions with the MediaSave plugin save to the phone.
let mockCanSaveToDevice = false;
jest.mock("@/hooks/useNativeSaveToDevice", () => ({
  __esModule: true,
  default: () => ({
    canSaveToDevice: mockCanSaveToDevice,
    saveWithFeedback: async (save: () => Promise<unknown>) => {
      try {
        await save();
        return true;
      } catch {
        return false;
      }
    },
  }),
}));

const mockShare = jest.fn();
const mockSave = jest.fn();
jest.mock("@/helpers/capacitorBlobDownload.helpers", () => ({
  shareFetchedBlobInNativeApp: (...args: unknown[]) => mockShare(...args),
  saveFetchedBlobToDeviceInNativeApp: (...args: unknown[]) => mockSave(...args),
}));

describe("Download", () => {
  beforeEach(() => {
    mockIsCapacitor = false;
    mockCanSaveToDevice = false;
    mockShare.mockReset();
    mockSave.mockReset();
    mockDownload.mockClear();
    mockCancel.mockClear();
    mockUseDownloader.mockClear();
    mockUseDownloader.mockReturnValue({
      size: 0,
      elapsed: 0,
      percentage: 42,
      download: mockDownload,
      cancel: mockCancel,
      error: null,
      isInProgress: false,
    });
  });

  it("starts download on button click when not in progress", async () => {
    render(<Download href="/file" name="test" extension="txt" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Download file" })
    );
    expect(mockDownload).toHaveBeenCalledWith("/file", "test.txt");
  });

  it("shows progress and cancels when in progress", async () => {
    mockUseDownloader.mockReturnValueOnce({
      size: 0,
      elapsed: 0,
      percentage: 55,
      download: mockDownload,
      cancel: mockCancel,
      error: null,
      isInProgress: true,
    });
    render(<Download href="/file" name="test" extension="txt" />);
    expect(screen.getByText(/Downloading 55/)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Cancel download" })
    );
    expect(mockCancel).toHaveBeenCalled();
  });

  it("uses custom labels for visible and accessible download states", async () => {
    mockUseDownloader.mockReturnValueOnce({
      size: 0,
      elapsed: 0,
      percentage: 55,
      download: mockDownload,
      cancel: mockCancel,
      error: null,
      isInProgress: true,
    });

    render(
      <Download
        href="/file"
        name="test"
        extension="txt"
        labels={{
          cancelDownload: "Custom cancel",
          downloadingFile: "Custom downloading file",
          downloadingProgress: (percentage) => `Custom ${percentage}%`,
        }}
      />
    );

    expect(
      screen.getByLabelText("Custom downloading file")
    ).toBeInTheDocument();
    expect(screen.getByText("Custom 55%")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Custom cancel" })
    ).toBeInTheDocument();
  });

  it("keeps the download labels on the web", () => {
    render(
      <Download
        href="/file"
        name="test"
        extension="txt"
        variant="text"
        alwaysShowText
      />
    );

    expect(
      screen.getByRole("button", { name: "Download file" })
    ).toHaveTextContent("Download");
  });

  it("says Save or share in the phone apps, which open the share panel", () => {
    mockIsCapacitor = true;
    render(
      <Download
        href="/file"
        name="test"
        extension="txt"
        variant="text"
        alwaysShowText
        labels={{
          download: "Custom download",
          downloadFile: "Custom download file",
        }}
      />
    );

    // The name starts with the visible words and names the file.
    expect(
      screen.getByRole("button", { name: "Save or share test.txt" })
    ).toHaveTextContent("Save or share");
    expect(screen.queryByText("Custom download")).not.toBeInTheDocument();
  });

  it("names the icon-only button Save or share in the phone apps", () => {
    mockIsCapacitor = true;
    render(<Download href="/file" name="test" extension="txt" />);

    expect(
      screen.getByRole("button", { name: "Save or share test.txt" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Download file" })
    ).not.toBeInTheDocument();
  });

  describe("in apps that save to the phone", () => {
    const originalFetch = globalThis.fetch;
    const blob = new Blob(["art"], { type: "image/png" });

    beforeEach(() => {
      mockIsCapacitor = true;
      mockCanSaveToDevice = true;
      mockSave.mockResolvedValue({
        uri: "content://media/external/images/media/1",
        collection: "images",
      });
      globalThis.fetch = jest
        .fn()
        .mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it("shows Download and Share, each named after the file", () => {
      render(
        <Download
          href="/file"
          name="art"
          extension="png"
          variant="text"
          alwaysShowText
        />
      );

      expect(
        screen.getByRole("button", { name: "Download art.png" })
      ).toHaveTextContent("Download");
      expect(
        screen.getByRole("button", { name: "Share art.png" })
      ).toHaveTextContent("Share");
      expect(screen.queryByText("Save or share")).not.toBeInTheDocument();
    });

    it("saves to the phone from Download", async () => {
      render(<Download href="/file" name="art" extension="png" />);

      await userEvent.click(
        screen.getByRole("button", { name: "Download art.png" })
      );

      await waitFor(() =>
        expect(mockSave).toHaveBeenCalledWith(blob, "art.png")
      );
      expect(mockShare).not.toHaveBeenCalled();
    });

    it("does not show the download as complete when saving fails", async () => {
      mockSave.mockRejectedValue(new Error("IO"));
      render(<Download href="/file" name="art" extension="png" />);

      await userEvent.click(
        screen.getByRole("button", { name: "Download art.png" })
      );

      await waitFor(() => expect(mockSave).toHaveBeenCalled());
      expect(
        await screen.findByRole("button", { name: "Download art.png" })
      ).toBeInTheDocument();
      expect(screen.queryByText("Complete")).not.toBeInTheDocument();
      expect(
        screen.queryByLabelText("Download complete")
      ).not.toBeInTheDocument();
    });

    it("shows the download as complete after a save", async () => {
      render(<Download href="/file" name="art" extension="png" />);

      await userEvent.click(
        screen.getByRole("button", { name: "Download art.png" })
      );

      expect(await screen.findByText("Complete")).toBeInTheDocument();
    });

    it("keeps Share mounted and focused while it runs, and never reports a share as a download", async () => {
      let finishShare!: () => void;
      mockShare.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            finishShare = resolve;
          })
      );
      render(<Download href="/file" name="art" extension="png" />);
      const shareButton = screen.getByRole("button", { name: "Share art.png" });

      await userEvent.click(shareButton);

      await waitFor(() => expect(mockShare).toHaveBeenCalled());
      expect(shareButton).toBeInTheDocument();
      expect(shareButton).toHaveFocus();
      expect(shareButton).toHaveAttribute("aria-busy", "true");
      expect(shareButton).toHaveAttribute("aria-disabled", "true");
      // The download control stays as it was rather than showing progress.
      expect(
        screen.getByRole("button", { name: "Download art.png" })
      ).toBeInTheDocument();

      await act(async () => finishShare());

      await waitFor(() =>
        expect(shareButton).toHaveAttribute("aria-busy", "false")
      );
      expect(shareButton).toHaveFocus();
      expect(screen.queryByText("Complete")).not.toBeInTheDocument();
      expect(
        screen.queryByLabelText("Download complete")
      ).not.toBeInTheDocument();
    });

    it("opens the share panel from Share", async () => {
      render(<Download href="/file" name="art" extension="png" />);

      await userEvent.click(
        screen.getByRole("button", { name: "Share art.png" })
      );

      await waitFor(() =>
        expect(mockShare).toHaveBeenCalledWith(blob, "art.png")
      );
      expect(mockSave).not.toHaveBeenCalled();
    });
  });
});
