import WaveDropPoll from "@/components/waves/drops/poll/WaveDropPoll";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropPoll } from "@/generated/models/ApiDropPoll";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import {
  fetchDropPollOptionVotersV2,
  fetchDropV2ById,
  voteDropPollV2,
} from "@/services/api/wave-drops-v2-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";

const mockRequestAuth = jest.fn();
const mockSetToast = jest.fn();
const mockProcessIncomingDrop = jest.fn();

let mockConnectedProfile: { readonly handle: string } | null = null;
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    requestAuth: mockRequestAuth,
    setToast: mockSetToast,
    connectedProfile: mockConnectedProfile,
  }),
}));

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActionsOptional: () => ({
    processIncomingDrop: mockProcessIncomingDrop,
  }),
}));

jest.mock("@/contexts/wave/WaveEligibilityContext", () => ({
  useWaveEligibility: () => ({
    getEligibility: () => null,
  }),
}));

jest.mock("@/components/utils/tooltip/UserProfileTooltipWrapper", () => ({
  __esModule: true,
  default: ({ children }: { readonly children: ReactElement }) => (
    <>{children}</>
  ),
}));

jest.mock("@/components/ipfs/IPFSContext", () => ({
  resolveIpfsUrlSync: (url: string) => url,
}));

jest.mock("@/services/api/wave-drops-v2-api", () => ({
  fetchDropV2ById: jest.fn(),
  voteDropPollV2: jest.fn(),
  fetchDropPollOptionVotersV2: jest.fn(),
}));

jest.mock("@/hooks/useNearViewport", () => ({
  useNearViewport: () => true,
}));

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesWritesPaused: jest.fn(() => false),
  useChainWavesActive: jest.fn(() => false),
  usePollClosedByMove: jest.fn(() => null),
}));
jest.mock("@/components/chain-waves/useChainWavesWriters", () => ({
  useChainWavesWriters: jest.fn(() => null),
}));

const voteDropPollV2Mock = voteDropPollV2 as jest.MockedFunction<
  typeof voteDropPollV2
>;
const fetchDropPollOptionVotersV2Mock =
  fetchDropPollOptionVotersV2 as jest.MockedFunction<
    typeof fetchDropPollOptionVotersV2
  >;

const createPoll = (overrides: Partial<ApiDropPoll> = {}): ApiDropPoll => ({
  id: "poll-1",
  options: [
    {
      option_no: 1,
      option_string: "First",
      votes: 2,
    },
    {
      option_no: 2,
      option_string: "Second",
      votes: 1,
    },
  ],
  voted: [],
  multichoice: false,
  anonymous: false,
  only_droppers_can_respond: false,
  closing_time: Date.now() + 60_000,
  is_open: true,
  ...overrides,
});

interface CreateDropOptions {
  readonly canChat?: boolean;
}

const createDrop = (
  poll: ApiDropPoll,
  { canChat = true }: CreateDropOptions = {}
): ApiDrop =>
  ({
    id: "drop-1",
    wave: {
      id: "wave-1",
      name: "Wave 1",
      authenticated_user_eligible_to_chat: canChat,
    },
    poll,
  }) as unknown as ApiDrop;

const renderPoll = (poll: ApiDropPoll, options: CreateDropOptions = {}) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const renderResult = render(
    <QueryClientProvider client={queryClient}>
      <WaveDropPoll drop={createDrop(poll, options)} />
    </QueryClientProvider>
  );

  return {
    ...renderResult,
    queryClient,
    rerenderPoll: (nextPoll: ApiDropPoll) =>
      renderResult.rerender(
        <QueryClientProvider client={queryClient}>
          <WaveDropPoll drop={createDrop(nextPoll, options)} />
        </QueryClientProvider>
      ),
  };
};

