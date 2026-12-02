import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { WaveWinners } from "@/components/waves/winners/WaveWinners";
import { useWaveDecisions } from "@/hooks/waves/useWaveDecisions";
import { useWave } from "@/hooks/useWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { FULL_APPROVAL_WAVE_DECISIONS_PAGE_SIZE } from "@/hooks/waves/useWaveDecisions";

jest.mock("@/hooks/waves/useWaveDecisions", () => ({
  FULL_APPROVAL_WAVE_DECISIONS_PAGE_SIZE: 2000,
  useWaveDecisions: jest.fn(),
}));
jest.mock("@/hooks/useWave");
jest.mock("@/hooks/waves/useWaveProposalCardPresentation", () => ({
  useWaveProposalCardPresentation: () => mockProposalCardPresentation,
}));
jest.mock("@/hooks/waves/useWaveMetadata", () => ({
  useWaveOutcomeVisibility: () => mockOutcomesVisible,
  useWaveSubmissionButtonLabelOverride: () => null,
}));
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ winnersViewStyle: {} }),
}));
let mockChainWavesActive = false;
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => mockChainWavesActive,
}));
jest.mock("@/components/chain-waves/settle/LazySettleResult", () => ({
  LazySettleResult: ({ wave: shown }: { readonly wave: { readonly id: string } }) => (
    <div data-testid="settle">{shown.id}</div>
  ),
}));

const Timeline = jest.fn(() => <div data-testid="timeline" />);
const Podium = jest.fn(() => <div data-testid="podium" />);
const Drops = jest.fn(() => <div data-testid="drops" />);

jest.mock("@/components/waves/winners/WaveWinnersTimeline", () => ({
  WaveWinnersTimeline: (p: any) => Timeline(p),
}));
jest.mock("@/components/waves/winners/podium/WaveWinnersPodium", () => ({
  WaveWinnersPodium: (p: any) => Podium(p),
}));
jest.mock("@/components/waves/winners/drops/WaveWinnersDrops", () => ({
  WaveWinnersDrops: (p: any) => Drops(p),
}));

const wave = { id: "w1", wave: { type: ApiWaveType.Rank } } as any;
let mockOutcomesVisible = true;
let mockProposalCardPresentation = "default";

