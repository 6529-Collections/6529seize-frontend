import type WebBrainLeftSidebarWave from "@/components/brain/left-sidebar/web/WebBrainLeftSidebarWave";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import {
  act,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import WebUnifiedWavesListWaves from "@/components/brain/left-sidebar/web/WebUnifiedWavesListWaves";
import { SIDEBAR_SUBWAVE_ROW_EXIT_CLEANUP_MS } from "@/hooks/useAnimatedSidebarWaveRows";
import { useVirtualizedWaves } from "@/hooks/useVirtualizedWaves";
import { useShowFollowingWaves } from "@/hooks/useShowFollowingWaves";
import { useSeizeSettingsOptional } from "@/contexts/SeizeSettingsContext";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { createMockMinimalWave } from "@/__tests__/utils/mockFactories";

const mockOpenWave = jest.fn();
let mockIsTouchDevice = false;
let mockAuthResult = {
  connectedProfile: { handle: "alice" } as { readonly handle: string } | null,
  activeProfileProxy: null,
};

jest.mock("@/components/utils/button/PrimaryButton", () => (props: any) => (
  <button onClick={props.onClicked}>{props.children}</button>
));
jest.mock("@/hooks/useCreateModalState", () => ({
  __esModule: true,
  default: () => ({ openWave: mockOpenWave, isApp: false }),
}));
jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: () => mockIsTouchDevice,
}));
jest.mock("@/hooks/usePrefetchWaveData", () => ({
  usePrefetchWaveData: () => jest.fn(),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockAuthResult,
}));
jest.mock(
  "@/components/brain/left-sidebar/waves/SectionHeader",
  () => (props: any) => (
    <div
      data-testid={`header-${props.label}`}
      data-padding={props.paddingClassName}
    >
      {props.labelContent ?? props.label}
      {props.labelTrailingContent}
      {props.rightContent}
    </div>
  )
);
jest.mock(
  "@/components/brain/left-sidebar/web/WebBrainLeftSidebarWave/subcomponents/WaveAvatar",
  () => ({
    WaveAvatar: (props: {
      readonly size?: string | undefined;
      readonly wave: { readonly id: string };
    }) => (
      <div
        data-testid={`preview-avatar-${props.wave.id}`}
        data-size={props.size ?? "default"}
      />
    ),
  })
);
jest.mock("react-tooltip", () => ({
  Tooltip: (props: any) => (
    <div
      data-testid={`tooltip-${props.id}`}
      data-open-on-click={String(props.openOnClick)}
    />
  ),
}));
jest.mock("@/hooks/useVirtualizedWaves");
jest.mock("@/hooks/useShowFollowingWaves");
jest.mock("@/contexts/SeizeSettingsContext", () => ({
  useSeizeSettingsOptional: jest.fn(),
}));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStream: jest.fn(),
}));

const mockUseVirtualizedWaves = useVirtualizedWaves as jest.Mock;
const mockUseShowFollowingWaves = useShowFollowingWaves as jest.Mock;
const mockUseSeizeSettingsOptional = useSeizeSettingsOptional as jest.Mock;
const mockUseMyStream = useMyStream as jest.Mock;
const loadSubwavesForParent = jest.fn();
const prefetchSubwavesForParent = jest.fn();

const scrollRef = {
  current: document.createElement("div"),
} as React.RefObject<HTMLDivElement>;
const sentinel = document.createElement("div");

const baseWaves = [
  createMockMinimalWave({ id: "a1" }),
  createMockMinimalWave({
    id: "h1",
    name: "Highly Rated One",
    sidebarSection: "highly-rated",
  }),
  createMockMinimalWave({ id: "p1", isPinned: true }),
  createMockMinimalWave({ id: "f1", isFollowing: true }),
  createMockMinimalWave({ id: "r1", isPinned: false }),
];

const flushAnimatedSidebarRows = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};

