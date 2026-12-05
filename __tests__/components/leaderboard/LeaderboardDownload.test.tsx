import LeaderboardFooter from "@/components/leaderboard/LeaderboardDownload";
import { render, screen } from "@testing-library/react";

let mockIsCapacitor = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
}));

jest.mock("react-use-downloader", () => ({
  __esModule: true,
  default: () => ({ download: jest.fn(), isInProgress: false, error: null }),
}));

jest.mock("@/services/auth/auth.utils", () => ({
  getStagingAuth: () => null,
  getAuthJwt: () => null,
}));

function renderFooter() {
  render(
    <LeaderboardFooter
      url="https://api.example/leaderboard?page_size=50"
      totalResults={10}
      page={1}
      pageSize={50}
      setPage={jest.fn()}
    />
  );
}

describe("LeaderboardFooter downloads", () => {
  beforeEach(() => {
    mockIsCapacitor = false;
  });

  it("keeps the download labels on the web", () => {
    renderFooter();

    expect(
      screen.getByRole("button", { name: "Download Page" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download All Pages" })
    ).toBeInTheDocument();
  });

  it("says Save or share in the phone apps, which open the share panel", () => {
    mockIsCapacitor = true;
    renderFooter();

    expect(
      screen.getByRole("button", { name: "Save or share page" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save or share all pages" })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Download/)).not.toBeInTheDocument();
  });
});
