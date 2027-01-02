import { recordWaveCompetitionPresence } from "@/helpers/waves/wave-competition-presence";
import type { ApiDropCompetitionContext } from "@/generated/models/ApiDropCompetitionContext";
import { useCompetitionDropContext } from "@/hooks/competitions/useCompetitionDrop";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { act, render, screen } from "@testing-library/react";
import Drop, { DropLocation } from "@/components/waves/drops/Drop";
import { ApiDropModerationStatus } from "@/generated/models/ApiDropModerationStatus";
import { ApiDropType } from "@/generated/models/ApiDropType";
import React from "react";

jest.mock("@/hooks/competitions/useCompetitionDrop", () => ({
  ...jest.requireActual("@/hooks/competitions/useCompetitionDrop"),
  useCompetitionDropContext: jest.fn(),
}));

let participationProps: any;
let winnerProps: any;
let waveProps: any;

jest.mock(
  "@/components/waves/drops/participation/ParticipationDrop",
  () => (props: any) => {
    participationProps = props;
    return <div data-testid="participation">{props.drop.id}</div>;
  }
);
jest.mock("@/components/waves/drops/winner/WinnerDrop", () => {
  return function MockWinnerDrop(props: any) {
    winnerProps = props;
    return <div data-testid="winner">{props.drop.id}</div>;
  };
});
jest.mock("@/components/waves/drops/WaveDrop", () => {
  return function MockWaveDrop(props: any) {
    waveProps = props;
    return <div data-testid="wave">{props.drop.id}</div>;
  };
});

const base = {
  id: "1",
  wave: { id: "wave-1" },
  author: { id: "author-1" },
  drop_type: ApiDropType.Chat,
  moderation: {
    status: ApiDropModerationStatus.Visible,
    can_view: true,
  },
} as any;

beforeEach(() => {
  participationProps = undefined;
  winnerProps = undefined;
  waveProps = undefined;
  jest.mocked(useCompetitionDropContext).mockReset();
});

function chatRow(wave: { id: string }) {
  return (fields = {}) => (
    <Drop
      drop={{ ...base, wave, ...fields }}
      previousDrop={null}
      nextDrop={null}
      showWaveInfo={false}
      activeDrop={null}
      location={DropLocation.WAVE}
      dropViewDropId={null}
      onReply={jest.fn()}
      onReplyClick={jest.fn()}
      onQuoteClick={jest.fn()}
      showReplyAndQuote={false}
    />
  );
}

it("keeps a resolved entry mounted across message edits and vote refreshes", () => {
  const wave = { id: "competition" };
  const row = chatRow(wave);
  const observer = jest.mocked(useCompetitionDropContext);
  const entryWithRating = (rating: number) => ({
    viewer: null,
    dropId: base.id,
    waveId: wave.id,
    data: {
      competition: { id: "c", wave_id: wave.id, voting: {} },
      entry: {
        id: "e",
        wave_id: wave.id,
        drop_id: base.id,
        competition_id: "c",
        status: "ACTIVE",
      },
      vote_summary: { rating },
    } as ApiDropCompetitionContext,
  });
  const initial = entryWithRating(5);
  observer.mockReturnValue(initial);
  const client = new QueryClient();
  const reference = { entry_id: "e", competition_id: "c" };
  client.setQueryData(
    [
      QueryKey.COMPETITION_DROP_CONTEXT,
      { wave_id: wave.id, drop_id: base.id, viewer: null, ...reference },
    ],
    initial.data
  );
  const content = (title: string) => (
    <QueryClientProvider client={client}>
      {row({ competition_entry: reference, title })}
    </QueryClientProvider>
  );
  const view = render(content("initial"));
  expect(waveProps).toBeUndefined();
  const original = screen.getByTestId("participation");
  expect(participationProps.drop.rating).toBe(5);
  observer.mockReturnValue(entryWithRating(10));
  view.rerender(content("edit"));
  expect(screen.getByTestId("participation")).toBe(original);
  expect(participationProps.drop).toMatchObject({ title: "edit", rating: 10 });
  observer.mockReturnValue(undefined);
  view.rerender(content("without entry"));
  expect(screen.getByTestId("wave")).toBeInTheDocument();
});

it("keeps the chat row mounted while competition observers turn on and off", () => {
  const wave = { id: "new-competition" };
  const observer = jest.mocked(useCompetitionDropContext);
  observer.mockClear();
  const row = chatRow(wave);
  const view = render(row());
  const original = screen.getByTestId("wave");
  expect(observer).toHaveBeenCalled();
  act(() => recordWaveCompetitionPresence(wave.id, false));
  observer.mockClear();
  view.rerender(row());
  expect(observer).not.toHaveBeenCalled();
  expect(screen.getByTestId("wave")).toBe(original);
  view.rerender(row({ competition_entry: { entry_id: "entry" } }));
  expect(observer).toHaveBeenCalled();
  view.rerender(row());
  observer.mockClear();
  act(() => recordWaveCompetitionPresence(wave.id, true));
  expect(observer).toHaveBeenCalled();
  expect(screen.getByTestId("wave")).toBe(original);
  observer.mockClear();
  view.rerender(row({ competition_entry: null }));
  expect(observer).not.toHaveBeenCalled();
});