const advanceAnimatedSidebarRowsPastEnter = async () => {
  await act(async () => {
    jest.advanceTimersToNextFrame();
    jest.advanceTimersToNextFrame();
    await Promise.resolve();
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.localStorage.clear();
  globalThis.sessionStorage.clear();
  mockIsTouchDevice = false;
  mockAuthResult = {
    connectedProfile: { handle: "alice" },
    activeProfileProxy: null,
  };
  mockUseShowFollowingWaves.mockReturnValue([false, jest.fn()]);
  mockUseMyStream.mockReturnValue({
    activeWave: { id: null, parentWaveId: null, set: jest.fn() },
    waves: {
      loadSubwavesForParent,
      prefetchSubwavesForParent,
      loadingSubwaveParentIds: [],
    },
  });
  mockUseSeizeSettingsOptional.mockReturnValue({
    isAnnouncementsWave: (waveId: string) => waveId === "a1",
  });
  mockUseVirtualizedWaves.mockReturnValue({
    containerRef: { current: document.createElement("div") },
    sentinelRef: { current: sentinel },
    virtualItems: [
      { index: 0, start: 0, size: 62 },
      { index: 1, start: 62, size: 40 },
      { index: 2, start: 102, size: 1 },
    ],
    totalHeight: 103,
    scrollToIndex: jest.fn(() => true),
  });
});

const renderWebWaves = (
  props: Partial<React.ComponentProps<typeof WebUnifiedWavesListWaves>> = {}
) =>
  render(
    <WebUnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={React.createRef<HTMLDivElement>()}
      {...props}
    />
  );

jest.mock("@/components/brain/left-sidebar/web/WebBrainLeftSidebarWave", () => {
  const { SidebarSubwavesToggle } = jest.requireActual<
    typeof import("@/components/brain/left-sidebar/waves/SidebarSubwavesToggle")
  >("@/components/brain/left-sidebar/waves/SidebarSubwavesToggle");
  return (props: React.ComponentProps<typeof WebBrainLeftSidebarWave>) => (
    <div
      data-testid={`wave-${props.wave.id}`}
      data-pin={String(props.showPin)}
      data-depth={String(props.depth)}
      data-can-expand={String(props.canExpand)}
      data-unread-subwaves={String(props.hasUnreadSubwaves)}
      data-score-details-disabled={String(props.scoreDetailsDisabled)}
    >
      {props.onToggleSubwaves && (
        <SidebarSubwavesToggle
          isExpanded={props.subwavesExpanded ?? false}
          isLoading={props.subwavesLoading ?? false}
          onClick={() => props.onToggleSubwaves?.(props.wave.id)}
          parentWaveName={props.wave.name}
          unreadDropsCount={props.unreadSubwaveDropsCount ?? 0}
        />
      )}
    </div>
  );
});

it.each([false, true])(
  "keeps the create action named and operable with isCollapsed=%s",
  (isCollapsed) => {
    renderWebWaves({ isCollapsed });

    const createButton = screen.getByRole("button", {
      name: /^Create wave$/,
    });
    expect(createButton).toHaveAttribute("data-tooltip-content", "Create wave");
    if (isCollapsed) {
      expect(within(createButton).queryByText("Create wave")).toBeNull();
    } else {
      expect(within(createButton).getByText("Create wave")).toBeVisible();
    }
    fireEvent.click(createButton);
    expect(mockOpenWave).toHaveBeenCalledTimes(1);
  }
);

it("suppresses announcement and wave-row score details during an empty search", () => {
  renderWebWaves();
  const expectScoreDetailsDisabled = (disabled: boolean) => {
    for (const row of screen.getAllByTestId(/^wave-/)) {
      expect(row).toHaveAttribute(
        "data-score-details-disabled",
        String(disabled)
      );
    }
  };
  expectScoreDetailsDisabled(false);
  fireEvent.click(screen.getByRole("button", { name: "Find a wave…" }));
  expect(screen.getByRole("searchbox")).toHaveValue("");
  expectScoreDetailsDisabled(true);
  fireEvent.click(screen.getByRole("button", { name: "Close wave search" }));
  expectScoreDetailsDisabled(false);
});

it("renders announcement, highly rated preview, pinned, and one filterable bottom list without double rendering", () => {
  const sentinelRef = React.createRef<HTMLDivElement>();
  mockUseVirtualizedWaves.mockReturnValueOnce({
    containerRef: { current: document.createElement("div") },
    sentinelRef: { current: sentinel },
    virtualItems: [
      { index: 0, start: 0, size: 62 },
      { index: 1, start: 62, size: 62 },
      { index: 2, start: 124, size: 62 },
      { index: 3, start: 186, size: 62 },
      { index: 4, start: 248, size: 1 },
    ],
    totalHeight: 249,
    scrollToIndex: jest.fn(() => true),
  });

  renderWebWaves({ sentinelRef });

  expect(screen.getByTestId("header-Waves")).toBeInTheDocument();
  const feedLink = screen.getByRole("link", {
    name: "Profile Waves Feed",
  });
  expect(screen.getByTestId("header-Waves")).toContainElement(feedLink);
  expect(
    screen.getAllByRole("link", { name: /Profile Waves Feed/ })
  ).toHaveLength(1);
  expect(screen.getByTestId("header-Waves")).toHaveAttribute(
    "data-padding",
    "tw-px-4 tw-pb-2"
  );
  expect(
    screen.queryByRole("link", { name: "Discover Waves" })
  ).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Waves" })).not.toBeInTheDocument();
  const createButton = screen.getByRole("button", { name: "Create wave" });
  expect(
    feedLink.compareDocumentPosition(createButton) &
      Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Joined" })).toBeInTheDocument();
  expect(screen.getByLabelText("Announcement waves")).toBeInTheDocument();
  expect(screen.getByText("Worth Checking Out")).toBeInTheDocument();
  expect(
    screen.getByText("Highly rated waves you don’t follow.")
  ).toBeVisible();
  expect(
    screen.queryByRole("button", {
      name: "Expand Worth Checking Out, 1 wave",
    })
  ).toBeNull();
  expect(
    screen.getByRole("link", { name: "Open Highly Rated One" })
  ).toBeInTheDocument();
  expect(screen.getByTestId("preview-avatar-h1")).toBeInTheDocument();
  expect(screen.queryByLabelText("Worth checking out waves")).toBeNull();
  expect(screen.getByRole("button", { name: "Pinned" })).toBeInTheDocument();
  expect(screen.queryByLabelText("Pinned waves")).toBeNull();
  expect(screen.getByLabelText("All recent waves list")).toBeInTheDocument();
  expect(screen.queryByLabelText("Following waves")).toBeNull();
  expect(screen.getByTestId("wave-a1")).toHaveAttribute("data-pin", "false");
  expect(screen.getByTestId("wave-h1")).toHaveAttribute("data-pin", "true");
  expect(screen.getByTestId("wave-p1")).toHaveAttribute("data-pin", "true");
  expect(screen.getByTestId("wave-f1")).toHaveAttribute("data-pin", "true");
  expect(screen.getByTestId("wave-r1")).toHaveAttribute("data-pin", "true");
  expect(
    screen.getAllByTestId(/^wave-/).map((item) => item.dataset.testid)
  ).toEqual(["wave-a1", "wave-h1", "wave-p1", "wave-f1", "wave-r1"]);
  expect(sentinelRef.current).toBeInstanceOf(HTMLDivElement);
});

it("keeps worth checking out waves in All at their recent-activity position", () => {
  renderWebWaves({
    waves: [
      createMockMinimalWave({
        id: "quality-wave",
        sidebarActivityTimestamp: 200,
        sidebarSection: "highly-rated",
      }),
      createMockMinimalWave({
        id: "older-wave",
        sidebarActivityTimestamp: 100,
      }),
      createMockMinimalWave({
        id: "recent-wave",
        sidebarActivityTimestamp: 300,
      }),
    ],
  });

  expect(screen.getByTestId("preview-avatar-quality-wave")).toBeInTheDocument();
  const bottomItems = mockUseVirtualizedWaves.mock.calls.at(-1)?.[0].items;
  expect(bottomItems.map((row: any) => row.wave.id)).toEqual([
    "recent-wave",
    "quality-wave",
    "older-wave",
  ]);
});

it("labels the rendered Joined collection even when the legacy filter disagrees", () => {
  mockUseShowFollowingWaves.mockReturnValue([false, jest.fn()]);
  localStorage.setItem("wave-sidebar-collection", "joined");

  renderWebWaves({
    waves: [
      createMockMinimalWave({
        id: "recommendation",
        isInAllWaves: false,
        sidebarSection: "highly-rated",
      }),
      createMockMinimalWave({ id: "joined-wave", isFollowing: true }),
    ],
  });

  expect(
    screen.getByTestId("preview-avatar-recommendation")
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Following waves list")).toBeInTheDocument();
  expect(screen.queryByTestId("wave-recommendation")).toBeNull();
  expect(screen.getByTestId("wave-joined-wave")).toBeInTheDocument();
});

it.each(["pinned", "joined"])(
  "labels the collapsed rail as All despite the saved %s collection",
  (collection) => {
    localStorage.setItem("wave-sidebar-collection", collection);
    renderWebWaves({
      isCollapsed: true,
      waves: [
        createMockMinimalWave({
          id: "personal-wave",
          isPinned: true,
          isFollowing: true,
        }),
        createMockMinimalWave({ id: "other-wave" }),
      ],
    });

    expect(screen.getByLabelText("All recent waves list")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Pinned" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Following waves list")
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("wave-personal-wave")).toBeInTheDocument();
    expect(screen.getByTestId("wave-other-wave")).toBeInTheDocument();
    expect(localStorage.getItem("wave-sidebar-collection")).toBe(collection);
  }
);

it("shows the worth checking out description directly on touch devices", () => {
  const sentinelRef = React.createRef<HTMLDivElement>();
  mockIsTouchDevice = true;

  renderWebWaves({ sentinelRef });

  expect(
    screen.getByText("Highly rated waves you don’t follow.")
  ).toBeVisible();
  expect(screen.getByTestId("preview-avatar-h1")).toHaveAttribute(
    "data-size",
    "lg"
  );
  expect(
    screen.queryByRole("button", {
      name: "Highly rated waves you don’t follow.",
    })
  ).toBeNull();
});

it("keeps the overlaid touch score inside the wave navigation link", () => {
  mockIsTouchDevice = true;
  const scoredWave = createMockMinimalWave({
    id: "h-score",
    name: "Touch Discovery",
    sidebarSection: "highly-rated",
    waveScore: {
      visibility_score: 82,
      quality_score: 86,
      hotness_score: 75,
      rep_sort_score: 64,
    } as any,
  });

  renderWebWaves({ waves: [scoredWave] });

  const waveLink = screen.getByRole("link", {
    name: "Open Touch Discovery, score 82",
  });
  const scoreBadgeText = screen.getByText("82", { selector: "text" });
  const scoreBadge = scoreBadgeText.closest("span");

  expect(waveLink).toHaveClass(
    "tw-relative",
    "tw-size-11",
    "tw-cursor-pointer"
  );
  expect(scoreBadgeText.closest("a")).toBe(waveLink);
  expect(scoreBadge).toHaveClass(
    "tw-absolute",
    "-tw-bottom-1.5",
    "-tw-right-2",
    "tw-h-6",
    "tw-w-7",
    "tw-cursor-pointer"
  );

  fireEvent.click(scoreBadgeText);
  expect(
    screen.queryByRole("dialog", { name: "Wave score details" })
  ).not.toBeInTheDocument();
});

it("shows the worth checking out description when no profile is connected", () => {
  mockAuthResult = {
    connectedProfile: null,
    activeProfileProxy: null,
  };

  renderWebWaves();

  expect(screen.getByText("Worth Checking Out")).toBeInTheDocument();
  expect(
    screen.getByText("Highly rated waves you don’t follow.")
  ).toBeVisible();
  expect(
    screen.queryByRole("button", {
      name: "Highly rated waves you don’t follow.",
    })
  ).not.toBeInTheDocument();
});

it("caps highly rated previews at six without rendering an overflow control", () => {
  const waves = Array.from({ length: 11 }, (_, index) =>
    createMockMinimalWave({
      id: `h${index + 1}`,
      name: `Highly Rated ${index + 1}`,
      sidebarSection: "highly-rated",
    })
  );

  renderWebWaves({ waves });

  expect(screen.getByTestId("preview-avatar-h1")).toBeInTheDocument();
  expect(screen.getByTestId("preview-avatar-h6")).toBeInTheDocument();
  expect(screen.queryByTestId("preview-avatar-h7")).toBeNull();
  expect(
    screen.queryByRole("button", {
      name: /more Highly Rated/,
    })
  ).toBeNull();
  expect(screen.queryByLabelText("Worth checking out waves")).toBeNull();
  expect(screen.queryByTestId("wave-h11")).toBeNull();
});

it("keeps an active loaded all-wave visible in the capped preview strip", () => {
  const activeWave = createMockMinimalWave({
    id: "r11",
    name: "Active Ranked Eleven",
  });
  const waves = [
    ...Array.from({ length: 10 }, (_, index) =>
      createMockMinimalWave({
        id: `h${index + 1}`,
        name: `Highly Rated ${index + 1}`,
        sidebarSection: "highly-rated",
      })
    ),
    activeWave,
  ];
  mockUseMyStream.mockReturnValue({
    activeWave: { id: activeWave.id, parentWaveId: null, set: jest.fn() },
    waves: {
      loadSubwavesForParent,
      prefetchSubwavesForParent,
      loadingSubwaveParentIds: [],
    },
  });

  renderWebWaves({ waves });

  expect(screen.getByTestId("preview-avatar-r11")).toBeInTheDocument();
  expect(screen.queryByTestId("preview-avatar-h10")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Open Active Ranked Eleven" })
  ).toBeInTheDocument();
});

it("keeps the active highly rated wave visible in the preview strip", () => {
  mockUseMyStream.mockReturnValue({
    activeWave: { id: "h1", set: jest.fn() },
    waves: {
      loadSubwavesForParent,
      prefetchSubwavesForParent,
      loadingSubwaveParentIds: [],
    },
  });

  renderWebWaves();

  expect(
    screen.getByRole("link", { name: "Open Highly Rated One" })
  ).toBeInTheDocument();
  expect(screen.queryByLabelText("Worth checking out waves")).toBeNull();
  expect(screen.getByTestId("wave-h1")).toBeInTheDocument();
});

it("feeds direct messages to virtualization as one flat list", () => {
  renderWebWaves({
    waves: [
      createMockMinimalWave({ id: "newest", isFollowing: false }),
      createMockMinimalWave({ id: "joined-older", isFollowing: true }),
    ],
    hideHeaders: true,
    hideToggle: true,
    hidePin: true,
    basePath: "/messages",
    isDirectMessage: true,
  });

  const virtualizedItems = mockUseVirtualizedWaves.mock.calls.at(-1)?.[0].items;
  expect(
    screen.getByLabelText("Direct message conversations")
  ).toBeInTheDocument();
  expect(virtualizedItems.map((row: any) => row.wave.id)).toEqual([
    "newest",
    "joined-older",
  ]);
});

it("does not give special placement to official waves", () => {
  renderWebWaves({
    waves: [
      createMockMinimalWave({
        id: "o1",
        isOfficial: true,
        isPinned: true,
      }),
    ],
  });

  expect(screen.getByRole("button", { name: "Pinned" })).toBeInTheDocument();
  expect(screen.queryByLabelText("Pinned waves")).toBeNull();
  expect(screen.getByTestId("wave-o1")).toHaveAttribute("data-pin", "true");
});

it("renders followed waves in the same bottom list instead of a separate section", () => {
  renderWebWaves({
    waves: [
      createMockMinimalWave({ id: "p1", isPinned: true }),
      createMockMinimalWave({ id: "f1", isFollowing: true }),
    ],
  });

  expect(screen.getByText("Pinned")).toBeInTheDocument();
  expect(screen.getByText("All")).toBeInTheDocument();
  expect(screen.queryByText("Following")).toBeNull();
  expect(screen.getByLabelText("All recent waves list")).toBeInTheDocument();
  expect(screen.getByTestId("wave-f1")).toHaveAttribute("data-pin", "true");
});

it("passes pin controls through for pinned announcement waves", () => {
  renderWebWaves({
    waves: [
      createMockMinimalWave({
        id: "a1",
        isPinned: true,
      }),
    ],
  });

  expect(screen.getByTestId("wave-a1")).toHaveAttribute("data-pin", "true");
});

it("expands regular subwaves and keeps child rows unpinned", async () => {
  // Fake animation frames keep the entering state observable under CI load.
  jest.useFakeTimers();

  try {
    renderWebWaves({
      waves: [
        createMockMinimalWave({
          id: "parent",
          hasSubwaves: true,
        }),
        createMockMinimalWave({
          id: "child",
          parentWaveId: "parent",
          hasSubwaves: true,
          createdAt: 10,
          unreadDropsCount: 1,
          isFollowing: true,
        }),
      ],
    });

    expect(screen.getByTestId("wave-parent")).toHaveAttribute(
      "data-unread-subwaves",
      "true"
    );
    expect(screen.queryByTestId("wave-child")).toBeNull();
    const collapsedVirtualizerOptions =
      mockUseVirtualizedWaves.mock.calls.at(-1)?.[0];
    expect(
      collapsedVirtualizerOptions.rowHeight(
        collapsedVirtualizerOptions.items[0]
      )
    ).toBe(62);
    expect(collapsedVirtualizerOptions.items).toHaveLength(1);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Expand Mock Wave subwaves",
      })
    );
    await flushAnimatedSidebarRows();

    expect(loadSubwavesForParent).toHaveBeenCalledWith("parent");
    expect(
      screen.getByRole("button", {
        name: "Collapse Mock Wave subwaves",
      })
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("wave-parent")).toHaveAttribute(
      "data-unread-subwaves",
      "false"
    );
    expect(screen.getByTestId("wave-child")).toHaveAttribute("data-depth", "1");
    expect(screen.getByTestId("wave-child")).toHaveAttribute(
      "data-can-expand",
      "false"
    );
    expect(screen.getByTestId("wave-child").parentElement).toHaveAttribute(
      "data-sidebar-subwave-row-state",
      "entering"
    );
    const expandedVirtualizerOptions =
      mockUseVirtualizedWaves.mock.calls.at(-1)?.[0];
    const expandedChildRow = expandedVirtualizerOptions.items.find(
      (row: { readonly key: string }) => row.key === "parent:child"
    );
    expect(expandedVirtualizerOptions.rowHeight(expandedChildRow)).toBe(48);
    expect(screen.getByTestId("wave-child")).toHaveAttribute(
      "data-pin",
      "false"
    );

    await advanceAnimatedSidebarRowsPastEnter();

    expect(screen.getByTestId("wave-child").parentElement).toHaveAttribute(
      "data-sidebar-subwave-row-state",
      "entered"
    );
  } finally {
    jest.useRealTimers();
  }
});

