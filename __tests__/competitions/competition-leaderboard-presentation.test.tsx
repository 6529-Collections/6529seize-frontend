import { fireEvent, render, screen } from "@testing-library/react";
import CompetitionLeaderboard from "@/components/competitions/CompetitionLeaderboard";
let mockType = "RANK";
let mockCapabilities: string[] = [];
const mockResource = jest.fn();
const latestLeaderboardParams = () =>
  mockResource.mock.calls.filter((call) => call[1] === "leaderboard").at(-1)[2];
let mockDropError: { status: number } | null = null;
let mockPages = [[{ entry_id: "entry", drop_id: "drop" }]];
const mockDrop: {
  id: string;
  parts: { content: string; media: { mime_type: string; url: string }[] }[];
  rank: number;
  winning_context: { place: number; decision_time: number } | null;
} = { id: "drop", parts: [], rank: 30, winning_context: null };
jest.mock("@/contexts/CompetitionContext", () => ({
  useCompetition: () => ({
    wave: { id: "wave" },
    competition: {
      id: "comp",
      capabilities: mockCapabilities,
      type: mockType,
      lifecycle: "PUBLISHED",
      permissions: { vote: true, submit: true },
      winners: {
        max_winners: 3,
        winning_min_threshold: 100,
        winning_threshold_min_duration_ms: 5000,
      },
      decisions: { time_lock_ms: null },
      voting: { ends_at: null },
    },
  }),
}));
jest.mock("@/helpers/competition-presentation.helpers", () => ({
  ...jest.requireActual("@/helpers/competition-presentation.helpers"),
  competitionPresentationWave: () => ({
    id: "wave",
    participation: {
      authenticated_user_eligible: false,
      no_of_applications_allowed_per_participant: null,
      submission_strategy: null,
    },
    voting: {},
    wave: { type: mockType },
    metrics: { your_participation_drops_count: null },
    chat: { authenticated_user_eligible: false, enabled: true },
  }),
}));
jest.mock("@/helpers/competition.helpers", () => ({
  isMultiCompetitionEnabled: () => true,
  isCompetitionAccessError: jest.requireActual("@/helpers/competition.helpers")
    .isCompetitionAccessError,
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionResource: (
    identity: unknown,
    resource: string,
    params: unknown
  ) => {
    mockResource(identity, resource, params);
    return {
      data: {
        pages: mockPages.map((data) => ({
          data: resource === "leaderboard" ? data : [],
        })),
      },
      isPending: false,
      hasNextPage: false,
      isError: false,
    };
  },
}));
jest.mock("@/hooks/competitions/useCompetitionEntryDrops", () => ({
  useCompetitionEntryDrops: () => [
    {
      data: { drop: mockDrop },
      isError: mockDropError !== null,
      error: mockDropError,
    },
  ],
}));
jest.mock("@/hooks/competitions/useCompetitionDropNavigation", () => ({
  useCompetitionDropNavigation: () => jest.fn(),
}));
jest.mock("@/hooks/useWaveDropsLeaderboard", () => ({
  WaveDropsLeaderboardSort: {
    RANK: "RANK",
    REALTIME_VOTE: "REALTIME_VOTE",
    RATING_PREDICTION: "RATING_PREDICTION",
    TREND: "TREND",
    CREATED_AT: "CREATED_AT",
    PRICE: "PRICE",
  },
}));
jest.mock(
  "@/components/waves/leaderboard/header/WaveleaderboardHeader",
  () => ({
    WaveLeaderboardHeader: ({
      onSortChange,
      onPriceRangeChange,
      additionalActionOnly,
      onAdditionalActionChange,
    }: {
      onSortChange: (sort: string) => void;
      additionalActionOnly: boolean;
      onAdditionalActionChange?: (checked: boolean) => void;
      onPriceRangeChange?: (range: {
        minPrice: number;
        maxPrice: number;
      }) => void;
    }) => (
      <div>
        Existing toolbar
        {onAdditionalActionChange && (
          <input
            type="checkbox"
            aria-label="Additional Action"
            checked={additionalActionOnly}
            onChange={(event) => onAdditionalActionChange(event.target.checked)}
          />
        )}
        <button onClick={() => onSortChange("PRICE")}>Price</button>
        <button onClick={() => onSortChange("RATING_PREDICTION")}>
          Projected Vote
        </button>
        <button onClick={() => onSortChange("REALTIME_VOTE")}>Raw votes</button>
        {onPriceRangeChange && (
          <button
            onClick={() => onPriceRangeChange({ minPrice: 0.1, maxPrice: 2 })}
          >
            Price range
          </button>
        )}
      </div>
    ),
  })
);
jest.mock("@/components/waves/leaderboard/WaveLeaderboardTime", () => ({
  WaveLeaderboardTime: () => <div>Rank schedule</div>,
}));
jest.mock("@/components/waves/approval/WaveApprovalStatusBar", () => ({
  __esModule: true,
  default: ({ approvedCount }: { approvedCount: number }) => (
    <div>Approved: {approvedCount}</div>
  ),
}));
jest.mock(
  "@/components/waves/leaderboard/drops/DefaultWaveLeaderboardDrop",
  () => ({
    DefaultWaveLeaderboardDrop: function MockCard({
      drop,
      wave,
      winningThreshold,
      winningThresholdMinDurationMs,
    }: {
      drop: { rank: number };
      wave: unknown;
      winningThreshold: number | null;
      winningThresholdMinDurationMs: number;
    }) {
      // As the card's Edit does: open the form in the surrounding owner,
      // or, without one, in the card itself (the original bug).
      const owner = jest
        .requireActual(
          "@/components/waves/memes/submission/edit/entryEditFormOwnerContext"
        )
        .useEntryEditFormOwner();
      const [ownForm, setOwnForm] = jest.requireActual("react").useState(false);
      const EditForm = jest.requireMock(
        "@/components/waves/memes/LazyMemesArtSubmissionModal"
      ).default;
      return (
        <div>
          Rich card {winningThreshold ?? "rank"} {winningThresholdMinDurationMs}
          <span>Displayed rank {drop.rank}</span>
          <button
            type="button"
            onClick={() => (owner ? owner({ drop, wave }) : setOwnForm(true))}
          >
            Edit entry
          </button>
          {ownForm && <EditForm />}
        </div>
      );
    },
  })
);
jest.mock(
  "@/components/waves/leaderboard/grid/WaveLeaderboardGridItem",
  () => ({ WaveLeaderboardGridItem: () => <div>Standard grid card</div> })
);
jest.mock("@/components/competitions/CompetitionLoadMore", () => ({
  CompetitionLoadMore: () => null,
}));
jest.mock("@/components/competitions/CompetitionState", () => ({
  CompetitionState: () => null,
}));
// Entry editing on for every test in this file, as it will be once its API
// route is live.
jest.mock("@/components/waves/memes/submission/edit/entryEditFeature", () => ({
  isEntryEditEnabled: () => true,
}));
beforeEach(() => {
  mockType = "RANK";
  mockCapabilities = [];
  mockResource.mockClear();
  localStorage.clear();
  mockDropError = null;
  mockPages = [[{ entry_id: "entry", drop_id: "drop" }]];
  mockDrop.rank = 30;
  mockDrop.parts = [];
  mockDrop.winning_context = null;
});
it("uses the existing Rank schedule, controls and cards", () => {
  mockType = "RANK";
  render(<CompetitionLeaderboard />);
  expect(screen.getByText("Rank schedule")).toBeVisible();
  expect(screen.getByText("Existing toolbar")).toBeVisible();
  expect(screen.getByText("Rich card rank 5000")).toBeVisible();
  expect(
    screen.queryByRole("checkbox", { name: "Additional Action" })
  ).toBeNull();
});
it("scopes Additional Action filtering to Main Stage without changing sorting", () => {
  mockCapabilities = ["MAIN_STAGE"];
  render(<CompetitionLeaderboard />);
  const toggle = screen.getByRole("checkbox", { name: "Additional Action" });
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  expect(mockResource).toHaveBeenCalledWith(
    { waveId: "wave", competitionId: "comp" },
    "leaderboard",
    expect.objectContaining({
      is_additional_action_promised: "true",
      sort: "rating",
    })
  );
  fireEvent.click(screen.getByRole("button", { name: /^Price$/ }));
  expect(mockResource).toHaveBeenCalledWith(
    expect.anything(),
    "leaderboard",
    expect.objectContaining({
      is_additional_action_promised: "true",
      sort: "price",
    })
  );
  fireEvent.click(toggle);
  expect(latestLeaderboardParams()).not.toHaveProperty(
    "is_additional_action_promised"
  );
  expect(latestLeaderboardParams().sort).toBe("price");
});
it("retains loaded artwork during a temporary refresh failure but hides it when access is revoked", () => {
  const { rerender } = render(<CompetitionLeaderboard />);
  expect(screen.getByText("Rich card rank 5000")).toBeVisible();
  mockDropError = { status: 503 };
  rerender(<CompetitionLeaderboard />);
  expect(screen.getByText("Rich card rank 5000")).toBeVisible();
  mockDropError = { status: 403 };
  rerender(<CompetitionLeaderboard />);
  expect(screen.queryByText("Rich card rank 5000")).not.toBeInTheDocument();
});
it("uses the existing Approve status and threshold presentation", () => {
  mockType = "APPROVE";
  render(<CompetitionLeaderboard />);
  expect(screen.getByText("Approved: 0")).toBeVisible();
  expect(screen.queryByText("Rank schedule")).toBeNull();
  expect(screen.getByText("Rich card 100 5000")).toBeVisible();
});

