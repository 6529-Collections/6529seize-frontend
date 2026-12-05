import { SingleWaveDropVotersDownload } from "@/components/waves/drop/SingleWaveDropVotersDownload";
import { render, screen } from "@testing-library/react";

let mockIsCapacitor = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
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
});
