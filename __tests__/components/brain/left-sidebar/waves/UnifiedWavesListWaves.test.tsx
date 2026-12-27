import type BrainLeftSidebarWave from "@/components/brain/left-sidebar/waves/BrainLeftSidebarWave";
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
import type { UnifiedWavesListWavesHandle } from "@/components/brain/left-sidebar/waves/UnifiedWavesListWaves";
import UnifiedWavesListWaves from "@/components/brain/left-sidebar/waves/UnifiedWavesListWaves";
import {
  getFittingPreviewCount,
  getHighlyRatedPreviewWaves,
  getVisibleHighlyRatedPreviewItems,
  HighlyRatedWavesToggle,
  type HighlyRatedWavePreviewItem,
} from "@/components/brain/left-sidebar/waves/HighlyRatedWavesToggle";
import { SIDEBAR_SUBWAVE_ROW_EXIT_CLEANUP_MS } from "@/hooks/useAnimatedSidebarWaveRows";
import { useShowFollowingWaves } from "@/hooks/useShowFollowingWaves";
import { useAuth } from "@/components/auth/Auth";
import { useVirtualizedWaves } from "@/hooks/useVirtualizedWaves";
import { useSeizeSettingsOptional } from "@/contexts/SeizeSettingsContext";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { createMockMinimalWave } from "@/__tests__/utils/mockFactories";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { ApiWaveScore } from "@/generated/models/ApiWaveScore";
import { getWaveFeatureDescriptor } from "@/services/analytics/waveFeatureUsage";

let mockDeviceInfo = { isApp: false, hasTouchScreen: false };

jest.mock("@/components/brain/left-sidebar/waves/BrainLeftSidebarWave", () => {
  const { SidebarSubwavesToggle } = jest.requireActual<
    typeof import("@/components/brain/left-sidebar/waves/SidebarSubwavesToggle")
  >("@/components/brain/left-sidebar/waves/SidebarSubwavesToggle");
  return (props: React.ComponentProps<typeof BrainLeftSidebarWave>) => (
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
jest.mock(
  "@/components/brain/left-sidebar/web/WebBrainLeftSidebarWave/subcomponents/WaveAvatar",
  () => ({
    WaveAvatar: (props: any) => (
      <div
        data-testid={`preview-avatar-${props.wave.id}`}
        data-drop-badge-placement={props.dropBadgePlacement}
        data-is-drop-wave={String(props.isDropWave)}
        data-show-new-drops-badge={String(props.showNewDropsBadge)}
        data-show-unread-drops-badge={String(props.showUnreadDropsBadge)}
        data-size={props.size ?? "default"}
      />
    ),
  })
);
jest.mock(
  "@/components/brain/left-sidebar/waves/SectionHeader",
  () => (props: any) => (
    <div
      data-testid={`header-${props.label}`}
      data-padding={props.paddingClassName}
    >
      {props.label}
      {props.rightContent}
    </div>
  )
);

jest.mock("@/hooks/useShowFollowingWaves");
jest.mock("@/hooks/usePrefetchWaveData", () => ({
  usePrefetchWaveData: () => jest.fn(),
}));
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => mockDeviceInfo,
}));
jest.mock("react-tooltip", () => ({
  Tooltip: (props: any) => (
    <div
      data-testid={`tooltip-${props.id}`}
      data-open-on-click={String(props.openOnClick)}
    />
  ),
}));
jest.mock("@/components/auth/Auth");
jest.mock("@/hooks/useVirtualizedWaves");
jest.mock("@/contexts/SeizeSettingsContext", () => ({
  useSeizeSettingsOptional: jest.fn(),
}));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStream: jest.fn(),
}));

const mockUseShowFollowingWaves = useShowFollowingWaves as jest.Mock;
const mockUseAuth = useAuth as jest.Mock;
const mockUseVirtualizedWaves = useVirtualizedWaves as jest.Mock;
const mockUseSeizeSettingsOptional = useSeizeSettingsOptional as jest.Mock;
const mockUseMyStream = useMyStream as jest.Mock;
const loadSubwavesForParent = jest.fn();
const prefetchSubwavesForParent = jest.fn();

const scrollRef = {
  current: document.createElement("div"),
} as React.RefObject<HTMLDivElement>;
const container = document.createElement("div");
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