jest.mock("@/components/waves/leaderboard/leaderboardRendererRegistry", () => ({
  useWaveLeaderboardRendererSet: () => ({
    LeaderboardDrop: jest.requireMock(
      "@/components/waves/leaderboard/drops/DefaultWaveLeaderboardDrop"
    ).DefaultWaveLeaderboardDrop,
  }),
}));
jest.mock(
  "@/components/waves/leaderboard/gallery/WaveLeaderboardGalleryItem",
  () => ({
    WaveLeaderboardGalleryItem: ({
      drop,
      wave,
      openFromTitle,
    }: {
      drop: { rank: number };
      wave?: unknown;
      openFromTitle?: boolean;
    }) => (
      <div>
        Displayed rank {drop.rank}
        {openFromTitle && <span>Open from artwork or title</span>}
        {wave ? <span>Grid card can edit</span> : null}
      </div>
    ),
  })
);

jest.mock(
  "@/components/waves/leaderboard/WaveLeaderboardVirtualizedRows",
  () => ({
    WaveLeaderboardVirtualizedRows: ({
      items,
      renderItem,
    }: {
      items: { entry_id: string }[];
      renderItem: (item: unknown) => React.ReactNode;
    }) => (
      <>
        {items.map((item) => (
          <div key={item.entry_id}>{renderItem(item)}</div>
        ))}
      </>
    ),
  })
);

