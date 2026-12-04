import { render, screen } from "@testing-library/react";
import CompetitionRules from "@/components/competitions/CompetitionRules";
import CompetitionWinners from "@/components/competitions/CompetitionWinners";

const RUNNER_NOTE =
  "6529.io doesn't settle results in your wave. When a result is ready, you or anyone in the wave settles it with one transaction.";

let mockChainWavesActive = true;
const mockCompetition = {
  id: "comp",
  wave_id: "wave",
  type: "RANK",
  capabilities: [] as string[],
  presentation: [],
  permissions: { administer: true },
  participation: {
    starts_at: null,
    ends_at: null,
    signature_required: false,
    max_entries_per_participant: 1,
    anonymous_submissions: false,
    required_media: [],
    required_metadata: [],
    terms: null,
  },
  voting: {
    credit_type: "TDH",
    credit_scope: "WAVE",
    credit_category: null,
    signature_required: false,
    max_votes_per_identity_to_entry: null,
    forbid_negative_votes: false,
    starts_at: null,
    ends_at: null,
  },
  decisions: { time_lock_ms: 0, max_winners: 3, next_decision_time: null },
};

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => mockChainWavesActive,
}));
jest.mock("@/contexts/CompetitionContext", () => ({
  useCompetition: () => ({
    wave: { id: "wave" },
    competition: mockCompetition,
  }),
}));
jest.mock("@/components/chain-waves/settle/LazySettleResult", () => ({
  LazySettleResult: ({
    competition,
  }: {
    readonly competition?: { readonly id: string };
  }) => <p>settle {competition?.id}</p>,
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionResource: () => ({
    data: { pages: [{ data: [] }] },
    isPending: false,
    isError: false,
  }),
}));
jest.mock("@/hooks/competitions/useCompetitionEntryDrops", () => ({
  useCompetitionEntryDrops: () => [],
}));
jest.mock("@/hooks/competitions/useCompetitionDropNavigation", () => ({
  useCompetitionDropNavigation: () => jest.fn(),
}));
jest.mock("@/hooks/waves/useWaveProposalCardPresentation", () => ({
  useWaveProposalCardPresentation: () => "default",
}));
jest.mock("@/helpers/competition-presentation.helpers", () => ({
  competitionPresentationWave: () => ({ wave: { decisions_strategy: null } }),
  competitionAward: (value: unknown) => value,
}));
jest.mock("@/components/waves/winners/podium/WaveWinnersPodium", () => ({
  WaveWinnersPodium: () => null,
}));
jest.mock("@/components/waves/winners/drops/WaveWinnersDrops", () => ({
  WaveWinnersDrops: () => null,
}));
jest.mock("@/components/competitions/CompetitionLoadMore", () => ({
  CompetitionLoadMore: () => null,
}));
jest.mock("@/components/competitions/CompetitionOverview", () => () => null);
jest.mock("@/components/competitions/CompetitionOutcomes", () => () => null);
jest.mock("@/components/competitions/CompetitionAccess", () => () => null);
jest.mock(
  "@/components/competitions/CompetitionApprovalThresholds",
  () => () => null
);

beforeEach(() => {
  mockChainWavesActive = true;
  mockCompetition.type = "RANK";
  mockCompetition.permissions.administer = true;
});

describe("a decision's results on the 6529 Network", () => {
  it("checks the decision for a due result to settle", () => {
    render(<CompetitionWinners />);
    expect(screen.getByText("settle comp")).toBeInTheDocument();
  });

  it("doesn't check before results move there, or for an approval decision", () => {
    mockChainWavesActive = false;
    const { rerender } = render(<CompetitionWinners />);
    expect(screen.queryByText("settle comp")).not.toBeInTheDocument();
    mockChainWavesActive = true;
    mockCompetition.type = "APPROVE";
    rerender(<CompetitionWinners />);
    expect(screen.queryByText("settle comp")).not.toBeInTheDocument();
  });
});

describe("the note for the wave's runners", () => {
  it("tells a runner that 6529.io doesn't settle the wave's results", () => {
    render(<CompetitionRules />);
    expect(screen.getByText(RUNNER_NOTE)).toBeInTheDocument();
  });

  it("isn't shown to others, before the move, or for an approval decision", () => {
    mockCompetition.permissions.administer = false;
    const { rerender } = render(<CompetitionRules />);
    expect(screen.queryByText(RUNNER_NOTE)).not.toBeInTheDocument();
    mockCompetition.permissions.administer = true;
    mockChainWavesActive = false;
    rerender(<CompetitionRules />);
    expect(screen.queryByText(RUNNER_NOTE)).not.toBeInTheDocument();
    mockChainWavesActive = true;
    mockCompetition.type = "APPROVE";
    rerender(<CompetitionRules />);
    expect(screen.queryByText(RUNNER_NOTE)).not.toBeInTheDocument();
  });
});
