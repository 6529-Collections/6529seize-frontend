import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import MyStreamWaveTabsLeaderboard from "@/components/brain/my-stream/MyStreamWaveTabsLeaderboard";
import { BrainView } from "@/components/brain/mobile/brainMobileViews";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { CompetitionNavigationContext } from "@/contexts/CompetitionNavigationContext";

import { MyStreamWaveTab } from "@/types/waves.types";

let mockOpenMainStageWaveId: string | null = null;
jest.mock("@/components/brain/ContentTabContext", () => ({
  useContentTab: () => ({
    registeredWaveId: "current",
    openMainStageWaveId: mockOpenMainStageWaveId,
    availableTabs: [MyStreamWaveTab.LEADERBOARD],
  }),
}));

jest.mock("@/hooks/useWaveTimers", () => ({
  useWaveNavigationPhases: () => ({
    isReady: true,
    voting: { isCompleted: mockCompleted },
    decisions: { firstDecisionDone: mockFirstDecision },
  }),
}));

const mockApproveLabels = {
  approvals: "Proposals",
  approved: "Approved",
};

jest.mock("@/hooks/waves/useWaveMetadata", () => ({
  useApproveWaveCustomTabLabels: () => mockApproveLabels,
  useWaveSubmissionButtonLabel: () => "Drop",
  useWaveSubmissionButtonLabelOverride: () => null,
}));

let mockCompleted = false;
let mockFirstDecision = false;

function renderComponent(view: BrainView = BrainView.DEFAULT, props: any = {}) {
  const onViewChange = jest.fn();
  const registerTabRef = jest.fn();
  const {
    wave = { wave: { type: ApiWaveType.Rank } },
    flat = false,
    nativeCompetition = null,
    ...restProps
  } = props;
  render(
    <CompetitionNavigationContext.Provider
      value={{ flat, nativeCompetition }}
    >
      <MyStreamWaveTabsLeaderboard
        wave={wave as any}
        activeView={view}
        onViewChange={onViewChange}
        registerTabRef={registerTabRef}
        {...restProps}
      />
    </CompetitionNavigationContext.Provider>
  );
  return { onViewChange, registerTabRef };
}

describe("MyStreamWaveTabsLeaderboard", () => {
  beforeEach(() => {
    mockOpenMainStageWaveId = null;
    mockCompleted = false;
    mockFirstDecision = false;
    mockApproveLabels.approvals = "Proposals";
    mockApproveLabels.approved = "Approved";
  });

  it.each([
    ["current", "Leaderboard"],
    ["previous", "Submissions"],
  ])(
    "uses only the current wave's open Main Stage signal (%s)",
    (registered, label) => {
      mockCompleted = true;
      mockOpenMainStageWaveId = registered;
      renderComponent(BrainView.DEFAULT, {
        wave: { id: "current", wave: { type: ApiWaveType.Rank } },
      });
      expect(screen.getByRole("button", { name: label })).toBeVisible();
    }
  );

  it("shows leaderboard tab when voting ongoing", () => {
    const { registerTabRef } = renderComponent(BrainView.LEADERBOARD);
    const leaderboardTab = screen.getByText("Leaderboard");
    expect(leaderboardTab).toHaveClass("tw-font-medium");
    expect(leaderboardTab).not.toHaveClass("tw-font-semibold");
    expect(registerTabRef).toHaveBeenCalledWith(
      BrainView.LEADERBOARD,
      expect.any(HTMLButtonElement)
    );
    expect(screen.queryByText("Winners")).toBeNull();
  });

  it("shows winners tab after first decision", async () => {
    mockFirstDecision = true;
    const { onViewChange } = renderComponent();
    const button = screen.getByText("Winners");
    expect(button).toBeInTheDocument();
    await userEvent.click(button);
    expect(onViewChange).toHaveBeenCalledWith(BrainView.WINNERS);
  });

  it("keeps completed native ranks on Submissions even with a Leaderboard tab", async () => {
    mockCompleted = true;
    const { onViewChange } = renderComponent(BrainView.SUBMISSIONS, {
      wave: { id: "current", wave: { type: ApiWaveType.Rank } },
      flat: true,
      nativeCompetition: { id: "completed" },
    });

    const button = screen.getByRole("button", { name: "Submissions" });
    expect(button).toHaveAttribute("aria-current", "true");
    await userEvent.click(button);
    expect(onViewChange).toHaveBeenCalledWith(BrainView.SUBMISSIONS);
  });

  it("hides leaderboard when voting completed", () => {
    mockCompleted = true;
    renderComponent();
    expect(screen.queryByText("Leaderboard")).toBeNull();
    expect(screen.getByText("Submissions")).toBeInTheDocument();
  });

  it("selects submissions for a completed flat legacy competition URL", () => {
    mockCompleted = true;
    renderComponent(BrainView.LEADERBOARD, { flat: true });
    expect(screen.getByRole("button", { name: "Submissions" })).toHaveAttribute(
      "aria-current",
      "true"
    );
  });

  it("renders injected content between leaderboard and winners", () => {
    mockFirstDecision = true;
    renderComponent(BrainView.DEFAULT, {
      renderAfterLeaderboard: <button type="button">Sales</button>,
    });

    expect(
      screen.getAllByRole("button").map((button) => button.textContent)
    ).toEqual(["Leaderboard", "Sales", "Winners"]);
  });

  it("routes the primary tab to submissions when voting completed", async () => {
    mockCompleted = true;
    const { onViewChange, registerTabRef } = renderComponent();
    const button = screen.getByText("Submissions");

    expect(registerTabRef).toHaveBeenCalledWith(
      BrainView.SUBMISSIONS,
      expect.any(HTMLButtonElement)
    );

    await userEvent.click(button);
    expect(onViewChange).toHaveBeenCalledWith(BrainView.SUBMISSIONS);
  });

  it("uses approval labels for approve waves", async () => {
    mockCompleted = true;
    const { onViewChange, registerTabRef } = renderComponent(
      BrainView.DEFAULT,
      { wave: { wave: { type: ApiWaveType.Approve } } }
    );

    const approvalsButton = screen.getByText("Proposals");
    const approvedButton = screen.getByText("Approved");

    expect(registerTabRef).toHaveBeenCalledWith(
      BrainView.LEADERBOARD,
      expect.any(HTMLButtonElement)
    );
    expect(screen.queryByText("Submissions")).toBeNull();

    await userEvent.click(approvalsButton);
    expect(onViewChange).toHaveBeenCalledWith(BrainView.LEADERBOARD);

    await userEvent.click(approvedButton);
    expect(onViewChange).toHaveBeenCalledWith(BrainView.WINNERS);
  });

  it("uses custom approval labels for approve waves", () => {
    mockApproveLabels.approvals = "Candidates";
    mockApproveLabels.approved = "Selected";
    mockCompleted = true;

    renderComponent(BrainView.DEFAULT, {
      wave: { wave: { type: ApiWaveType.Approve } },
    });

    expect(screen.getByText("Candidates")).toBeInTheDocument();
    expect(screen.getByText("Selected")).toBeInTheDocument();
    expect(screen.queryByText("Proposals")).toBeNull();
    expect(screen.queryByText("Approved")).toBeNull();
  });
});
