import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useCompetitionDrop,
  applyCompetitionDropSummary,
} from "@/hooks/competitions/useCompetitionDrop";
import {
  fetchDropCompetitionContext,
  invalidateCompetition,
} from "@/services/api/competitions-api";
import { fetchCompetitionEntryDrop } from "@/services/api/competition-entry-drops-api";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { ApiDropCompetitionContext } from "@/generated/models/ApiDropCompetitionContext";
import type { ReactNode } from "react";
import { ApiCompetitionEntryStatus } from "@/generated/models/ApiCompetitionEntryStatus";
import { SingleWaveDrop } from "@/components/waves/drop/SingleWaveDrop";
import { recordWaveCompetitionPresence } from "@/helpers/waves/wave-competition-presence";

jest.mock("@/helpers/competition.helpers", () => ({
  isMultiCompetitionEnabled: () => true,
}));
jest.mock("@/components/waves/drop/singleWaveDropRendererRegistry", () => ({
  useWaveSingleWaveDropRendererSet: () => ({
    SingleWaveDrop: ({ drop: renderedDrop }: { drop: ExtendedDrop }) => (
      <div>
        {renderedDrop.drop_type} {renderedDrop.rating}
      </div>
    ),
  }),
}));

jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionViewer: () => "viewer:self",
}));
jest.mock("@/services/api/competitions-api", () => ({
  ...jest.requireActual("@/services/api/competitions-api"),
  fetchDropCompetitionContext: jest.fn(),
}));
jest.mock("@/services/api/competition-entry-drops-api");
const drop = {
  id: "drop",
  drop_type: "CHAT",
  wave: { id: "wave", voting_credit_type: "TDH" },
  rating: 0,
  raters_count: 0,
  top_raters: [],
  context_profile_context: { rating: 0, reaction: "heart" },
} as unknown as ExtendedDrop;
const context = {
  competition: {
    id: "competition",
    wave_id: "wave",
    voting: {
      credit_type: "TDH_PLUS_XTDH",
      credit_scope: "WAVE",
      starts_at: 1,
      ends_at: 9999999999999,
    },
  },
  entry: {
    id: "entry",
    wave_id: "wave",
    competition_id: "competition",
    drop_id: "drop",
    status: "ACTIVE",
    submitted_at: 10,
    rank: null,
    won_at: null,
  },
  vote_summary: {
    rating: 120,
    realtime_rating: 200,
    rating_prediction: 200,
    raters_count: 2,
    user_vote: -30,
    rank: 4,
    top_raters: [{ rating: 230, profile: { id: "voter" } }],
  },
} as ApiDropCompetitionContext;