it("hides expanded child rows immediately while the sidebar is collapsed", async () => {
  const waves = [
    createMockMinimalWave({
      id: "parent",
      hasSubwaves: true,
    }),
    createMockMinimalWave({
      id: "child",
      parentWaveId: "parent",
      createdAt: 10,
      unreadDropsCount: 1,
      isFollowing: true,
    }),
  ];
  const sentinelRef = React.createRef<HTMLDivElement>();
  const { rerender } = render(
    <WebUnifiedWavesListWaves
      waves={waves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={sentinelRef}
    />
  );

  fireEvent.click(
    screen.getByRole("button", {
      name: "Expand Mock Wave subwaves",
    })
  );
  await flushAnimatedSidebarRows();

  expect(screen.getByTestId("wave-child")).toBeInTheDocument();

  rerender(
    <WebUnifiedWavesListWaves
      waves={waves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={sentinelRef}
      isCollapsed
    />
  );

  expect(screen.queryByTestId("wave-child")).toBeNull();
  expect(
    screen.queryByRole("button", {
      name: "Collapse Mock Wave subwaves",
    })
  ).toBeNull();
  expect(
    screen.queryByRole("button", {
      name: "Expand Mock Wave subwaves",
    })
  ).toBeNull();
  expect(screen.getByTestId("wave-parent")).toHaveAttribute(
    "data-can-expand",
    "false"
  );
  expect(screen.getByTestId("wave-parent")).toHaveAttribute(
    "data-unread-subwaves",
    "true"
  );

  rerender(
    <WebUnifiedWavesListWaves
      waves={waves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={sentinelRef}
    />
  );

  expect(
    screen.getByRole("button", {
      name: "Collapse Mock Wave subwaves",
    })
  ).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByTestId("wave-child")).toBeInTheDocument();
});

it("keeps child rows mounted while collapse animation runs", async () => {
  jest.useFakeTimers();

  try {
    render(
      <WebUnifiedWavesListWaves
        waves={[
          createMockMinimalWave({
            id: "parent",
            hasSubwaves: true,
          }),
          createMockMinimalWave({
            id: "child",
            parentWaveId: "parent",
            createdAt: 10,
          }),
        ]}
        onHover={jest.fn()}
        scrollContainerRef={scrollRef}
        sentinelRef={React.createRef<HTMLDivElement>()}
      />
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Expand Mock Wave subwaves",
      })
    );
    await flushAnimatedSidebarRows();
    expect(loadSubwavesForParent).toHaveBeenCalledWith("parent");
    expect(screen.getByTestId("wave-child")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Collapse Mock Wave subwaves",
      })
    );
    await flushAnimatedSidebarRows();
    expect(loadSubwavesForParent).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("wave-child").parentElement).toHaveAttribute(
      "data-sidebar-subwave-row-state",
      "exiting"
    );

    act(() => {
      jest.advanceTimersByTime(SIDEBAR_SUBWAVE_ROW_EXIT_CLEANUP_MS);
    });

    expect(screen.queryByTestId("wave-child")).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