it("keeps curation price filtering and sorting scoped to the selected competition", () => {
  mockCapabilities = ["CURATION"];
  render(<CompetitionLeaderboard />);
  fireEvent.click(screen.getByRole("button", { name: "Price range" }));
  fireEvent.click(screen.getByRole("button", { name: /^Price$/ }));
  expect(mockResource).toHaveBeenCalledWith(
    { waveId: "wave", competitionId: "comp" },
    "leaderboard",
    {
      sort: "price",
      include: "cards",
      direction: "ASC",
      price_currency: "ETH",
      min_price: "0.1",
      max_price: "2",
    }
  );
});

it("requests checkpoint projection ordering independently of raw votes and filters", () => {
  mockCapabilities = ["MAIN_STAGE"];
  render(<CompetitionLeaderboard />);
  fireEvent.click(screen.getByRole("button", { name: "Projected Vote" }));
  expect(latestLeaderboardParams().sort).toBe("decision_rating");
  expect(latestLeaderboardParams()).not.toHaveProperty("direction");
  fireEvent.click(screen.getByRole("checkbox", { name: "Additional Action" }));
  expect(latestLeaderboardParams()).toMatchObject({
    sort: "decision_rating",
    is_additional_action_promised: "true",
  });
  fireEvent.click(screen.getByRole("button", { name: "Raw votes" }));
  expect(latestLeaderboardParams().sort).toBe("real_time_rating");
});

