import { AirdropAssetRow } from "@/components/distribution-plan-tool/review-distribution-plan/table/ReviewDistributionPlanTableSubscriptionAssetRows";
import type { DistributionOverview } from "@/generated/models/DistributionOverview";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

let mockIsCapacitor = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
}));

jest.mock("@/components/waves/drops/DropActionTooltip", () => ({
  __esModule: true,
  default: ({
    content,
    children,
  }: {
    readonly content: ReactNode;
    readonly children: ReactNode;
  }) => (
    <div data-testid="tooltip" data-tooltip={String(content)}>
      {children}
    </div>
  ),
}));

const overview = {
  artist_airdrops_addresses: 2,
  artist_airdrops_count: 3,
} as DistributionOverview;

function renderRow({
  onDownload = jest.fn(),
  onShare,
}: {
  readonly onDownload?: () => void;
  readonly onShare?: (() => void) | undefined;
} = {}) {
  render(
    <AirdropAssetRow
      phase="artist"
      overview={overview}
      loadingCount={false}
      downloading={false}
      onDownload={onDownload}
      onShare={onShare}
      viewing={false}
      uploading={false}
      onView={jest.fn()}
      onUpload={jest.fn()}
    />
  );
}

describe("AirdropAssetRow download", () => {
  beforeEach(() => {
    mockIsCapacitor = false;
  });

  it("keeps the CSV download labels on the web", () => {
    renderRow();

    expect(
      screen.getByRole("button", { name: "Download Artist Airdrops CSV" })
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByTestId("tooltip")
        .map((tooltip) => tooltip.dataset["tooltip"])
    ).toContain("Download CSV");
  });

  it("says Save or share in the phone apps, which open the share panel", () => {
    mockIsCapacitor = true;
    renderRow();

    expect(
      screen.getByRole("button", {
        name: "Save or share Artist Airdrops CSV",
      })
    ).toBeInTheDocument();
    const tooltips = screen
      .getAllByTestId("tooltip")
      .map((tooltip) => tooltip.dataset["tooltip"]);
    expect(tooltips).toContain("Save or share");
    expect(tooltips).not.toContain("Download CSV");
  });

  it("offers Download and Share in apps that save to the phone", () => {
    mockIsCapacitor = true;
    const onDownload = jest.fn();
    const onShare = jest.fn();
    renderRow({ onDownload, onShare });

    fireEvent.click(
      screen.getByRole("button", { name: "Download Artist Airdrops CSV" })
    );
    // The name starts with the visible tooltip word.
    fireEvent.click(
      screen.getByRole("button", { name: "Share Artist Airdrops CSV" })
    );
    expect(onDownload).toHaveBeenCalledTimes(1);
    expect(onShare).toHaveBeenCalledTimes(1);
    const tooltips = screen
      .getAllByTestId("tooltip")
      .map((tooltip) => tooltip.dataset["tooltip"]);
    expect(tooltips).toEqual(expect.arrayContaining(["Download CSV", "Share"]));
    expect(tooltips).not.toContain("Save or share");
  });
});