it("drops highly rated child rows when their parent leaves the section", async () => {
  jest.useFakeTimers();

  try {
    const highlyRatedParent = createMockMinimalWave({
      id: "highly-rated-parent",
      sidebarSection: "highly-rated",
      hasSubwaves: true,
    });
    const highlyRatedChild = createMockMinimalWave({
      id: "highly-rated-child",
      parentWaveId: "highly-rated-parent",
      sidebarSection: "highly-rated",
      createdAt: 10,
    });
    const sentinelRef = React.createRef<HTMLDivElement>();
    const { rerender } = render(
      <WebUnifiedWavesListWaves
        waves={[highlyRatedParent, highlyRatedChild]}
        onHover={jest.fn()}
        scrollContainerRef={scrollRef}
        sentinelRef={sentinelRef}
        hideHeaders
      />
    );

    const worthCheckingOutWaves = screen.getByLabelText(
      "All recent waves list"
    );
    fireEvent.click(
      within(worthCheckingOutWaves).getByRole("button", {
        name: "Expand Mock Wave subwaves",
      })
    );
    await flushAnimatedSidebarRows();
    expect(loadSubwavesForParent).toHaveBeenCalledWith("highly-rated-parent");
    expect(worthCheckingOutWaves).toBeInTheDocument();
    expect(
      within(worthCheckingOutWaves).getByTestId("wave-highly-rated-child")
    ).toBeInTheDocument();

    rerender(
      <WebUnifiedWavesListWaves
        waves={[highlyRatedChild]}
        onHover={jest.fn()}
        scrollContainerRef={scrollRef}
        sentinelRef={sentinelRef}
        hideHeaders
      />
    );
    await flushAnimatedSidebarRows();

    expect(screen.queryByTestId("wave-highly-rated-parent")).toBeNull();
    expect(screen.queryByTestId("wave-highly-rated-child")).toBeNull();
    expect(screen.queryByLabelText("All recent waves list")).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

it("auto-expands the parent for the active subwave", () => {
  mockUseMyStream.mockReturnValue({
    activeWave: { id: "child", set: jest.fn() },
    waves: {
      loadSubwavesForParent,
      prefetchSubwavesForParent,
      loadingSubwaveParentIds: [],
    },
  });

  render(
    <WebUnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "parent",
          hasSubwaves: true,
        }),
        createMockMinimalWave({
          id: "child",
          parentWaveId: "parent",
          createdAt: 10,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={React.createRef<HTMLDivElement>()}
    />
  );

  expect(
    screen.getByRole("button", {
      name: "Collapse Mock Wave subwaves",
    })
  ).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByTestId("wave-child")).toBeInTheDocument();
});

it("keeps the active parent tree ahead of newly paginated roots", async () => {
  mockUseMyStream.mockReturnValue({
    activeWave: { id: "child", parentWaveId: "parent", set: jest.fn() },
    waves: {
      loadSubwavesForParent,
      prefetchSubwavesForParent,
      loadingSubwaveParentIds: [],
    },
  });
  const parent = createMockMinimalWave({
    id: "parent",
    hasSubwaves: true,
    sidebarActivityTimestamp: 10,
  });
  const child = createMockMinimalWave({
    id: "child",
    parentWaveId: "parent",
    sidebarActivityTimestamp: 20,
  });
  const recent = createMockMinimalWave({
    id: "recent",
    sidebarActivityTimestamp: 300,
  });
  const newlyPaginated = createMockMinimalWave({
    id: "newly-paginated",
    sidebarActivityTimestamp: 200,
  });

  const { rerender } = renderWebWaves({
    waves: [recent, parent, child],
  });

  expect(
    mockUseVirtualizedWaves.mock.calls
      .at(-1)?.[0]
      .items.slice(0, 2)
      .map((row: any) => row.key)
  ).toEqual(["parent", "parent:child"]);

  rerender(
    <WebUnifiedWavesListWaves
      waves={[recent, newlyPaginated, parent, child]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={React.createRef<HTMLDivElement>()}
    />
  );
  await flushAnimatedSidebarRows();

  expect(
    mockUseVirtualizedWaves.mock.calls
      .at(-1)?.[0]
      .items.slice(0, 2)
      .map((row: any) => row.key)
  ).toEqual(["parent", "parent:child"]);
});

it("keeps active root waves in normal activity order", () => {
  mockUseMyStream.mockReturnValue({
    activeWave: { id: "older", parentWaveId: null, set: jest.fn() },
    waves: {
      loadSubwavesForParent,
      prefetchSubwavesForParent,
      loadingSubwaveParentIds: [],
    },
  });

  renderWebWaves({
    waves: [
      createMockMinimalWave({
        id: "older",
        sidebarActivityTimestamp: 10,
      }),
      createMockMinimalWave({
        id: "recent",
        sidebarActivityTimestamp: 300,
      }),
    ],
  });

  expect(
    mockUseVirtualizedWaves.mock.calls
      .at(-1)?.[0]
      .items.map((row: any) => row.key)
  ).toEqual(["recent", "older"]);
});

it("loads a direct active subwave parent before showing it expanded", async () => {
  mockUseMyStream.mockReturnValue({
    activeWave: { id: "child", parentWaveId: "parent", set: jest.fn() },
    waves: {
      loadSubwavesForParent,
      prefetchSubwavesForParent,
      loadingSubwaveParentIds: ["parent"],
    },
  });

  render(
    <WebUnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "parent",
          hasSubwaves: true,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={React.createRef<HTMLDivElement>()}
    />
  );

  expect(
    screen.getByRole("button", {
      name: "Loading Mock Wave subwaves",
    })
  ).toHaveAttribute("aria-busy", "true");
  expect(
    screen.getByRole("button", {
      name: "Loading Mock Wave subwaves",
    })
  ).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByTestId("wave-child")).toBeNull();

  await waitFor(() => {
    expect(loadSubwavesForParent).toHaveBeenCalledWith("parent");
  });
});

function render(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return rtlRender(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
jest.mock("@/hooks/useActiveWaveVotes", () => ({
  useActiveWaveVotes: () => ({
    data: { pages: [{ count: 0, data: [] }] },
    isPending: false,
    isError: false,
  }),
}));
jest.mock("@/hooks/useWaveDiscoveryViewer", () => ({
  useWaveDiscoveryViewer: () => ({
    key: null,
    enabled: true,
    canUseCollections: Boolean(
      require("@/components/auth/Auth").useAuth().connectedProfile?.handle
    ),
  }),
}));

it("announces pagination once and lets the empty collection spinner take over", () => {
  render(
    <WebUnifiedWavesListWaves
      waves={[createMockMinimalWave({ id: "paging", isPinned: false })]}
      isLoading
      announceListLoading
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={React.createRef<HTMLDivElement>()}
    />
  );
  const feedback = screen.getByText("Loading waves…");
  expect(feedback).toHaveRole("status");
  expect(feedback).toHaveClass("tw-sr-only");
  fireEvent.click(screen.getByRole("button", { name: "Pinned" }));
  expect(screen.queryByText("Loading waves…")).not.toBeInTheDocument();
  expect(screen.getByRole("status", { name: "Loading waves…" })).toBeVisible();
});

it("refreshes populated collections silently and loads an empty selected collection", async () => {
  const waves = [
    createMockMinimalWave({ id: "refresh-visible", isPinned: false }),
  ];
  const { rerender } = render(
    <WebUnifiedWavesListWaves
      waves={waves}
      isLoading
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={React.createRef<HTMLDivElement>()}
    />
  );
  expect(
    screen.queryByRole("status", { name: "Loading waves…" })
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Pinned" }));
  expect(screen.getByRole("status", { name: "Loading waves…" })).toBeVisible();
  expect(
    screen.queryByText("No waves in this collection yet.")
  ).not.toBeInTheDocument();
  rerender(
    <WebUnifiedWavesListWaves
      waves={waves}
      isLoading={false}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      sentinelRef={React.createRef<HTMLDivElement>()}
    />
  );
  expect(
    screen.queryByRole("status", { name: "Loading waves…" })
  ).not.toBeInTheDocument();
  expect(
    await screen.findByText("No waves in this collection yet.")
  ).toBeVisible();
});