it.each(["list", "grid", "grid_content_only"])(
  "displays projected positions across pages in %s without changing current ranks",
  (viewMode) => {
    mockCapabilities = ["MAIN_STAGE"];
    mockPages = [
      [{ entry_id: "first", drop_id: "first-drop" }],
      [
        { entry_id: "second", drop_id: "second-drop" },
        { entry_id: "third", drop_id: "third-drop" },
      ],
    ];
    localStorage.setItem(
      "competitionViewMode_wave_comp",
      JSON.stringify(viewMode)
    );
    render(<CompetitionLeaderboard />);
    expect(screen.getAllByText("Displayed rank 30")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Projected Vote" }));
    for (const rank of [1, 2, 3]) {
      expect(screen.getByText(`Displayed rank ${rank}`)).toBeVisible();
    }
    expect(mockDrop.rank).toBe(30);
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Additional Action" })
    );
    expect(screen.getByText("Displayed rank 1")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Raw votes" }));
    expect(screen.getAllByText("Displayed rank 30")).toHaveLength(3);
  }
);

it("preserves a recorded winner rank in projected view", () => {
  mockCapabilities = ["MAIN_STAGE"];
  mockDrop.winning_context = { place: 30, decision_time: 1 };
  render(<CompetitionLeaderboard />);
  fireEvent.click(screen.getByRole("button", { name: "Projected Vote" }));
  expect(screen.getByText("Displayed rank 30")).toBeVisible();
});

let mockEditFormMounts = 0;
jest.mock("@/components/waves/memes/LazyMemesArtSubmissionModal", () => {
  const { useEffect, useState } = jest.requireActual("react");
  function MockEditForm() {
    const [saved, setSaved] = useState(false);
    useEffect(() => {
      mockEditFormMounts += 1;
    }, []);
    return (
      <div role="dialog" aria-label="Edit form">
        {saved ? "Saved" : "Editing"}
        <button type="button" onClick={() => setSaved(true)}>
          Save edit
        </button>
      </div>
    );
  }
  return { __esModule: true, default: MockEditForm };
});

it("keeps an open edit form when the save moves its entry out of its row", () => {
  mockEditFormMounts = 0;
  mockPages = [
    [
      { entry_id: "edited", drop_id: "drop" },
      { entry_id: "other", drop_id: "drop" },
    ],
  ];
  const { rerender } = render(<CompetitionLeaderboard />);
  fireEvent.click(screen.getAllByRole("button", { name: "Edit entry" })[0]!);
  fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
  // The save reset the votes: the edited entry drops out of the loaded rows.
  mockPages = [[{ entry_id: "other", drop_id: "drop" }]];
  rerender(<CompetitionLeaderboard />);
  expect(screen.getByRole("dialog", { name: "Edit form" })).toHaveTextContent(
    "Saved"
  );
  expect(mockEditFormMounts).toBe(1);
});

it.each([
  ["", "image/png", "Open from artwork or title"],
  ["Read the rest", "image/png", "Standard grid card"],
  ["", "video/mp4", "Standard grid card"],
])(
  "keeps the correct grid controls for %s with %s",
  (content, mime_type, expected) => {
    mockDrop.parts = [
      { content, media: [{ mime_type, url: "https://example.com/art" }] },
    ];
    localStorage.setItem(
      "competitionViewMode_wave_comp",
      JSON.stringify("grid")
    );
    render(<CompetitionLeaderboard />);
    expect(screen.getByText(expected)).toBeInTheDocument();
    expect(screen.queryByText("Grid card can edit")).not.toBeInTheDocument();
  }
);

it("gives Main Stage grid cards the wave their Edit needs", () => {
  mockCapabilities = ["MAIN_STAGE"];
  localStorage.setItem("competitionViewMode_wave_comp", JSON.stringify("grid"));
  render(<CompetitionLeaderboard />);
  expect(screen.getByText("Grid card can edit")).toBeInTheDocument();
});