const createPreviewItem = ({
  id,
  isActive = false,
}: {
  readonly id: string;
  readonly isActive?: boolean;
}): HighlyRatedWavePreviewItem => ({
  wave: createMockMinimalWave({ id, sidebarSection: "highly-rated" }),
  href: `/waves/${id}`,
  isActive,
  onClick: jest.fn(),
});

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.localStorage.clear();
  globalThis.sessionStorage.clear();
  mockDeviceInfo = { isApp: false, hasTouchScreen: false };
  mockUseShowFollowingWaves.mockReturnValue([false, jest.fn()]);
  mockUseAuth.mockReturnValue({
    connectedProfile: { handle: "alice" },
    activeProfileProxy: null,
  });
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
    containerRef: { current: container },
    sentinelRef: { current: sentinel },
    virtualItems: [
      { index: 0, start: 0, size: 62 },
      { index: 1, start: 62, size: 40 },
      { index: 2, start: 102, size: 62 },
      { index: 3, start: 164, size: 62 },
      { index: 4, start: 226, size: 1 },
    ],
    totalHeight: 103,
    scrollToIndex: jest.fn(() => true),
  });
});

it("renders structure even when no waves", () => {
  const { container } = render(
    <UnifiedWavesListWaves
      waves={[]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );
  expect(container.firstChild).not.toBeNull();
  expect(screen.getByRole("heading", { name: "Waves" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Profile Waves Feed" })
  ).toHaveAttribute("href", "/waves?view=profile-feed");
  expect(screen.getByRole("button", { name: "Joined" })).toBeInTheDocument();
});

it("suppresses announcement and wave-row score details during an empty search", () => {
  render(
    <UnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );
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

it("calculates how many highly rated preview avatars fit", () => {
  expect(getFittingPreviewCount({ itemCount: 0, width: 220 })).toBe(0);
  expect(getFittingPreviewCount({ itemCount: 10, width: 0 })).toBe(6);
  expect(getFittingPreviewCount({ itemCount: 10, width: 32 })).toBe(1);
  expect(getFittingPreviewCount({ itemCount: 10, width: 76 })).toBe(2);
  expect(getFittingPreviewCount({ itemCount: 12, width: 1000 })).toBe(6);
  expect(
    getFittingPreviewCount({
      isTouchPreview: true,
      itemCount: 10,
      width: 224,
    })
  ).toBe(4);
});

it("exposes the current recommendation to accessibility and telemetry across selection changes", () => {
  const item = createPreviewItem({
    id: "selected-recommendation",
    isActive: true,
  });
  item.wave.name = "Selected recommendation";
  const { rerender } = render(
    <HighlyRatedWavesToggle
      previewItems={[item]}
      paddingClassName="tw-px-0"
      scoreDetailsDisabled
    />
  );
  const link = screen.getByRole("link", { name: /Selected recommendation/ });
  expect(link).toHaveAttribute("aria-current", "page");
  expect(getWaveFeatureDescriptor(link, "sidebar")).toMatchObject({
    value: "recommendations_wave",
    selected: true,
  });
  rerender(
    <HighlyRatedWavesToggle
      previewItems={[{ ...item, isActive: false }]}
      paddingClassName="tw-px-0"
      scoreDetailsDisabled
    />
  );
  expect(link).not.toHaveAttribute("aria-current");
  expect(getWaveFeatureDescriptor(link, "sidebar")).toMatchObject({
    value: "recommendations_wave",
    selected: false,
  });
});

it("runs the highly rated preview hover prefetch only after hover intent", () => {
  jest.useFakeTimers();
  try {
    const item = {
      ...createPreviewItem({ id: "hover-recommendation" }),
      onMouseEnter: jest.fn(),
    };
    render(
      <HighlyRatedWavesToggle
        previewItems={[item]}
        paddingClassName="tw-px-0"
        scoreDetailsDisabled
      />
    );
    const link = screen.getByRole("link");

    fireEvent.mouseEnter(link);
    act(() => {
      jest.advanceTimersByTime(149);
    });
    expect(item.onMouseEnter).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(item.onMouseEnter).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it("drops the highly rated preview hover prefetch when the pointer leaves or the preview is clicked", () => {
  jest.useFakeTimers();
  try {
    const item = {
      ...createPreviewItem({ id: "hover-recommendation" }),
      onMouseEnter: jest.fn(),
    };
    render(
      <HighlyRatedWavesToggle
        previewItems={[item]}
        paddingClassName="tw-px-0"
        scoreDetailsDisabled
      />
    );
    const link = screen.getByRole("link");

    fireEvent.mouseEnter(link);
    fireEvent.mouseLeave(link);
    fireEvent.mouseEnter(link);
    fireEvent.click(link);
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(item.onMouseEnter).not.toHaveBeenCalled();
    expect(item.onClick).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it("keeps the active highly rated preview visible within the capped strip", () => {
  const previewItems = Array.from({ length: 11 }, (_, index) =>
    createPreviewItem({
      id: `h${index + 1}`,
      isActive: index === 10,
    })
  );

  expect(
    getVisibleHighlyRatedPreviewItems({
      previewItems,
      visiblePreviewCount: 6,
    }).map((item) => item.wave.id)
  ).toEqual(["h1", "h2", "h3", "h4", "h5", "h11"]);
  expect(
    getVisibleHighlyRatedPreviewItems({
      previewItems,
      visiblePreviewCount: 4,
    }).map((item) => item.wave.id)
  ).toEqual(["h1", "h2", "h3", "h11"]);
});

it("preserves promoted active highly rated preview ordering when fewer avatars fit", () => {
  const previewItems = Array.from({ length: 12 }, (_, index) =>
    createPreviewItem({
      id: `h${index + 1}`,
      isActive: index === 11,
    })
  );

  expect(
    getVisibleHighlyRatedPreviewItems({
      previewItems,
      visiblePreviewCount: 4,
    }).map((item) => item.wave.id)
  ).toEqual(["h1", "h2", "h3", "h12"]);
});

it("adds the active loaded all-wave to the highly rated preview source", () => {
  const highlyRatedWaves = Array.from({ length: 10 }, (_, index) =>
    createMockMinimalWave({
      id: `h${index + 1}`,
      sidebarSection: "highly-rated",
    })
  );
  const activeWave = createMockMinimalWave({
    id: "r11",
    name: "Active Ranked Eleven",
  });

  expect(
    getHighlyRatedPreviewWaves({
      activeWaveLookupWaves: [activeWave],
      activeParentWaveId: null,
      activeWaveId: activeWave.id,
      highlyRatedWaves,
    }).map((wave) => wave.id)
  ).toEqual([
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "h7",
    "h8",
    "h9",
    "h10",
    "r11",
  ]);
});

it("does not recover known active waves into the highly rated preview source", () => {
  const highlyRatedWaves = [
    createMockMinimalWave({
      id: "h1",
      sidebarSection: "highly-rated",
    }),
  ];
  const activePinnedWave = createMockMinimalWave({
    id: "active-pinned",
    isPinned: true,
  });
  const activeFollowingWave = createMockMinimalWave({
    id: "active-following",
    isFollowing: true,
  });
  const activeFollowedSubwaveContainer = createMockMinimalWave({
    id: "active-followed-subwave-container",
    isFollowedSubwaveContainer: true,
  });

  expect(
    getHighlyRatedPreviewWaves({
      activeWaveLookupWaves: [activePinnedWave],
      activeParentWaveId: null,
      activeWaveId: activePinnedWave.id,
      highlyRatedWaves,
    }).map((wave) => wave.id)
  ).toEqual(["h1"]);
  expect(
    getHighlyRatedPreviewWaves({
      activeWaveLookupWaves: [activeFollowingWave],
      activeParentWaveId: null,
      activeWaveId: activeFollowingWave.id,
      highlyRatedWaves,
    }).map((wave) => wave.id)
  ).toEqual(["h1"]);
  expect(
    getHighlyRatedPreviewWaves({
      activeWaveLookupWaves: [activeFollowedSubwaveContainer],
      activeParentWaveId: null,
      activeWaveId: activeFollowedSubwaveContainer.id,
      highlyRatedWaves,
    }).map((wave) => wave.id)
  ).toEqual(["h1"]);
});

it("prefers the active wave over its parent in the preview recovery pool", () => {
  const highlyRatedWaves = Array.from({ length: 10 }, (_, index) =>
    createMockMinimalWave({
      id: `h${index + 1}`,
      sidebarSection: "highly-rated",
    })
  );
  const parentWave = createMockMinimalWave({ id: "parent" });
  const activeWave = createMockMinimalWave({ id: "child" });

  expect(
    getHighlyRatedPreviewWaves({
      activeWaveLookupWaves: [parentWave, activeWave],
      activeParentWaveId: parentWave.id,
      activeWaveId: activeWave.id,
      highlyRatedWaves,
    }).at(-1)?.id
  ).toBe(activeWave.id);
});

it("renders announcement, highly rated preview, pinned, and one filterable bottom list", () => {
  const ref = React.createRef<UnifiedWavesListWavesHandle>();
  render(
    <UnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      ref={ref}
    />
  );
  expect(screen.getByRole("heading", { name: "Waves" })).toBeInTheDocument();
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
  expect(screen.getByRole("button", { name: "Joined" })).toBeInTheDocument();
  expect(screen.getByTestId("wave-a1")).toHaveAttribute("data-pin", "false");
  expect(screen.getByTestId("wave-h1")).toHaveAttribute("data-pin", "true");
  expect(screen.getByTestId("wave-p1")).toHaveAttribute("data-pin", "true");
  expect(screen.getByTestId("wave-f1")).toHaveAttribute("data-pin", "true");
  expect(screen.getByTestId("wave-r1")).toHaveAttribute("data-pin", "true");
  expect(
    screen.getAllByTestId(/^wave-/).map((item) => item.dataset.testid)
  ).toEqual(["wave-a1", "wave-h1", "wave-p1", "wave-f1", "wave-r1"]);
  expect(ref.current?.containerRef.current).toBe(container);
  expect(ref.current?.sentinelRef.current).toBeInstanceOf(HTMLElement);
});

it("reveals the subwaves of a parent opened from recommendations", async () => {
  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "recommended-parent",
          name: "Recommended parent",
          sidebarSection: "highly-rated",
        }),
        createMockMinimalWave({
          id: "recommended-child",
          parentWaveId: "recommended-parent",
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(screen.queryByTestId("wave-recommended-child")).toBeNull();
  fireEvent.click(
    screen.getByRole("link", { name: "Open Recommended parent" })
  );
  expect(loadSubwavesForParent).toHaveBeenCalledWith("recommended-parent");
  expect(
    await screen.findByTestId("wave-recommended-child")
  ).toBeInTheDocument();
});

it("uses darker section dividers in the app without changing the web tone", () => {
  const { container, rerender } = render(
    <UnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );
  const getSectionDividers = () =>
    Array.from(container.querySelectorAll("div.tw-border-t"));

  expect(getSectionDividers()).toHaveLength(1);
  expect(getSectionDividers()[0]).toHaveClass("tw-mt-2");
  expect(getSectionDividers()[0]).not.toHaveClass("tw-mb-1", "tw-my-3");
  getSectionDividers().forEach((divider) => {
    expect(divider).toHaveClass("tw-border-iron-700");
    expect(divider).not.toHaveClass("tw-border-iron-800");
  });

  mockDeviceInfo = { isApp: true, hasTouchScreen: true };
  rerender(
    <UnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(getSectionDividers()).toHaveLength(1);
  expect(getSectionDividers()[0]).toHaveClass("tw-mt-3");
  expect(getSectionDividers()[0]).not.toHaveClass("tw-mt-2");
  getSectionDividers().forEach((divider) => {
    expect(divider).toHaveClass("tw-border-iron-800");
    expect(divider).not.toHaveClass("tw-border-iron-700");
  });
});

it("keeps worth checking out waves in All at their recent-activity position", () => {
  render(
    <UnifiedWavesListWaves
      waves={[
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
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(screen.getByTestId("preview-avatar-quality-wave")).toBeInTheDocument();
  const bottomItems = mockUseVirtualizedWaves.mock.calls.at(-1)?.[0].items;
  expect(bottomItems.map((row: any) => row.wave.id)).toEqual([
    "recent-wave",
    "quality-wave",
    "older-wave",
  ]);
});

it("keeps discovery-only worth checking out waves out of Joined", () => {
  mockUseShowFollowingWaves.mockReturnValue([true, jest.fn()]);
  localStorage.setItem("wave-sidebar-collection", "joined");

  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "recommendation",
          isInAllWaves: false,
          sidebarSection: "highly-rated",
        }),
        createMockMinimalWave({ id: "joined-wave", isFollowing: true }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(
    screen.getByTestId("preview-avatar-recommendation")
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Following waves list")).toBeInTheDocument();
  expect(screen.queryByTestId("wave-recommendation")).toBeNull();
  expect(screen.getByTestId("wave-joined-wave")).toBeInTheDocument();
});

it("keeps the overlaid score inside the wave link and opens details on hover", async () => {
  const latestDropTimestamp = Date.now() - 60 * 60 * 1000;

  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "h-score",
          name: "Scored Discovery",
          type: ApiWaveType.Rank,
          sidebarSection: "highly-rated",
          unreadDropsCount: 24,
          newDropsCount: {
            count: 99,
            latestDropTimestamp,
            firstUnreadSerialNo: 42,
          },
          waveScore: {
            visibility_score: 93,
            quality_score: 91,
            hotness_score: 97,
            rep_sort_score: 73,
          } as any,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  const waveLink = screen.getByRole("link", {
    name: "Open Scored Discovery, score 93",
  });
  expect(waveLink).toHaveClass("tw-relative", "tw-size-8", "tw-cursor-pointer");
  expect(waveLink.closest(".tw-pt-1")).not.toBeNull();
  const scoreBadgeText = screen.getByText("93", { selector: "text" });
  const scoreBadge = scoreBadgeText.closest("span");
  expect(scoreBadgeText).toBeInTheDocument();
  expect(scoreBadgeText.closest("a")).toBe(waveLink);
  expect(scoreBadge).toHaveClass(
    "tw-absolute",
    "-tw-bottom-1",
    "-tw-right-1.5",
    "tw-h-6",
    "tw-w-7",
    "tw-cursor-pointer"
  );
  expect(scoreBadgeText.closest("svg")).toHaveClass("tw-h-5");
  expect(scoreBadgeText.closest("svg")).toHaveClass("tw-w-6");
  const scoreBadgePaths = scoreBadgeText
    .closest("svg")
    ?.querySelectorAll("path");
  expect(scoreBadgePaths).toHaveLength(1);
  expect(scoreBadgePaths?.[0]).toHaveClass(
    "tw-fill-iron-900",
    "tw-stroke-iron-800"
  );
  fireEvent.click(scoreBadgeText);
  expect(
    screen.queryByRole("dialog", { name: "Wave score details" })
  ).not.toBeInTheDocument();
  fireEvent.mouseEnter(waveLink);
  expect(
    await screen.findByRole("dialog", { name: "Wave score details" })
  ).toBeInTheDocument();
  expect(
    within(
      screen.getByRole("dialog", { name: "Wave score details" })
    ).getByText("Scored Discovery")
  ).toBeInTheDocument();
  expect(screen.getByText("Last message")).toBeInTheDocument();
  expect(screen.getByText("1h")).toBeInTheDocument();
  expect(screen.getByText("Quality")).toBeInTheDocument();
  expect(screen.getByText("Hotness")).toBeInTheDocument();
  expect(screen.getByText("Wave REP")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /new messages/ })).toBeNull();
  expect(screen.getByTestId("preview-avatar-h-score")).toHaveAttribute(
    "data-drop-badge-placement",
    "bottom-left"
  );
  expect(screen.getByTestId("preview-avatar-h-score")).toHaveAttribute(
    "data-show-new-drops-badge",
    "false"
  );
  expect(screen.getByTestId("preview-avatar-h-score")).toHaveAttribute(
    "data-show-unread-drops-badge",
    "false"
  );
  expect(screen.getByTestId("preview-avatar-h-score")).toHaveAttribute(
    "data-is-drop-wave",
    "true"
  );
});

it("keeps touch recommendations navigable without opening a score card from focus or emulated hover", () => {
  jest.useFakeTimers();
  try {
    const onClick = jest.fn();
    render(
      <HighlyRatedWavesToggle
        isTouchPreview
        paddingClassName=""
        previewItems={[
          {
            wave: createMockMinimalWave({
              id: "touch-recommendation",
              name: "Touch recommendation",
              waveScore: Object.assign(new ApiWaveScore(), {
                visibility_score: 93,
                quality_score: 91,
                hotness_score: 97,
                rep_sort_score: 73,
              }),
            }),
            href: "/waves/touch-recommendation",
            isActive: false,
            onClick,
          },
        ]}
      />
    );
    const link = screen.getByRole("link", {
      name: "Open Touch recommendation, score 93",
    });
    fireEvent.touchStart(link);
    fireEvent.focus(link);
    fireEvent.mouseEnter(link);
    fireEvent.click(screen.getByText("93", { selector: "text" }));
    act(() => jest.advanceTimersByTime(1000));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(link).toHaveAttribute("href", "/waves/touch-recommendation");
    expect(
      screen.queryByRole("dialog", { name: "Wave score details" })
    ).not.toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

it("uses no-message copy in the combined highly rated score card", async () => {
  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "h-score-empty",
          name: "Quiet Discovery",
          type: ApiWaveType.Rank,
          sidebarSection: "highly-rated",
          waveScore: {
            visibility_score: 88,
            quality_score: 90,
            hotness_score: 70,
            rep_sort_score: 64,
          } as any,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  fireEvent.mouseEnter(
    screen.getByRole("link", {
      name: "Open Quiet Discovery, score 88",
    })
  );
  expect(
    await screen.findByRole("dialog", { name: "Wave score details" })
  ).toBeInTheDocument();
  expect(
    within(
      screen.getByRole("dialog", { name: "Wave score details" })
    ).getByText("Quiet Discovery")
  ).toBeInTheDocument();
  expect(screen.getByText("No messages yet")).toBeInTheDocument();
});

it("opens the combined highly rated score card when the wave link receives focus", async () => {
  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "h-score-keyboard",
          name: "Keyboard Discovery",
          type: ApiWaveType.Rank,
          sidebarSection: "highly-rated",
          waveScore: {
            visibility_score: 86,
            quality_score: 90,
            hotness_score: 70,
            rep_sort_score: 64,
          } as any,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  screen
    .getByRole("link", {
      name: "Open Keyboard Discovery, score 86",
    })
    .focus();

  expect(
    await screen.findByRole("dialog", { name: "Wave score details" })
  ).toBeInTheDocument();
  expect(
    within(
      screen.getByRole("dialog", { name: "Wave score details" })
    ).getByText("Keyboard Discovery")
  ).toBeInTheDocument();
});

it("caps highly rated previews at six without rendering an overflow control", () => {
  const waves = Array.from({ length: 11 }, (_, index) =>
    createMockMinimalWave({
      id: `h${index + 1}`,
      name: `Highly Rated ${index + 1}`,
      sidebarSection: "highly-rated",
    })
  );

  render(
    <UnifiedWavesListWaves
      waves={waves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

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

  render(
    <UnifiedWavesListWaves
      waves={waves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(screen.getByTestId("preview-avatar-r11")).toBeInTheDocument();
  expect(screen.queryByTestId("preview-avatar-h10")).toBeNull();
  expect(
    screen.getByRole("link", { name: "Open Active Ranked Eleven" })
  ).toBeInTheDocument();
});

it("keeps the active highly rated wave visible in the preview strip", () => {
  const setActiveWave = jest.fn();
  mockUseMyStream.mockReturnValue({
    activeWave: { id: "h1", set: setActiveWave },
    waves: {
      loadSubwavesForParent,
      prefetchSubwavesForParent,
      loadingSubwaveParentIds: [],
    },
  });

  render(
    <UnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  const preview = screen.getByRole("link", { name: "Open Highly Rated One" });
  expect(preview).toHaveAttribute("href", "/waves/h1");
  fireEvent.click(preview);
  expect(setActiveWave).not.toHaveBeenCalled();
  expect(screen.queryByLabelText("Worth checking out waves")).toBeNull();
  expect(screen.getByTestId("wave-h1")).toBeInTheDocument();
});

it("renders direct messages as one flat latest-first list", () => {
  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({ id: "newest", isFollowing: false }),
        createMockMinimalWave({ id: "joined-older", isFollowing: true }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      hideHeaders
      hideToggle
      hidePin
      isDirectMessage
    />
  );

  expect(
    screen.getByLabelText("Direct message conversations")
  ).toBeInTheDocument();
  expect(screen.queryByLabelText("Following waves")).not.toBeInTheDocument();
  expect(
    screen.queryByLabelText("All quality-ranked waves list")
  ).not.toBeInTheDocument();
  expect(
    screen.getAllByTestId(/^wave-/).map((item) => item.dataset.testid)
  ).toEqual(["wave-newest", "wave-joined-older"]);
});

it("does not give special placement to official waves", () => {
  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "o1",
          isOfficial: true,
          isPinned: true,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(screen.getByRole("button", { name: "Pinned" })).toBeInTheDocument();
  expect(screen.queryByLabelText("Pinned waves")).toBeNull();
  expect(screen.getByTestId("wave-o1")).toHaveAttribute("data-pin", "true");
});

it("renders followed waves in the same bottom list instead of a separate section", () => {
  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({ id: "p1", isPinned: true }),
        createMockMinimalWave({ id: "f1", isFollowing: true }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(screen.getByText("Pinned")).toBeInTheDocument();
  expect(screen.getByText("All")).toBeInTheDocument();
  expect(screen.queryByText("Following")).toBeNull();
  expect(screen.getByLabelText("All recent waves list")).toBeInTheDocument();
  expect(screen.getByTestId("wave-f1")).toHaveAttribute("data-pin", "true");
});

it("shows the worth checking out description directly on touch devices", () => {
  mockDeviceInfo = { isApp: false, hasTouchScreen: true };

  render(
    <UnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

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

it("shows the worth checking out description when no profile is connected", () => {
  mockUseAuth.mockReturnValue({
    connectedProfile: null,
    activeProfileProxy: null,
  });

  render(
    <UnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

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

it("passes pin controls through for pinned announcement waves", () => {
  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "a1",
          isPinned: true,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(screen.getByTestId("wave-a1")).toHaveAttribute("data-pin", "true");
});

it("respects hide options and does not render toggle when not connected", () => {
  mockUseAuth.mockReturnValue({
    connectedProfile: null,
    activeProfileProxy: null,
  });
  render(
    <UnifiedWavesListWaves
      waves={baseWaves}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
      hideHeaders
      hidePin
      hideToggle
    />
  );
  expect(screen.queryByTestId("header-Pinned")).toBeNull();
  expect(screen.queryByTestId("header-All Waves")).toBeNull();
  expect(screen.queryByTestId("waves-filter-toggle")).toBeNull();
  expect(screen.getByTestId("wave-a1")).toHaveAttribute("data-pin", "false");
  expect(screen.getAllByTestId("wave-h1")).toHaveLength(1);
  screen.getAllByTestId("wave-h1").forEach((row) => {
    expect(row).toHaveAttribute("data-pin", "false");
  });
  expect(screen.getByTestId("wave-p1")).toHaveAttribute("data-pin", "false");
  expect(screen.getByTestId("wave-r1")).toHaveAttribute("data-pin", "false");
});

it("expands regular subwaves and keeps child rows unpinned", async () => {
  // Fake animation frames keep the entering state observable under CI load.
  jest.useFakeTimers();

  try {
    render(
      <UnifiedWavesListWaves
        waves={[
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
        ]}
        onHover={jest.fn()}
        scrollContainerRef={scrollRef}
      />
    );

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

it("keeps child rows mounted while collapse animation runs", async () => {
  jest.useFakeTimers();

  try {
    render(
      <UnifiedWavesListWaves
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
    <UnifiedWavesListWaves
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

  const { rerender } = render(
    <UnifiedWavesListWaves
      waves={[recent, parent, child]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

  expect(
    mockUseVirtualizedWaves.mock.calls
      .at(-1)?.[0]
      .items.slice(0, 2)
      .map((row: any) => row.key)
  ).toEqual(["parent", "parent:child"]);

  rerender(
    <UnifiedWavesListWaves
      waves={[recent, newlyPaginated, parent, child]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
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

  render(
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "older",
          sidebarActivityTimestamp: 10,
        }),
        createMockMinimalWave({
          id: "recent",
          sidebarActivityTimestamp: 300,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );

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
    <UnifiedWavesListWaves
      waves={[
        createMockMinimalWave({
          id: "parent",
          hasSubwaves: true,
        }),
      ]}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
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
    <UnifiedWavesListWaves
      waves={[createMockMinimalWave({ id: "paging", isPinned: false })]}
      isLoading
      announceListLoading
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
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
    <UnifiedWavesListWaves
      waves={waves}
      isLoading
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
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
    <UnifiedWavesListWaves
      waves={waves}
      isLoading={false}
      onHover={jest.fn()}
      scrollContainerRef={scrollRef}
    />
  );
  expect(
    screen.queryByRole("status", { name: "Loading waves…" })
  ).not.toBeInTheDocument();
  expect(
    await screen.findByText("No waves in this collection yet.")
  ).toBeVisible();
});
