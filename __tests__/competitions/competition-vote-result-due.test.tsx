import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { useChainWavesWriters } from "@/components/chain-waves/useChainWavesWriters";
import { CompetitionVoteForm } from "@/components/competitions/CompetitionVote";
import type { ApiCompetitionCreditBudget } from "@/generated/models/ApiCompetitionCreditBudget";
import { resultDueRefusal } from "@/lib/chain-waves/resultDue";
import {
  fetchCompetitionCredits,
  setCompetitionVote,
} from "@/services/api/competitions-api";

jest.mock("@/hooks/useWavesMovePhase", () => ({
  ...jest.requireActual("@/hooks/useWavesMovePhase"),
  useWavesWritesPaused: () => false,
}));
jest.mock("@/components/chain-waves/useChainWavesWriters", () => ({
  useChainWavesWriters: jest.fn(),
}));
jest.mock("@/components/chain-waves/settle/LazySettleResult", () => ({
  LazySettleResult: ({
    competition,
    compact,
  }: {
    readonly competition: { readonly id: string };
    readonly compact?: boolean;
  }) => (
    <p>
      Settle {competition.id}
      {compact ? " under the refusal" : ""}
    </p>
  ),
}));
jest.mock("@/components/auth/auth-session-scope", () => ({
  isAuthSessionForProfile: jest.fn(() => true),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile: { id: "viewer" },
    setToast: jest.fn(),
    requestAuth: jest.fn(async () => ({ success: true })),
  }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: "0x123", isSafeWallet: false }),
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionViewer: jest.fn(() => "viewer:self"),
}));
jest.mock("@/hooks/competitions/useCompetitionSignature", () => ({
  ...jest.requireActual("@/hooks/competitions/useCompetitionSignature"),
  useCompetitionSignatureFor: () => jest.fn(),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/helpers/competition.helpers", () => ({
  isMultiCompetitionEnabled: () => true,
  newCompetitionRequestKey: () => "request-key",
  isRejectedCompetitionCommand: () => false,
  isCompetitionAccessError: jest.requireActual("@/helpers/competition.helpers")
    .isCompetitionAccessError,
}));
jest.mock("@/services/api/competitions-api", () => ({
  fetchCompetitionCredits: jest.fn(),
  setCompetitionVote: jest.fn(),
  competitionScope: (identity: { waveId: string; competitionId: string }) => ({
    wave_id: identity.waveId,
    competition_id: identity.competitionId,
  }),
  invalidateCompetition: jest.fn(),
}));

const DUE_REFUSAL =
  "This decision's result is due and not counted yet. Anyone in the wave can count it with Settle result. Votes and entries open again once it's counted.";
const competition = {
  id: "competition",
  wave_id: "wave",
  config_version: 4,
  voting: { credit_type: "TDH_PLUS_XTDH", signature_required: false },
  permissions: { vote: true },
};
const budget = {
  competition_id: "competition",
  profile_id: "viewer",
  entry_id: "entry",
  credit_type: "TDH_PLUS_XTDH",
  credit_scope: "WAVE",
  available: 1500,
  spent: 0,
  remaining: 1500,
  current_vote: 0,
  min_vote: -1500,
  max_vote: 1500,
} as ApiCompetitionCreditBudget;
const voteButtonName = /^Vote (?:[+-][\d,]+|0) TDH \+ XTDH$/;

/** A chain vote that fails with `failure`, from the vote form. */
async function voteWith(failure: unknown) {
  jest.mocked(useChainWavesWriters).mockReturnValue({
    vote: jest.fn(async () => {
      throw failure;
    }),
    pollBallot: jest.fn(),
    waveRating: jest.fn(),
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <CompetitionVoteForm
        competition={competition as never}
        entryId="entry"
        dropId="drop"
        disabled={false}
      />
    </QueryClientProvider>
  );
  const input = await screen.findByRole("spinbutton", { name: "Your vote" });
  fireEvent.change(input, { target: { value: "25" } });
  fireEvent.click(screen.getByRole("button", { name: voteButtonName }));
  return screen.findByRole("alert");
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(fetchCompetitionCredits).mockResolvedValue(budget);
});

it("says the result is due and offers Settle result right under it", async () => {
  const alert = await voteWith(resultDueRefusal());
  expect(alert).toHaveTextContent(DUE_REFUSAL);
  expect(alert.nextElementSibling).toBe(
    screen.getByText("Settle competition under the refusal")
  );
  expect(setCompetitionVote).not.toHaveBeenCalled();
});

it("offers it for the chain's own RESULT_PENDING too", async () => {
  const alert = await voteWith(
    new Error("0x2601 RESULT_PENDING, detail 0")
  );
  expect(alert).toHaveTextContent(DUE_REFUSAL);
  expect(
    screen.getByText("Settle competition under the refusal")
  ).toBeInTheDocument();
});

it("offers nothing more for another refusal", async () => {
  await voteWith(new Error("0x2604 VOTING_CLOSED, detail 0"));
  expect(screen.queryByText(/^Settle competition/)).not.toBeInTheDocument();
});