describe("WaveWinners", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainWavesActive = false;
    mockOutcomesVisible = true;
    mockProposalCardPresentation = "default";
  });

  it("renders timeline when multi decision", () => {
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: true },
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [],
      isFetching: false,
      isLoadingAllPages: false,
    });
    render(<WaveWinners wave={wave} onDropClick={jest.fn()} />);
    expect(Timeline).toHaveBeenCalled();
  });

  it("uses quorum compact content for quorum multi-decision rank waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: true },
      isQuorumWave: true,
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [],
      isFetching: false,
      isLoadingAllPages: false,
    });

    render(<WaveWinners wave={wave} onDropClick={jest.fn()} />);

    expect(Timeline).toHaveBeenCalledWith(
      expect.objectContaining({
        contentPresentation: "quorumCompact",
      })
    );
  });

  it("renders podium and drops for single decision", () => {
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: false },
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [{ winners: [] }],
      isFetching: false,
      isLoadingAllPages: false,
    });
    render(<WaveWinners wave={wave} onDropClick={jest.fn()} />);
    expect(Podium).toHaveBeenCalledWith(
      expect.not.objectContaining({
        showVoteDetails: expect.anything(),
      })
    );
    expect(Drops).toHaveBeenCalled();
  });

  it("does not gate podium vote details by memes waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: false },
      isMemesWave: true,
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [{ winners: [] }],
      isFetching: false,
      isLoadingAllPages: false,
    });

    render(<WaveWinners wave={wave} onDropClick={jest.fn()} />);

    expect(Podium).toHaveBeenCalledWith(
      expect.not.objectContaining({
        showVoteDetails: expect.anything(),
      })
    );
  });

  it("renders approved drops for approve waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: true },
      isQuorumWave: false,
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [
        {
          decision_time: 1,
          winners: [{ drop: { id: "older" }, place: 1, awards: [] }],
        },
        {
          decision_time: 2,
          winners: [{ drop: { id: "newer" }, place: 2, awards: [] }],
        },
      ],
      isFetching: false,
      isLoadingAllPages: false,
    });
    render(
      <WaveWinners
        wave={{ ...wave, wave: { type: ApiWaveType.Approve } }}
        onDropClick={jest.fn()}
      />
    );

    expect(Timeline).not.toHaveBeenCalled();
    expect(Podium).not.toHaveBeenCalled();
    expect(Drops).toHaveBeenCalledWith(
      expect.objectContaining({
        isApprovalWave: true,
        emptyMessage: "No drops approved yet",
        winners: [
          { drop: { id: "newer" }, place: 2, awards: [] },
          { drop: { id: "older" }, place: 1, awards: [] },
        ],
      })
    );
    expect(useWaveDecisions).toHaveBeenCalledWith({
      waveId: "w1",
      wave: { ...wave, wave: { type: ApiWaveType.Approve } },
      enabled: true,
      loadAllPages: true,
      pageSize: FULL_APPROVAL_WAVE_DECISIONS_PAGE_SIZE,
    });
  });

  it("uses proposal cards for approved drops in an opted-in standard wave", () => {
    mockProposalCardPresentation = "proposalCard";
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: true },
      isQuorumWave: false,
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [
        {
          decision_time: 1,
          winners: [{ drop: { id: "d1" }, place: 1, awards: [] }],
        },
      ],
      isFetching: false,
      isLoadingAllPages: false,
    });

    render(
      <WaveWinners
        wave={{ ...wave, wave: { type: ApiWaveType.Approve } }}
        onDropClick={jest.fn()}
      />
    );

    expect(Drops).toHaveBeenCalledWith(
      expect.objectContaining({
        contentPresentation: "proposalCard",
        isApprovalWave: true,
      })
    );
  });

  it("uses quorum compact content for quorum approve waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: true },
      isQuorumWave: true,
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [
        {
          decision_time: 1,
          winners: [{ drop: { id: "d1" }, place: 1, awards: [] }],
        },
      ],
      isFetching: false,
      isLoadingAllPages: false,
    });

    render(
      <WaveWinners
        wave={{ ...wave, wave: { type: ApiWaveType.Approve } }}
        onDropClick={jest.fn()}
      />
    );

    expect(Drops).toHaveBeenCalledWith(
      expect.objectContaining({
        contentPresentation: "quorumCompact",
        isApprovalWave: true,
      })
    );
  });

  it("uses quorum compact content for quorum single-decision rank waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: false },
      isQuorumWave: true,
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [
        {
          winners: [{ drop: { id: "d1" }, place: 1 }],
        },
      ],
      isFetching: false,
      isLoadingAllPages: false,
    });

    render(<WaveWinners wave={wave} onDropClick={jest.fn()} />);

    expect(Drops).toHaveBeenCalledWith(
      expect.objectContaining({
        contentPresentation: "quorumCompact",
      })
    );
  });

  it("passes hidden outcome visibility to podium and drops", () => {
    mockOutcomesVisible = false;
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: false },
      isQuorumWave: false,
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [
        {
          winners: [{ drop: { id: "d1" }, place: 1 }],
        },
      ],
      isFetching: false,
      isLoadingAllPages: false,
    });

    render(<WaveWinners wave={wave} onDropClick={jest.fn()} />);

    expect(Podium).toHaveBeenCalledWith(
      expect.objectContaining({
        outcomesVisible: false,
      })
    );
    expect(Drops).toHaveBeenCalledWith(
      expect.objectContaining({
        outcomesVisible: false,
      })
    );
  });

  it("shows approve-wave full-load error instead of partial drops", () => {
    const fetchNextPage = jest.fn();
    const refetch = jest.fn();
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: true },
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [{ winners: [{ drop: { id: "partial" } }] }],
      isFetching: false,
      isLoadingAllPages: false,
      isLoadingAllPagesError: true,
      fetchNextPage,
      refetch,
      hasNextPage: true,
    });

    render(
      <WaveWinners
        wave={{ ...wave, wave: { type: ApiWaveType.Approve } }}
        onDropClick={jest.fn()}
      />
    );

    expect(
      screen.getByText("Unable to load approved drops.")
    ).toBeInTheDocument();
    expect(Drops).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(fetchNextPage).toHaveBeenCalledTimes(1);
    expect(refetch).not.toHaveBeenCalled();
  });

  it("refetches approve winners when full-load error has no next page", () => {
    const fetchNextPage = jest.fn();
    const refetch = jest.fn();
    (useWave as jest.Mock).mockReturnValue({
      decisions: { multiDecision: true },
    });
    (useWaveDecisions as jest.Mock).mockReturnValue({
      decisionPoints: [{ winners: [{ drop: { id: "partial" } }] }],
      isFetching: false,
      isLoadingAllPages: false,
      isLoadingAllPagesError: true,
      fetchNextPage,
      refetch,
      hasNextPage: false,
    });

    render(
      <WaveWinners
        wave={{ ...wave, wave: { type: ApiWaveType.Approve } }}
        onDropClick={jest.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(refetch).toHaveBeenCalledTimes(1);
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  describe("settling a due result on the 6529 Network", () => {
    beforeEach(() => {
      (useWave as jest.Mock).mockReturnValue({
        decisions: { multiDecision: false },
      });
      (useWaveDecisions as jest.Mock).mockReturnValue({
        decisionPoints: [{ winners: [] }],
        isFetching: false,
        isLoadingAllPages: false,
      });
    });

    it("checks for a due result once the wave's results are on the 6529 Network", () => {
      mockChainWavesActive = true;
      render(<WaveWinners wave={wave} onDropClick={jest.fn()} />);
      expect(screen.getByTestId("settle")).toHaveTextContent("w1");
    });

    it("doesn't check before then, or for an approval wave", () => {
      const { rerender } = render(
        <WaveWinners wave={wave} onDropClick={jest.fn()} />
      );
      expect(screen.queryByTestId("settle")).not.toBeInTheDocument();
      mockChainWavesActive = true;
      rerender(
        <WaveWinners
          wave={{ ...wave, wave: { type: ApiWaveType.Approve } }}
          onDropClick={jest.fn()}
        />
      );
      expect(screen.queryByTestId("settle")).not.toBeInTheDocument();
    });
  });
});