it("renders chat drop", () => {
  const onDropContentClick = jest.fn();

  render(
    <Drop
      drop={base}
      previousDrop={null}
      nextDrop={null}
      showWaveInfo={false}
      activeDrop={null}
      location={DropLocation.WAVE}
      dropViewDropId={null}
      onReply={jest.fn()}
      onQuote={jest.fn()}
      onReplyClick={jest.fn()}
      onQuoteClick={jest.fn()}
      onDropContentClick={onDropContentClick}
      showReplyAndQuote={false}
    />
  );
  expect(screen.getByTestId("wave")).toBeInTheDocument();
  expect(waveProps.onDropContentClick).toBeUndefined();
});

it("keeps chat drops clickable outside wave context", () => {
  const onDropContentClick = jest.fn();

  render(
    <Drop
      drop={base}
      previousDrop={null}
      nextDrop={null}
      showWaveInfo={false}
      activeDrop={null}
      location={DropLocation.MY_STREAM}
      dropViewDropId={null}
      onReply={jest.fn()}
      onQuote={jest.fn()}
      onReplyClick={jest.fn()}
      onQuoteClick={jest.fn()}
      onDropContentClick={onDropContentClick}
      showReplyAndQuote={false}
    />
  );

  expect(screen.getByTestId("wave")).toBeInTheDocument();
  expect(waveProps.onDropContentClick).toBe(onDropContentClick);
});

it("renders winner drop", () => {
  const drop = { ...base, drop_type: ApiDropType.Winner };
  const onDropContentClick = jest.fn();

  render(
    <Drop
      drop={drop}
      previousDrop={null}
      nextDrop={null}
      showWaveInfo={false}
      activeDrop={null}
      location={DropLocation.WAVE}
      dropViewDropId={null}
      onReply={jest.fn()}
      onQuote={jest.fn()}
      onReplyClick={jest.fn()}
      onQuoteClick={jest.fn()}
      onDropContentClick={onDropContentClick}
      showReplyAndQuote={false}
    />
  );
  expect(screen.getByTestId("winner")).toBeInTheDocument();
  expect(winnerProps.onDropContentClick).toBe(onDropContentClick);
});

it("passes approve wave state to participation drop", () => {
  const drop = { ...base, drop_type: ApiDropType.Participatory };
  const onDropContentClick = jest.fn();

  render(
    <Drop
      drop={drop}
      previousDrop={null}
      nextDrop={null}
      showWaveInfo={false}
      activeDrop={null}
      location={DropLocation.WAVE}
      dropViewDropId={null}
      onReply={jest.fn()}
      onQuote={jest.fn()}
      onReplyClick={jest.fn()}
      onQuoteClick={jest.fn()}
      onDropContentClick={onDropContentClick}
      showReplyAndQuote={false}
      winningThreshold={15}
      winningThresholdMinDurationMs={120_000}
      isVotingClosed={true}
      isVotingControlsLocked={true}
    />
  );
  expect(screen.getByTestId("participation")).toBeInTheDocument();
  expect(participationProps.winningThreshold).toBe(15);
  expect(participationProps.winningThresholdMinDurationMs).toBe(120_000);
  expect(participationProps.isVotingClosed).toBe(true);
  expect(participationProps.isVotingControlsLocked).toBe(true);
  expect(participationProps.onDropContentClick).toBe(onDropContentClick);
});

it("passes embed guard props to rendered drop variants", () => {
  const guardProps = {
    embedPath: ["parent-drop"],
    quotePath: ["wave-1:1"],
    embedDepth: 2,
    maxEmbedDepth: 4,
  };
  const sharedProps = {
    previousDrop: null,
    nextDrop: null,
    showWaveInfo: false,
    activeDrop: null,
    location: DropLocation.WAVE,
    dropViewDropId: null,
    onReply: jest.fn(),
    onReplyClick: jest.fn(),
    onQuoteClick: jest.fn(),
    showReplyAndQuote: false,
    ...guardProps,
  };

  const { rerender } = render(
    <Drop drop={{ ...base, drop_type: ApiDropType.Chat }} {...sharedProps} />
  );
  expect(waveProps).toEqual(expect.objectContaining(guardProps));

  rerender(
    <Drop drop={{ ...base, drop_type: ApiDropType.Winner }} {...sharedProps} />
  );
  expect(winnerProps).toEqual(expect.objectContaining(guardProps));

  rerender(
    <Drop
      drop={{ ...base, drop_type: ApiDropType.Participatory }}
      {...sharedProps}
    />
  );
  expect(participationProps).toEqual(expect.objectContaining(guardProps));
});