describe("WaveDropPoll", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequestAuth.mockResolvedValue({ success: true });
    fetchDropPollOptionVotersV2Mock.mockResolvedValue({
      data: [],
      count: 0,
      page: 1,
      next: false,
    });
  });

  it("keeps the viewer's selection across lower totals and ignores another poll", async () => {
    const phase = jest.requireMock("@/hooks/useWavesMovePhase");
    const fetchDrop = jest.mocked(fetchDropV2ById);
    const base = createPoll({ voted: [1] });
    const result = (votes: number, id = base.id) =>
      createDrop(
        createPoll({
          id,
          options: base.options.map((option) =>
            option.option_no === 1 ? { ...option, votes } : option
          ),
        })
      );
    phase.useChainWavesActive.mockReturnValue(true);
    fetchDrop.mockResolvedValue(result(9));
    try {
      const { queryClient } = renderPoll(base);
      expect(await screen.findByText("9 votes")).toBeInTheDocument();
      const refresh = () =>
        queryClient.refetchQueries({
          queryKey: [QueryKey.DROP, "chain-poll", "drop-1"],
        });

      fetchDrop.mockResolvedValue(result(4));
      await refresh();
      expect(await screen.findByText("4 votes")).toBeInTheDocument();
      expect(screen.getByText("Voted")).toBeInTheDocument();

      fetchDrop.mockResolvedValue(result(88, "another-poll"));
      await refresh();
      expect(await screen.findByText("2 votes")).toBeInTheDocument();
      expect(screen.queryByText("88 votes")).not.toBeInTheDocument();
      expect(screen.getByText("Voted")).toBeInTheDocument();
    } finally {
      phase.useChainWavesActive.mockReturnValue(false);
      fetchDrop.mockReset();
    }
  });

  it("defaults to voting view and offers results when the user has not voted", () => {
    renderPoll(createPoll());

    expect(screen.getByLabelText("First")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "View results" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit vote" })).toBeNull();
  });

  it("shows results without submitting a vote when the user has not voted", async () => {
    renderPoll(createPoll());

    await userEvent.click(screen.getByRole("button", { name: "View results" }));

    expect(screen.queryByRole("radio", { name: "First" })).toBeNull();
    expect(screen.getByText("2 votes")).toBeInTheDocument();
    expect(screen.getByText("67%")).toBeInTheDocument();
    expect(screen.getByText("1 vote")).toBeInTheDocument();
    expect(screen.getByText("33%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Vote" })).toBeInTheDocument();
    expect(voteDropPollV2Mock).not.toHaveBeenCalled();
  });

  it("returns to voting from results when an open poll is unanswered", async () => {
    renderPoll(createPoll());

    await userEvent.click(screen.getByRole("button", { name: "View results" }));
    await userEvent.click(screen.getByRole("button", { name: "Vote" }));

    expect(screen.getByRole("radio", { name: "First" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "View results" })
    ).toBeInTheDocument();
    expect(voteDropPollV2Mock).not.toHaveBeenCalled();
  });

  it("shows results with the paused line while ballots move to the 6529 Network", () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    try {
      renderPoll(createPoll());

      expect(screen.queryByRole("radio", { name: "First" })).toBeNull();
      expect(screen.getByText("2 votes")).toBeInTheDocument();
      expect(
        screen.getByText("Paused for the move to the 6529 Network.")
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Vote" })).toBeNull();
      expect(voteDropPollV2Mock).not.toHaveBeenCalled();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
    }
  });

  it("tells the author why the post can't be edited or deleted while its wave moves", () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    mockConnectedProfile = { handle: "me" };
    const queryClient = new QueryClient();
    const post = (handle: string) =>
      ({
        ...createDrop(createPoll()),
        author: { handle },
      }) as unknown as ApiDrop;
    const line =
      "A post with a poll can't be edited or deleted on this site in a wave that moves to the 6529 Network.";
    try {
      const { unmount } = render(
        <QueryClientProvider client={queryClient}>
          <WaveDropPoll drop={post("me")} />
        </QueryClientProvider>
      );
      expect(screen.getByText(line)).toBeInTheDocument();
      unmount();
      render(
        <QueryClientProvider client={queryClient}>
          <WaveDropPoll drop={post("someone-else")} />
        </QueryClientProvider>
      );
      expect(screen.queryByText(line)).toBeNull();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
      mockConnectedProfile = null;
    }
  });

  it.each([
    [
      "an admin who can delete posts",
      { authenticated_user_admin: true, admin_drop_deletion_enabled: true },
      {},
      true,
    ],
    [
      "an admin who can't delete posts",
      { authenticated_user_admin: true, admin_drop_deletion_enabled: false },
      {},
      false,
    ],
    [
      "a reply moderator, on a reply",
      { authenticated_user_can_delete_replies: true },
      { reply_to: { drop_id: "parent" } },
      true,
    ],
    [
      "a reply moderator, on a post that isn't a reply",
      { authenticated_user_can_delete_replies: true },
      {},
      false,
    ],
  ])(
    "tells %s why the post can't be deleted while its wave moves",
    (_who, waveRights, postExtra, shown) => {
      const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
      wavesMove.useWavesWritesPaused.mockReturnValue(true);
      mockConnectedProfile = { handle: "moderator" };
      const base = createDrop(createPoll()) as unknown as {
        readonly wave: Record<string, unknown>;
      };
      const post = {
        ...base,
        ...postExtra,
        author: { handle: "someone-else" },
        wave: { ...base.wave, ...waveRights },
      } as unknown as ApiDrop;
      const line =
        "A post with a poll can't be edited or deleted on this site in a wave that moves to the 6529 Network.";
      try {
        render(
          <QueryClientProvider client={new QueryClient()}>
            <WaveDropPoll drop={post} />
          </QueryClientProvider>
        );
        expect(screen.queryByText(line) !== null).toBe(shown);
      } finally {
        wavesMove.useWavesWritesPaused.mockReturnValue(false);
        mockConnectedProfile = null;
      }
    }
  );

  it("sends the ballot to the 6529 Network once waves have moved there", async () => {
    const writers = jest.requireMock(
      "@/components/chain-waves/useChainWavesWriters"
    );
    const pollBallot = jest.fn().mockResolvedValue(undefined);
    writers.useChainWavesWriters.mockReturnValue({ pollBallot });
    try {
      const { queryClient } = renderPoll(createPoll());
      const invalidate = jest.spyOn(queryClient, "invalidateQueries");
      await userEvent.click(screen.getByRole("radio", { name: "Second" }));

      await waitFor(() =>
        expect(pollBallot).toHaveBeenCalledWith({
          pollId: "poll-1",
          optionNumbers: [2],
        })
      );
      await waitFor(() =>
        expect(invalidate).toHaveBeenCalledWith({
          queryKey: [QueryKey.DROP, "chain-poll", "drop-1"],
        })
      );
      expect(mockRequestAuth).not.toHaveBeenCalled();
      expect(voteDropPollV2Mock).not.toHaveBeenCalled();
    } finally {
      writers.useChainWavesWriters.mockReturnValue(null);
    }
  });

  it("keeps unrestricted polls voteable when the viewer cannot chat", () => {
    renderPoll(createPoll(), { canChat: false });

    expect(screen.getByRole("radio", { name: "First" })).toBeInTheDocument();
    expect(screen.queryByText("2 votes")).not.toBeInTheDocument();
  });

  it("shows results only for restricted polls when the viewer cannot chat", () => {
    renderPoll(
      createPoll({
        only_droppers_can_respond: true,
      }),
      { canChat: false }
    );

    expect(
      screen.queryByRole("radio", { name: "First" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /View voters for First/ })
    ).toBeInTheDocument();
    expect(voteDropPollV2Mock).not.toHaveBeenCalled();
  });

  it("does not show change vote for restricted polls when the viewer cannot chat", () => {
    renderPoll(
      createPoll({
        only_droppers_can_respond: true,
        voted: [1],
      }),
      { canChat: false }
    );

    expect(
      screen.queryByRole("button", { name: "Change vote" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Voted")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /View voters for First.*Your vote/ })
    ).toBeInTheDocument();
  });

  it("shows results without fetching voters until an option expands", async () => {
    fetchDropPollOptionVotersV2Mock.mockResolvedValue({
      data: [
        {
          id: "identity-1",
          handle: "alice",
          primary_address: "0x0000000000000000000000000000000000000001",
          level: 1,
          classification: ApiProfileClassification.Pseudonym,
          badges: {},
          pfp: "https://example.com/alice.png",
        },
      ],
      count: 1,
      page: 1,
      next: false,
    });

    renderPoll(
      createPoll({
        is_open: false,
        closing_time: Date.now() - 60_000,
      })
    );

    const firstOption = screen.getByRole("button", {
      name: /View voters for First/,
    });

    expect(screen.getByText("2 votes")).toBeInTheDocument();
    expect(screen.getByText("67%")).toBeInTheDocument();
    expect(screen.getByText("1 vote")).toBeInTheDocument();
    expect(screen.getByText("33%")).toBeInTheDocument();
    expect(fetchDropPollOptionVotersV2Mock).not.toHaveBeenCalled();

    await userEvent.hover(firstOption);
    firstOption.focus();

    expect(fetchDropPollOptionVotersV2Mock).not.toHaveBeenCalled();

    await userEvent.click(firstOption);

    expect(fetchDropPollOptionVotersV2Mock).toHaveBeenCalledTimes(1);
    expect(fetchDropPollOptionVotersV2Mock).toHaveBeenCalledWith(
      expect.objectContaining({
        dropId: "drop-1",
        optionNo: 1,
        page: 1,
        pageSize: 20,
      })
    );
    expect(await screen.findByText("alice")).toBeInTheDocument();
    expect(await screen.findByAltText("alice's avatar")).toBeInTheDocument();
  });

  it("does not expose voter expansion for anonymous polls", () => {
    renderPoll(
      createPoll({
        anonymous: true,
        is_open: false,
        closing_time: Date.now() - 60_000,
      })
    );

    expect(screen.getByText("2 votes")).toBeInTheDocument();
    expect(screen.getByText("67%")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /View voters for First/ })
    ).not.toBeInTheDocument();
    expect(fetchDropPollOptionVotersV2Mock).not.toHaveBeenCalled();
  });

  it("submits a vote and switches to results", async () => {
    const poll = createPoll();
    const updatedPoll = createPoll({ voted: [2] });
    voteDropPollV2Mock.mockResolvedValueOnce(createDrop(updatedPoll));

    const { queryClient } = renderPoll(poll);
    const invalidateQueriesSpy = jest.spyOn(queryClient, "invalidateQueries");

    await userEvent.click(screen.getByLabelText("Second"));

    await waitFor(() => {
      expect(voteDropPollV2Mock).toHaveBeenCalledWith({
        drop: createDrop(poll),
        options: [2],
      });
    });
    expect(invalidateQueriesSpy).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE_POLLS],
    });
    expect(
      await screen.findByRole("button", { name: "Change vote" })
    ).toBeInTheDocument();
    expect(mockProcessIncomingDrop).toHaveBeenCalled();
  });

  it("keeps the user's selected option when a websocket poll update has a stale vote", async () => {
    const poll = createPoll();
    const updatedPoll = createPoll({ voted: [2] });
    const websocketPoll = createPoll({
      options: [
        {
          option_no: 1,
          option_string: "First",
          votes: 3,
        },
        {
          option_no: 2,
          option_string: "Second",
          votes: 2,
        },
      ],
      voted: [1],
    });
    voteDropPollV2Mock.mockResolvedValueOnce(createDrop(updatedPoll));

    const { rerenderPoll } = renderPoll(poll);

    await userEvent.click(screen.getByLabelText("Second"));

    expect(
      await screen.findByRole("button", { name: "Change vote" })
    ).toBeInTheDocument();

    rerenderPoll(websocketPoll);

    expect(
      screen.getByRole("button", { name: "Change vote" })
    ).toBeInTheDocument();
    expect(screen.getByText("Voted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /First/ })).not.toHaveClass(
      "tw-border-iron-600"
    );
    expect(screen.getByRole("button", { name: /Second/ })).toHaveClass(
      "tw-border-iron-600"
    );
    expect(
      screen.queryByRole("button", { name: "Submit vote" })
    ).not.toBeInTheDocument();
  });

  it("shows a poll still open when its wave moved as closed then, with no vote", () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    const freezeAt = Date.now() - 60 * 60_000;
    // After the switch-on, in a wave that moved: paused, and closed by the move.
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    wavesMove.usePollClosedByMove.mockReturnValue(freezeAt);
    try {
      // 6529.io's copy still shows it open, closing later.
      const poll = createPoll();
      renderPoll(poll);

      expect(wavesMove.usePollClosedByMove.mock.calls[0][0]).toEqual(poll);
      expect(screen.getByText(/^Closed /)).toBeInTheDocument();
      expect(screen.queryByText(/^Closes /)).toBeNull();
      expect(
        screen.getByText(
          "This poll closed when the wave moved to the 6529 Network."
        )
      ).toBeInTheDocument();
      expect(screen.queryByRole("radio", { name: "First" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Vote" })).toBeNull();
      expect(
        screen.queryByText("Paused for the move to the 6529 Network.")
      ).toBeNull();
      expect(voteDropPollV2Mock).not.toHaveBeenCalled();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
      wavesMove.usePollClosedByMove.mockReturnValue(null);
    }
  });

  it("keeps closed polls in results view only", () => {
    renderPoll(
      createPoll({
        is_open: false,
        closing_time: Date.now() - 60_000,
      })
    );

    expect(screen.queryByLabelText("First")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Vote" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /First/ })).toBeInTheDocument();
  });
});
