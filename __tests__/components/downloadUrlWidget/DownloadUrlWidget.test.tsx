import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DownloadUrlWidget from "@/components/downloadUrlWidget/DownloadUrlWidget";

const mockDownload = jest.fn();
const mockUseDownloader = jest.fn();

jest.mock("react-use-downloader", () => ({
  __esModule: true,
  default: (...args: any[]) => mockUseDownloader(...args),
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
      await save();
      return true;
    },
  }),
}));

const mockShare = jest.fn();
const mockSave = jest.fn();
jest.mock("@/helpers/capacitorBlobDownload.helpers", () => ({
  shareFetchedBlobInNativeApp: (...args: unknown[]) => mockShare(...args),
  saveFetchedBlobToDeviceInNativeApp: (...args: unknown[]) => mockSave(...args),
}));

jest.mock("@/services/auth/auth.utils", () => ({
  getStagingAuth: () => "stag",
  getAuthJwt: () => "jwtToken",
}));

describe("DownloadUrlWidget", () => {
  beforeEach(() => {
    mockIsCapacitor = false;
    mockCanSaveToDevice = false;
    mockShare.mockReset();
    mockSave.mockReset();
    mockDownload.mockClear();
    mockUseDownloader.mockClear();
  });

  it("passes headers and triggers download on click", async () => {
    mockUseDownloader.mockReturnValue({
      download: mockDownload,
      isInProgress: false,
    });
    render(
      <DownloadUrlWidget preview="Download" url="/file" name="file.pdf" />
    );
    expect(mockUseDownloader).toHaveBeenCalledWith({
      headers: { "x-6529-auth": "stag", Authorization: "Bearer jwtToken" },
    });
    const button = screen.getByRole("button");
    await userEvent.click(button);
    expect(mockDownload).toHaveBeenCalledWith("/file", "file.pdf");
  });

  it("shows spinner and disables button when in progress", async () => {
    mockUseDownloader.mockReturnValue({
      download: mockDownload,
      isInProgress: true,
    });
    render(
      <DownloadUrlWidget preview="Download" url="/file" name="file.pdf" />
    );
    const button = screen.getByRole("button");
    expect(button).toBeDisabled();
    expect(screen.getByText("Downloading")).toBeInTheDocument();
    await userEvent.click(button);
    expect(mockDownload).not.toHaveBeenCalled();
  });

  it("keeps the given label on the web", () => {
    mockUseDownloader.mockReturnValue({
      download: mockDownload,
      isInProgress: false,
    });
    render(
      <DownloadUrlWidget
        preview="Download"
        nativePreview="Phone label"
        url="/file"
        name="file.pdf"
      />
    );
    expect(
      screen.getByRole("button", { name: "Download" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Phone label")).not.toBeInTheDocument();
  });

  it("says Save or share in the phone apps, which open the share panel", () => {
    mockIsCapacitor = true;
    mockUseDownloader.mockReturnValue({
      download: mockDownload,
      isInProgress: false,
    });
    render(
      <DownloadUrlWidget preview="Download" url="/file" name="file.pdf" />
    );
    expect(
      screen.getByRole("button", { name: "Save or share" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Download")).not.toBeInTheDocument();
  });

  it("uses the phone-app label it is given", () => {
    mockIsCapacitor = true;
    mockUseDownloader.mockReturnValue({
      download: mockDownload,
      isInProgress: false,
    });
    render(
      <DownloadUrlWidget
        preview="Download Page"
        nativePreview="Save or share page"
        url="/file"
        name="file.pdf"
      />
    );
    expect(
      screen.getByRole("button", { name: "Save or share page" })
    ).toBeInTheDocument();
  });

  it("offers Download and Share in apps that save to the phone", async () => {
    const originalFetch = globalThis.fetch;
    const blob = new Blob(["csv"], { type: "text/csv" });
    globalThis.fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, blob: () => Promise.resolve(blob) });
    try {
      mockIsCapacitor = true;
      mockCanSaveToDevice = true;
      mockSave.mockResolvedValue({
        uri: "content://downloads/1",
        collection: "downloads",
      });
      mockUseDownloader.mockReturnValue({
        download: mockDownload,
        isInProgress: false,
      });
      render(
        <DownloadUrlWidget
          preview="Download Page"
          nativePreview="Save or share page"
          sharePreview="Share page"
          url="/file"
          name="file.csv"
        />
      );

      expect(screen.queryByText("Save or share page")).not.toBeInTheDocument();
      await userEvent.click(
        screen.getByRole("button", { name: "Download Page" })
      );
      await waitFor(() =>
        expect(mockSave).toHaveBeenCalledWith(blob, "file.csv")
      );
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Share page" })).toBeEnabled()
      );
      await userEvent.click(screen.getByRole("button", { name: "Share page" }));
      await waitFor(() =>
        expect(mockShare).toHaveBeenCalledWith(blob, "file.csv")
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
