import { ApiCompetitionLifecycle } from "@/generated/models/ApiCompetitionLifecycle";
import { SingleWaveDropInfoDetails } from "@/components/waves/drop/SingleWaveDropInfoDetails";
import { render, screen, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { ApiDropCompetitionContext } from "@/generated/models/ApiDropCompetitionContext";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useCompetitionDrop } from "@/hooks/competitions/useCompetitionDrop";
import CompetitionAwareDropVote from "@/components/competitions/CompetitionAwareDropVote";
import { fetchDropCompetitionContext } from "@/services/api/competitions-api";

jest.mock("@/components/waves/drop/SingleWaveDropVoters", () => ({
  SingleWaveDropVoters: () => null,
}));
jest.mock("@/components/waves/drop/SingleWaveDropLogs", () => ({
  SingleWaveDropLogs: () => null,
}));
jest.mock("@/components/waves/drop/SingleWaveDropTechnicalDetails", () => ({
  SingleWaveDropTechnicalDetails: () => null,
}));
jest.mock("@/components/waves/drop/DropVoteDistribution", () => () => null);
let mockSession: string | null = "first";
jest.mock("@/hooks/useProfileQueryViewer", () => ({
  useProfileQueryViewer: () => mockSession,
  PENDING_PROFILE_QUERY_VIEWER: "pending",
}));
jest.mock("@/services/auth/profile-query-viewer", () => ({
  getCurrentProfileQueryViewer: () => mockSession,
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionViewer: () => (mockSession ? "viewer:self" : null),
}));
jest.mock("@/hooks/competitions/useWaveMayHaveCompetitionEntries", () => ({
  useWaveMayHaveCompetitionEntries: () => true,
}));
jest.mock("@/services/api/competitions-api", () => ({
  ...jest.requireActual("@/services/api/competitions-api"),
  fetchDropCompetitionContext: jest.fn(),
}));
jest.mock("@/components/competitions/CompetitionVote", () => ({
  CompetitionVoteForm: ({ drop }: { readonly drop: ExtendedDrop }) => (
    <div>Editor {drop.context_profile_context?.rating}</div>
  ),
}));
jest.mock(
  "@/components/competitions/CompetitionVoteWithReply",
  () => () => null
);
jest.mock("@/components/voting/VoteModeControl", () => ({
  VoteModeControl: () => null,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
const read = jest.mocked(fetchDropCompetitionContext);
const original = {
  id: "drop",
  wave: { id: "wave" },
  parts: [],
  context_profile_context: { rating: -3 },
  rating: 12,
  top_raters: [],
  raters_count: 0,
} as unknown as ExtendedDrop;
function snapshot(value?: number | null) {
  return {
    competition: {
      id: "decision",
      wave_id: "wave",
      chain_id: "chain-decision",
      computed_phase: "VOTING_OPEN",
      lifecycle: "PUBLISHED",
      config_version: 1,
      type: "RANK",
      stays_on_site: false,
      permissions: { view: true, vote: true },
      voting: {},
    },
    entry: {
      id: "entry",
      chain_id: "chain-entry",
      submitter: { id: "author" },
      wave_id: "wave",
      competition_id: "decision",
      drop_id: "drop",
      status: "ACTIVE",
      won_at: null,
      config_version: 1,
    },
    vote_summary: {
      user_vote: 12,
      completed_user_vote: value,
      rating: 16,
      realtime_rating: 16,
      rating_prediction: 16,
      raters_count: 1,
      top_raters: [{ profile: { id: "top" }, rating: 16 }],
      rank: 3,
    },
  } as unknown as ApiDropCompetitionContext;
}
function Detail() {
  const drop = useCompetitionDrop(original, { loadDetail: true });
  return (
    <>
      <SingleWaveDropInfoDetails
        drop={drop}
        voteSummary={{ status: "disabled" }}
      />
      <CompetitionAwareDropVote drop={drop} fallback={null} />
    </>
  );
}
beforeEach(() => {
  mockSession = "first";
  read.mockReset();
});
function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const tree = () => (
    <QueryClientProvider client={client}>
      <Detail />
    </QueryClientProvider>
  );
  const view = render(tree());
  return {
    client,
    reopen: () => view.rerender(tree()),
    refresh: () =>
      act(async () => {
        await client.refetchQueries({
          queryKey: [QueryKey.COMPETITION_DROP_CONTEXT],
        });
      }),
  };
}
it.each([0, -10, 27])(
  "keeps the completed vote %i separate from the editor through rollback",
  async (value) => {
    read.mockResolvedValue(snapshot(value));
    const { refresh } = mount();
    await screen.findByText("Editor 12");
    await screen.findByText(
      `Your vote is ${value} in the latest completed block. The editor uses your finalized vote of 12.`
    );
    expect(read).toHaveBeenCalledTimes(1);
    read.mockResolvedValue(snapshot());
    await refresh();
    await waitFor(() =>
      expect(screen.queryByText(/latest completed block/)).toBeNull()
    );
    expect(screen.getByText("Editor 12")).toBeInTheDocument();
  }
);
it("drops a prior viewer's detail immediately and never flashes it on returning to that viewer", async () => {
  read.mockResolvedValue(snapshot(0));
  const { reopen } = mount();
  await screen.findByText(/latest completed block/);
  read.mockImplementation(() => new Promise(() => {}));
  mockSession = "second";
  reopen();
  expect(screen.queryByText(/latest completed block/)).toBeNull();
  mockSession = "first";
  reopen();
  expect(screen.queryByText(/latest completed block/)).toBeNull();
});
it.each([12, NaN, 1.25, Number.MAX_SAFE_INTEGER + 1, null])(
  "does not claim a change for an equal or unusable completed amount %s",
  async (value) => {
    read.mockResolvedValue(snapshot(value));
    mount();
    await screen.findByText("Editor 12");
    expect(screen.queryByText(/latest completed block/)).toBeNull();
  }
);

it.each(["legacy", "closed", "unconfirmed", "anonymous", "version", "no view"])(
  "does not label the personal amount as completed for %s",
  async (reason) => {
    const context = snapshot(42);
    if (!context.competition || !context.entry)
      throw new Error("Missing test context");
    switch (reason) {
      case "legacy":
        context.competition.legacy_origin = true;
        break;
      case "closed":
        context.competition.lifecycle = ApiCompetitionLifecycle.Ended;
        break;
      case "unconfirmed":
        context.entry.chain_id = null;
        break;
      case "anonymous":
        context.entry.submitter.is_anonymous = true;
        break;
      case "version":
        context.entry.config_version++;
        break;
      case "no view":
        context.competition.permissions.view = false;
        break;
    }
    read.mockResolvedValue(context);
    mount();
    await screen.findByText("Editor 12");
    expect(screen.queryByText(/latest completed block/)).toBeNull();
  }
);
