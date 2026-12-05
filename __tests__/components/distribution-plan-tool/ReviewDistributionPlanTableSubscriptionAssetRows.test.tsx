import { AirdropAssetRow } from "@/components/distribution-plan-tool/review-distribution-plan/table/ReviewDistributionPlanTableSubscriptionAssetRows";
import type { DistributionOverview } from "@/generated/models/DistributionOverview";
import { render, screen } from "@testing-library/react";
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

function renderRow() {
  render(
    <AirdropAssetRow
      phase="artist"
      overview={overview}
      loadingCount={false}
      downloading={false}
      onDownload={jest.fn()}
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
});
