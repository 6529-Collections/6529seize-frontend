import { SingleWaveDropVotersDownload } from "@/components/waves/drop/SingleWaveDropVotersDownload";
import { render, screen } from "@testing-library/react";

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
    saveWithFeedback: jest.fn(),
  }),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: jest.fn() }),
}));

jest.mock("@/services/api/api-endpoints", () => ({
  apiUrl: (path: string) => `https://api.example${path}`,
}));

jest.mock("@/services/auth/auth.utils", () => ({
  getStagingAuth: () => null,
  getAuthJwt: () => null,
}));

jest.mock("react-use-downloader", () => ({
  __esModule: true,
  default: () => ({ download: jest.fn(), isInProgress: false, error: null }),
}));

describe("SingleWaveDropVotersDownload", () => {
  beforeEach(() => {
    mockIsCapacitor = false;
    mockCanSaveToDevice = false;
  });

  it("keeps the download labels on the web", () => {
    render(<SingleWaveDropVotersDownload dropId="drop-1" />);

    expect(
      screen.getByRole("button", { name: "Download all voters as CSV" })
    ).toHaveTextContent("Download All");
  });

  it("says Save or share in the phone apps, which open the share panel", () => {
    mockIsCapacitor = true;
    render(<SingleWaveDropVotersDownload dropId="drop-1" />);

    expect(
      screen.getByRole("button", { name: "Save or share all voters as CSV" })
    ).toHaveTextContent("Save or share");
  });

  it("offers Download All and Share in apps that save to the phone", () => {
    mockIsCapacitor = true;
    mockCanSaveToDevice = true;
    render(<SingleWaveDropVotersDownload dropId="drop-1" />);

    expect(
      screen.getByRole("button", { name: "Download all voters as CSV" })
    ).toHaveTextContent("Download All");
    // The name starts with the visible word.
    expect(
      screen.getByRole("button", { name: "Share all voters as CSV" })
    ).toHaveTextContent("Share");
    expect(screen.queryByText("Save or share")).not.toBeInTheDocument();
  });
});