it("projects competition totals, current user vote, rank and credit type into the existing card fields", () => {
  const result = applyCompetitionDropSummary(drop, context);
  expect(result).toMatchObject({
    rating: 120,
    realtime_rating: 200,
    rating_prediction: 200,
    raters_count: 2,
    rank: 4,
    competition_id: "competition",
    drop_type: "PARTICIPATORY",
    context_profile_context: { rating: -30, reaction: "heart" },
    wave: { id: "wave", voting_credit_type: "TDH_PLUS_XTDH" },
  });
  expect(result.top_raters).toEqual(context.vote_summary?.top_raters);
  expect(drop.rating).toBe(0);
});
it("preserves the old rendering data when there is no native competition", () => {
  expect(
    applyCompetitionDropSummary(drop, { competition: null, entry: null })
  ).toBe(drop);
});
it("uses scoped winner state when the frozen old GET still describes shared chat content", () => {
  expect(
    applyCompetitionDropSummary(drop, {
      ...context,
      entry: {
        ...context.entry!,
        status: ApiCompetitionEntryStatus.Winner,
        rank: 2,
        won_at: 99,
      },
    })
  ).toMatchObject({
    drop_type: "WINNER",
    winning_context: { place: 2, decision_time: 99 },
  });
});
it("preserves the original primary winner awards supplied by the frozen GET", () => {
  const winner = {
    ...drop,
    winning_context: {
      place: 2,
      decision_time: 99,
      awards: [{ description: "Original award" }],
    },
  } as unknown as ExtendedDrop;
  const result = applyCompetitionDropSummary(winner, {
    ...context,
    entry: { ...context.entry!, status: ApiCompetitionEntryStatus.Winner },
  });
  expect(result.winning_context).toBe(winner.winning_context);
});
it.each([
  { rank: null, won_at: 99 },
  { rank: 2, won_at: null },
  { rank: 0, won_at: 99 },
])("keeps CHAT when winner provenance is incomplete (%s)", (provenance) => {
  expect(
    applyCompetitionDropSummary(drop, {
      ...context,
      entry: {
        ...context.entry!,
        status: ApiCompetitionEntryStatus.Winner,
        ...provenance,
      },
    })
  ).toBe(drop);
});
it("clears stale winner presentation when the scoped entry is active", () => {
  const formerWinner = {
    ...drop,
    winning_context: { place: 1, decision_time: 99, awards: [] },
  } as ExtendedDrop;
  expect(
    applyCompetitionDropSummary(formerWinner, context).winning_context
  ).toBeUndefined();
});
it("never promotes CHAT from another competition, wave, drop or an absent entry", () => {
  for (const entry of [
    null,
    { ...context.entry!, drop_id: "other" },
    { ...context.entry!, wave_id: "other" },
    { ...context.entry!, competition_id: "other" },
  ]) {
    expect(applyCompetitionDropSummary(drop, { ...context, entry })).toBe(drop);
  }
});
it("skips ordinary chat, batches feed entries, and loads standalone context separately", async () => {
  jest.mocked(fetchDropCompetitionContext).mockClear();
  jest.mocked(fetchCompetitionEntryDrop).mockResolvedValue({
    competition: context.competition!,
    entry: context.entry!,
    vote_summary: context.vote_summary!,
    awards: [],
    original: drop,
  });
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const ordinary = { ...drop, id: "ordinary", competition_entry: null };
  const submission = {
    ...drop,
    competition_entry: { competition_id: "competition", entry_id: "entry" },
  };
  const { result } = renderHook(
    () => [useCompetitionDrop(ordinary), useCompetitionDrop(submission)],
    { wrapper }
  );
  await waitFor(() => expect(result.current[1]?.rating).toBe(120));
  expect(result.current[0]).toBe(ordinary);
  expect(result.current[1]?.drop_type).toBe("PARTICIPATORY");
  expect(fetchDropCompetitionContext).not.toHaveBeenCalled();
  expect(fetchCompetitionEntryDrop).toHaveBeenCalledWith(
    { waveId: "wave", competitionId: "competition" },
    "viewer:self",
    "entry",
    "drop",
    expect.any(AbortSignal),
    { wave: drop.wave, original: submission }
  );
  jest.mocked(fetchDropCompetitionContext).mockResolvedValue({
    ...context,
    vote_summary: { ...context.vote_summary!, rating: 250 },
  });
  const { result: detail } = renderHook(
    () => useCompetitionDrop(submission, { loadDetail: true }),
    { wrapper }
  );
  await waitFor(() => expect(detail.current.rating).toBe(250));
  expect(result.current[1]?.rating).toBe(120);
});

it("refreshes the card when competition votes are invalidated", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  jest.mocked(fetchDropCompetitionContext).mockResolvedValue(context);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useCompetitionDrop(drop), { wrapper });
  await waitFor(() => expect(result.current.rating).toBe(120));
  expect(result.current.competition_context).toEqual({
    viewer: "viewer:self",
    waveId: "wave",
    dropId: "drop",
    data: context,
  });
  jest.mocked(fetchDropCompetitionContext).mockResolvedValue({
    ...context,
    vote_summary: { ...context.vote_summary!, rating: 250, user_vote: 100 },
  });
  await invalidateCompetition(client, {
    waveId: "wave",
    competitionId: "competition",
  });
  await waitFor(() => expect(result.current.rating).toBe(250));
  expect(result.current.context_profile_context?.rating).toBe(100);
  expect(result.current.competition_context?.data.vote_summary?.user_vote).toBe(
    100
  );
});
describe("waves without a competition", () => {
  // The presence store lives for the page session, so each case uses its own wave.
  const dropIn = (waveId: string) =>
    ({ ...drop, wave: { ...drop.wave, id: waveId } }) as ExtendedDrop;
  const contextIn = (waveId: string) =>
    ({
      ...context,
      competition: { ...context.competition!, wave_id: waveId },
      entry: { ...context.entry!, wave_id: waveId },
    }) as ApiDropCompetitionContext;

  beforeEach(() => {
    jest.mocked(fetchDropCompetitionContext).mockReset();
  });

  const renderDropIn = (waveId: string, inList = true) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const waveDrop = dropIn(waveId);
    return {
      waveDrop,
      ...renderHook(
        () =>
          useCompetitionDrop(waveDrop, {
            skipInWavesWithoutCompetition: inList,
          }),
        { wrapper }
      ),
    };
  };

  it("makes no per-drop lookup once the wave is known to have none", () => {
    recordWaveCompetitionPresence("wave-without", false);
    const { result, waveDrop } = renderDropIn("wave-without");
    expect(fetchDropCompetitionContext).not.toHaveBeenCalled();
    expect(result.current).toBe(waveDrop);
  });

  it("still looks up drops when the wave is unknown or has a competition", async () => {
    jest
      .mocked(fetchDropCompetitionContext)
      .mockImplementation((waveId) => Promise.resolve(contextIn(waveId)));
    const unknown = renderDropIn("wave-unknown");
    await waitFor(() => expect(unknown.result.current.rating).toBe(120));

    recordWaveCompetitionPresence("wave-with", true);
    const known = renderDropIn("wave-with");
    await waitFor(() => expect(known.result.current.rating).toBe(120));
    expect(fetchDropCompetitionContext).toHaveBeenCalledTimes(2);
  });

  it("starts looking up a mounted drop when its wave gains a competition", async () => {
    jest
      .mocked(fetchDropCompetitionContext)
      .mockImplementation((waveId) => Promise.resolve(contextIn(waveId)));
    recordWaveCompetitionPresence("wave-gains", false);
    const { result } = renderDropIn("wave-gains");
    expect(fetchDropCompetitionContext).not.toHaveBeenCalled();
    act(() => recordWaveCompetitionPresence("wave-gains", true));
    await waitFor(() => expect(result.current.rating).toBe(120));
  });

  it("always looks up a drop outside a list", async () => {
    jest
      .mocked(fetchDropCompetitionContext)
      .mockImplementation((waveId) => Promise.resolve(contextIn(waveId)));
    recordWaveCompetitionPresence("wave-single", false);
    const { result } = renderDropIn("wave-single", false);
    await waitFor(() => expect(result.current.rating).toBe(120));
  });

  it("keeps looking up after a late report that the wave has none", async () => {
    jest
      .mocked(fetchDropCompetitionContext)
      .mockImplementation((waveId) => Promise.resolve(contextIn(waveId)));
    recordWaveCompetitionPresence("wave-late", true);
    // A feed page requested before the competition existed resolves afterwards.
    recordWaveCompetitionPresence("wave-late", false);
    const { result } = renderDropIn("wave-late");
    await waitFor(() => expect(result.current.rating).toBe(120));
  });

  it("ignores a report that omits the flag", () => {
    recordWaveCompetitionPresence("wave-omitted", false);
    recordWaveCompetitionPresence("wave-omitted", undefined);
    renderDropIn("wave-omitted");
    expect(fetchDropCompetitionContext).not.toHaveBeenCalled();
  });
});

it("resolves scoped submission data before rendering a drop deep link", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  jest.mocked(fetchDropCompetitionContext).mockResolvedValue(context);
  render(
    <QueryClientProvider client={client}>
      <SingleWaveDrop
        drop={{ ...drop, competition_entry: null }}
        onClose={jest.fn()}
      />
    </QueryClientProvider>
  );
  expect(await screen.findByText("PARTICIPATORY 120")).toBeInTheDocument();
});

it("carries winner history availability through the competition summary", () => {
  const winnerContext = {
    ...context,
    entry: {
      ...context.entry!,
      status: ApiCompetitionEntryStatus.Winner,
      rank: 1,
      won_at: 100,
    },
    vote_summary: {
      ...context.vote_summary!,
      raters_count: 0,
      voters_count_available: false,
    },
  };
  expect(applyCompetitionDropSummary(drop, winnerContext)).toMatchObject({
    voters_count_available: false,
  });
});

it.each([0, -11, 22])(
  "keeps the finalized editor and credit separate from completed vote %i",
  (value) => {
    const snapshot = {
      ...context,
      vote_summary: { ...context.vote_summary!, completed_user_vote: value },
    };
    const result = applyCompetitionDropSummary(drop, snapshot);
    expect(result.context_profile_context?.rating).toBe(-30);
    expect(result.context_profile_context?.reaction).toBe("heart");
    expect(snapshot.vote_summary.completed_user_vote).toBe(value);
    expect(result.rank).toBe(4);
    expect(drop.context_profile_context?.rating).toBe(0);
  }
);
