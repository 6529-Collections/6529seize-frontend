import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import BrainMobile from "@/components/brain/BrainMobile";
import { BrainView } from "@/components/brain/mobile/brainMobileViews";
import { useBrainMobileSubmissionRules } from "@/components/brain/mobile/BrainMobileSubmissionRulesContext";
import { SidebarTab } from "@/components/brain/right-sidebar/BrainRightSidebarTypes";
import { useWaveData } from "@/hooks/useWaveData";
import { useWavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import {
  getHistoryWaveTab,
  WAVE_TAB_STORAGE_KEY,
} from "@/hooks/useWaveTabPreference";

jest.mock("@/hooks/competitions/useDefaultCompetitionNavigation", () => ({
  useDefaultCompetitionNavigation: jest.fn(),
}));
jest.mock("@/hooks/competitions/useWaveCompetitionsTab", () => ({
  useWaveCompetitionsTab: () => ({ hasCompetitions: false, activeCount: 0 }),
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: ({ alt, height, src, width }: any) => (
    <span
      aria-label={alt || undefined}
      data-next-image-height={height}
      data-next-image-src={typeof src === "string" ? src : src?.src}
      data-next-image-width={width}
      role={alt ? "img" : undefined}
    />
  ),
}));

let mockSearchParams = new URLSearchParams();
let mockPathname = "/";
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockSetActiveContentTab = jest.fn();
jest.mock("@/components/brain/ContentTabContext", () => ({
  useContentTab: () => ({ setActiveContentTab: mockSetActiveContentTab }),
}));
let mockCurrentWaveView: { waveId: string; view: BrainView } | null = null;
const mockRememberWaveView = jest.fn();

jest.mock("@/contexts/NavigationHistoryContext", () => ({
  useNavigationHistoryContext: () => ({
    currentWaveView: mockCurrentWaveView,
    rememberWaveView: mockRememberWaveView,
  }),
}));

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => mockSearchParams,
  usePathname: () => mockPathname,
}));

let isApp = true;
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({ isApp }),
}));

let mockActiveWaveId: string | null = null;
const mockSetActiveWave = jest.fn();
const mockRequestMainWavesList = jest.fn(() => jest.fn());
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamOptional: () => ({
    activeWave: {
      id: mockActiveWaveId,
      set: mockSetActiveWave,
    },
    requestMainWavesList: mockRequestMainWavesList,
  }),
}));

const mockClearLastVisited = jest.fn();
jest.mock("@/components/navigation/ViewContext", () => ({
  useViewContext: () => ({
    clearLastVisited: mockClearLastVisited,
  }),
}));

let dropData: any = null;
let mockDropError: Error | null = null;
let mockDropFetching = false;
const mockRefetchDrop = jest.fn();
let waveData: any = null;
let mockIsCompleted = false;
let mockFirstDecisionDone = true;

jest.mock("@tanstack/react-query", () => ({
  keepPreviousData: {},
  useQuery: jest.fn(() => ({
    data: dropData,
    error: mockDropError,
    isFetching: mockDropFetching,
    refetch: mockRefetchDrop,
  })),
}));

jest.mock("@/hooks/useWaveData", () => ({
  useWaveData: jest.fn(() => ({ data: waveData })),
}));

const mockUseWave = jest.fn();
jest.mock("@/hooks/useWave", () => ({
  useWave: (...args: any[]) => mockUseWave(...args),
}));

jest.mock("@/hooks/useWaveTimers", () => ({
  useWaveTimers: () => ({
    voting: { isCompleted: mockIsCompleted },
    decisions: { firstDecisionDone: mockFirstDecisionDone },
  }),
}));

let mockOutcomesVisible = true;
jest.mock("@/hooks/waves/useWaveMetadata", () => ({
  useWaveMetadata: () => ({ isPending: false }),
  useWaveOutcomeVisibility: () => mockOutcomesVisible,
  useWaveSubmissionButtonLabelOverride: () => null,
}));

jest.mock("@/hooks/useWaveHasPolls", () => ({
  useWavePollSummary: () => ({
    hasPolls: false,
    unansweredPolls: 0,
    isPending: false,
  }),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/components/brain/BrainDesktopDrop", () => ({
  __esModule: true,
  default: (props: any) => (
    <div data-testid="drop" onClick={props.onClose}>
      drop
    </div>
  ),
}));

let mockDropViewReady = true;
jest.mock("@/components/waves/drop/singleWaveDropLoader", () => ({
  singleWaveDropLoader: {
    preload: jest.fn(),
    useIsReady: () => mockDropViewReady,
  },
}));

let latestTabsProps: any = null;
jest.mock("@/components/brain/mobile/BrainMobileTabs", () => ({
  __esModule: true,
  default: (props: any) => {
    latestTabsProps = props;
    return (
      <div data-testid="tabs">
        <button ref={props.onConfigurationButtonRef} type="button">
          Shell Configuration
        </button>
      </div>
    );
  },
}));

const mockMobileWaveSubwavesBar = jest.fn(() => (
  <div data-testid="mobile-subwaves-bar" />
));
jest.mock("@/components/brain/mobile/MobileWaveSubwavesBar", () => ({
  __esModule: true,
  default: (props: any) => mockMobileWaveSubwavesBar(props),
}));

const mockWaveContentTabs = jest.fn((props: any) => (
  <button
    type="button"
    data-testid="about-sections-bar"
    onClick={() => props.setActiveTab(SidebarTab.CONFIGURATION)}
  >
    {props.activeTab}
  </button>
));
jest.mock("@/components/brain/right-sidebar/WaveContent", () => ({
  __esModule: true,
  WaveContentTabs: (props: any) => mockWaveContentTabs(props),
}));

jest.mock("@/components/brain/mobile/BrainMobileAbout", () => ({
  __esModule: true,
  default: () => <div data-testid="about" />,
}));

const mockBrainMobileWaves = jest.fn(
  ({ onOpenQuickVote }: { readonly onOpenQuickVote: () => void }) => (
    <div data-testid="waves">
      <button type="button" onClick={onOpenQuickVote}>
        Open quick vote from waves footer
      </button>
    </div>
  )
);
jest.mock("@/components/brain/mobile/BrainMobileWaves", () => ({
  __esModule: true,
  default: (props: any) => mockBrainMobileWaves(props),
}));

const mockCommunityCurations = jest.fn(() => (
  <div data-testid="profile-feed" />
));
jest.mock("@/components/community-curations/CommunityCurations", () => ({
  __esModule: true,
  default: (props: any) => mockCommunityCurations(props),
}));

jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ mobileWavesViewStyle: { height: "42px" } }),
}));

jest.mock("@/components/brain/mobile/BrainMobileMessages", () => ({
  __esModule: true,
  default: () => <div data-testid="messages" />,
}));

let mockDialogMountCount = 0;
jest.mock(
  "@/components/brain/left-sidebar/waves/memes-quick-vote/MemesQuickVoteRuntimeLoader",
  () => ({
    __esModule: true,
    LazyMemesQuickVoteRuntime: ({
      intent,
      onIdle,
    }: {
      readonly intent: { readonly id: number };
      readonly onIdle: () => void;
    }) => {
      const React = require("react");

      React.useEffect(() => {
        mockDialogMountCount += 1;
      }, []);

      return (
        <div data-testid="quick-vote-dialog">
          <div>Session {intent.id}</div>
          <button
            type="button"
            onClick={() => {
              onIdle();
            }}
          >
            Close Quick Vote
          </button>
        </div>
      );
    },
    useMemesQuickVoteRuntimeLauncher: () => {
      const React = require("react");
      const [runtimeIntent, setRuntimeIntent] = React.useState(null);
      const nextIntentIdRef = React.useRef(0);

      return {
        openQuickVote: () => {
          nextIntentIdRef.current += 1;
          setRuntimeIntent({
            action: "open",
            id: nextIntentIdRef.current,
          });
        },
        prefetchQuickVote: jest.fn(),
        resetQuickVoteRuntime: () => setRuntimeIntent(null),
        runtimeIntent,
        shouldMountRuntime: runtimeIntent !== null,
      };
    },
  })
);

jest.mock("@/components/brain/notifications/NotificationsContainer", () => {
  const {
    useWavesMoveScope,
  } = require("@/components/waves-move/WavesMoveScope");
  return {
    __esModule: true,
    default: () => <div data-testid="notifications">{useWavesMoveScope()}</div>,
  };
});

const mockCreateWaveModal = jest.fn(
  ({
    isOpen,
    onClose,
  }: {
    readonly isOpen: boolean;
    readonly onClose: () => void;
  }) =>
    isOpen ? (
      <button type="button" onClick={onClose}>
        Close create wave
      </button>
    ) : null
);
jest.mock("@/components/waves/create-wave/LazyCreateWaveModal", () => ({
  __esModule: true,
  default: (props: any) => mockCreateWaveModal(props),
}));

const mockCreateDirectMessageModal = jest.fn(
  ({
    isOpen,
    onClose,
  }: {
    readonly isOpen: boolean;
    readonly onClose: () => void;
  }) =>
    isOpen ? (
      <button type="button" onClick={onClose}>
        Close create dm
      </button>
    ) : null
);
jest.mock("@/components/waves/create-dm/CreateDirectMessageModal", () => ({
  __esModule: true,
  default: (props: any) => mockCreateDirectMessageModal(props),
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveLeaderboard", () => ({
  __esModule: true,
  default: () => <div data-testid="leaderboard" />,
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveOutcome", () => ({
  __esModule: true,
  default: () => <div data-testid="outcome" />,
}));

const mockMyStreamWaveSales = jest.fn(() => <div data-testid="sales" />);
jest.mock("@/components/brain/my-stream/MyStreamWaveSales", () => ({
  __esModule: true,
  default: (props: any) => mockMyStreamWaveSales(props),
}));

jest.mock("@/components/waves/winners/WaveWinners", () => ({
  __esModule: true,
  WaveWinners: () => <div data-testid="winners" />,
}));

jest.mock("@/components/brain/my-stream/votes/MyStreamWaveMyVotes", () => ({
  __esModule: true,
  default: () => <div data-testid="myvotes" />,
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveFAQ", () => ({
  __esModule: true,
  default: () => <div data-testid="faq" />,
}));

jest.mock(
  "@/components/brain/right-sidebar/BrainRightSidebarConfiguration",
  () => ({
    __esModule: true,
    default: () => <div data-testid="configuration">Configuration</div>,
  })
);

const { useAuth } = require("@/components/auth/Auth");

// Tests

/** Exercise the rules navigation exposed to nested mobile Wave content. */
function SubmissionRulesTrigger() {
  const viewRules = useBrainMobileSubmissionRules();
  return (
    <button type="button" onClick={viewRules ?? undefined}>
      View submission rules
    </button>
  );
}

describe("BrainMobile", () => {
  const createWave = (isDirectMessage = false) =>
    ({
      id: "1",
      chat: {
        scope: {
          group: {
            is_direct_message: isDirectMessage,
          },
        },
      },
    }) as any;

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    window.history.replaceState(null, "", "/");
    mockSearchParams = new URLSearchParams();
    mockPathname = "/";
    mockPush.mockClear();
    mockReplace.mockClear();
    mockCurrentWaveView = null;
    dropData = null;
    mockDropError = null;
    mockDropFetching = false;
    mockDropViewReady = true;
    waveData = null;
    isApp = true;
    mockActiveWaveId = null;
    mockSetActiveWave.mockClear();
    mockRequestMainWavesList.mockClear();
    mockClearLastVisited.mockClear();
    mockIsCompleted = false;
    mockFirstDecisionDone = true;
    mockOutcomesVisible = true;
    latestTabsProps = null;
    mockDialogMountCount = 0;
    mockCreateWaveModal.mockClear();
    mockCreateDirectMessageModal.mockClear();
    mockMobileWaveSubwavesBar.mockClear();
    mockWaveContentTabs.mockClear();
    globalThis.history.replaceState(null, "", "/");
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: { handle: "alice" },
    });
    mockUseWave.mockImplementation((incomingWave?: any) => ({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: true,
      isDm: incomingWave?.chat?.scope?.group?.is_direct_message ?? false,
    }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    globalThis.history.replaceState(null, "", "/");
  });

  it("covers the native wave as soon as the URL requests a drop", () => {
    mockPathname = "/waves/wave-1";
    mockSearchParams.set("drop", "d1");
    const { rerender } = render(<BrainMobile>child</BrainMobile>);
    expect(
      screen.getByRole("status", { name: "Loading…" })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("drop")).not.toBeInTheDocument();
    dropData = { id: "old-drop" };
    rerender(<BrainMobile>child</BrainMobile>);
    expect(screen.getByTestId("single-drop-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("drop")).not.toBeInTheDocument();
    dropData = { id: "d1" };
    rerender(<BrainMobile>child</BrainMobile>);
    expect(screen.queryByTestId("single-drop-loading")).not.toBeInTheDocument();
    expect(screen.getByTestId("drop")).toBeInTheDocument();
  });

  it("restores native route state and chat interaction as the unavailable drop closes", async () => {
    mockPathname = "/waves/wave-1";
    mockSearchParams.set("drop", "d1");
    mockDropError = new Error("Unavailable");
    window.history.replaceState(
      { savedTab: "chat" },
      "",
      "/waves/wave-1?drop=d1&tab=chat#message"
    );
    render(<BrainMobile>child</BrainMobile>);
    fireEvent.keyDown(screen.getByRole("button", { name: "Close panel" }), {
      key: "Escape",
    });
    expect(
      window.location.pathname + window.location.search + window.location.hash
    ).toBe("/waves/wave-1?tab=chat#message");
    expect(window.history.state).toEqual({ savedTab: "chat" });
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId("wave-swipe-surface")).not.toHaveAttribute(
      "inert"
    );
    expect(
      screen.queryByRole("button", { name: "Close panel" })
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByTestId("single-drop-loading")
      ).not.toBeInTheDocument()
    );
  });

  it("shows pending feedback during a retry that retains the previous error", () => {
    mockSearchParams.set("drop", "d1");
    mockDropError = new Error("Unavailable");
    const { rerender } = render(<BrainMobile>child</BrainMobile>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mockRefetchDrop).toHaveBeenCalledTimes(1);
    mockDropFetching = true;
    rerender(<BrainMobile>child</BrainMobile>);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Try again" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading…" })
    ).toBeInTheDocument();
  });

  it("renders BrainDesktopDrop when drop is open", () => {
    mockSearchParams.set("drop", "d1");
    dropData = { id: "d1" };
    render(<BrainMobile>child</BrainMobile>);
    expect(screen.getByTestId("drop")).toBeInTheDocument();
  });

  it("keeps the Drop overlay mounted while its view loads", () => {
    mockSearchParams.set("drop", "d1");
    dropData = { id: "d1" };
    mockDropViewReady = false;
    const { rerender } = render(<BrainMobile>child</BrainMobile>);
    const overlay = screen.getByTestId("wave-drop-overlay");
    expect(screen.getByRole("status", { name: "Loading…" })).toBeVisible();

    mockDropViewReady = true;
    rerender(<BrainMobile>child</BrainMobile>);
    expect(screen.getByTestId("wave-drop-overlay")).toBe(overlay);
    expect(screen.getByTestId("drop")).toBeVisible();
  });

  it("opens rules through the app view and focuses its persistent tab", async () => {
    mockPathname = "/waves/1";
    mockSearchParams.set("tab", "chat");
    mockCurrentWaveView = { waveId: "1", view: BrainView.DEFAULT };
    waveData = createWave();
    render(
      <BrainMobile>
        <SubmissionRulesTrigger />
      </BrainMobile>
    );

    const rulesTrigger = screen.getByRole("button", {
      name: "View submission rules",
    });
    fireEvent.click(rulesTrigger);

    await waitFor(() =>
      expect(latestTabsProps.activeView).toBe(BrainView.CONFIGURATION)
    );
    expect(
      screen.getByRole("button", { name: "Shell Configuration" })
    ).toHaveFocus();
    expect(mockRememberWaveView).toHaveBeenCalledWith({
      waveId: "1",
      view: BrainView.CONFIGURATION,
    });
    // The shared content stays mounted while the shell resolves the rules route.
    // Navigation and focus must not depend on destroying the chat subtree.
    expect(screen.getByRole("button", { name: "View submission rules" })).toBe(
      rulesTrigger
    );
    expect(rulesTrigger).not.toHaveFocus();
  });

  it("shows notifications view when path matches", async () => {
    mockPathname = "/notifications";
    render(<BrainMobile>child</BrainMobile>);
    await waitFor(() => {
      expect(screen.getByTestId("notifications")).toBeInTheDocument();
    });
    expect(mockDialogMountCount).toBe(0);
  });

  it("shows tabs only when wave active or not in app", async () => {
    isApp = true;
    render(<BrainMobile>child</BrainMobile>);
    expect(screen.queryByTestId("tabs")).toBeNull();
    expect(mockDialogMountCount).toBe(0);

    mockSearchParams.set("wave", "1");
    const { rerender } = render(<BrainMobile>child</BrainMobile>);
    await waitFor(() => expect(screen.getByTestId("tabs")).toBeInTheDocument());
    rerender(<div />);
  });

  it.each([
    "/waves/1/decisions",
    "/waves/1/decisions/alpha",
    "/waves/1/decisions/new",
  ])(
    "preserves the selected competition route on a missing wave (%s)",
    (pathname) => {
      mockPathname = pathname;
      mockActiveWaveId = "1";
      render(<BrainMobile>child</BrainMobile>);
      const options = jest.mocked(useWaveData).mock.calls.at(-1)![0];
      expect(options.onWaveNotFound).toBeUndefined();
      act(() => options.onWaveNotFound?.());
      expect(mockPush).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["/waves/1", "/waves"],
    ["/messages/1", "/messages"],
  ])(
    "retains ordinary app missing-wave navigation (%s)",
    (pathname, destination) => {
      mockPathname = pathname;
      mockActiveWaveId = "1";
      mockSearchParams = new URLSearchParams("wave=1&serialNo=23");
      window.history.replaceState(null, "", `${pathname}?${mockSearchParams}`);
      render(<BrainMobile>child</BrainMobile>);
      const options = jest.mocked(useWaveData).mock.calls.at(-1)![0];
      expect(options.onWaveNotFound).toBeDefined();
      act(() => options.onWaveNotFound?.());
      expect(mockPush).toHaveBeenCalledWith(`${destination}?serialNo=23`, {
        scroll: false,
      });
    }
  );

  it.each([
    "/waves/1/decisions/alpha?tab=leaderboard",
    "/waves/2?tab=chat",
    "/network?wave=1",
  ])(
    "ignores a captured missing-wave callback after moving to %s",
    (target) => {
      mockPathname = "/waves/1";
      mockActiveWaveId = "1";
      window.history.replaceState(null, "", mockPathname);
      render(<BrainMobile>child</BrainMobile>);
      const callback = jest.mocked(useWaveData).mock.calls.at(-1)![0]
        .onWaveNotFound;
      expect(callback).toBeDefined();
      window.history.replaceState(null, "", target);
      act(() => callback?.());
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockSetActiveWave).not.toHaveBeenCalled();
    }
  );

  it.each([
    { pathname: "/messages", testId: "messages" },
    { pathname: "/notifications", testId: "notifications" },
  ])(
    "does not load quick-vote stats on the $pathname shell",
    async ({ pathname, testId }) => {
      mockPathname = pathname;

      render(<BrainMobile>child</BrainMobile>);

      await waitFor(() => {
        expect(screen.getByTestId(testId)).toBeInTheDocument();
      });

      expect(mockDialogMountCount).toBe(0);
    }
  );

  it("gives the mobile wave views the active wave's part in the move", async () => {
    const ScopeProbe = () => (
      <span data-testid="move-scope">{useWavesMoveScope()}</span>
    );
    mockSearchParams.set("wave", "1");
    waveData = { ...createWave(false), stays_on_site: true };
    const { unmount } = render(
      <BrainMobile>
        <ScopeProbe />
      </BrainMobile>
    );
    await waitFor(() =>
      expect(screen.getByTestId("move-scope")).toHaveTextContent("stays")
    );
    unmount();

    waveData = { ...createWave(false), stays_on_site: false };
    render(
      <BrainMobile>
        <ScopeProbe />
      </BrainMobile>
    );
    await waitFor(() =>
      expect(screen.getByTestId("move-scope")).toHaveTextContent("moves")
    );
  });

  it("leaves notifications outside the open wave's part in the move", async () => {
    mockPathname = "/notifications";
    // The shell still holds a wave's data, which doesn't own this view.
    waveData = { ...createWave(false), stays_on_site: true };
    render(<BrainMobile>child</BrainMobile>);
    await waitFor(() =>
      expect(screen.getByTestId("notifications")).toHaveTextContent("none")
    );
  });

  it("leaves the move's site-wide scope where no wave is open", async () => {
    const ScopeProbe = () => (
      <span data-testid="move-scope">{useWavesMoveScope()}</span>
    );
    render(
      <BrainMobile>
        <ScopeProbe />
      </BrainMobile>
    );
    await waitFor(() =>
      expect(screen.getByTestId("move-scope")).toHaveTextContent("none")
    );
  });

  it("keeps quick vote out of the default wave chat view in app", async () => {
    mockSearchParams.set("wave", "1");
    waveData = createWave(false);

    render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("tabs")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("waves")).toBeNull();
    expect(screen.queryByTestId("quick-vote-dialog")).toBeNull();
    expect(mockDialogMountCount).toBe(0);
    expect(screen.getByTestId("mobile-subwaves-bar")).toBeInTheDocument();
    expect(mockMobileWaveSubwavesBar).toHaveBeenCalledWith({
      wave: waveData,
    });
  });

  it("switches the secondary bar between subwaves and About sections", async () => {
    mockSearchParams.set("wave", "1");
    waveData = createWave(false);

    const { rerender } = render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("mobile-subwaves-bar")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("about-sections-bar")).toBeNull();

    act(() => {
      latestTabsProps.onViewChange(BrainView.ABOUT);
    });

    const aboutSectionsBar = await screen.findByTestId("about-sections-bar");
    expect(screen.queryByTestId("mobile-subwaves-bar")).toBeNull();
    expect(aboutSectionsBar).toHaveTextContent(SidebarTab.ABOUT);

    fireEvent.click(aboutSectionsBar);
    expect(aboutSectionsBar).toHaveTextContent(SidebarTab.CONFIGURATION);

    act(() => {
      latestTabsProps.onViewChange(BrainView.DEFAULT);
    });

    await waitFor(() => {
      expect(screen.getByTestId("mobile-subwaves-bar")).toBeInTheDocument();
    });
    expect(screen.queryByTestId("about-sections-bar")).toBeNull();

    act(() => {
      latestTabsProps.onViewChange(BrainView.ABOUT);
    });

    expect(await screen.findByTestId("about-sections-bar")).toHaveTextContent(
      SidebarTab.CONFIGURATION
    );

    mockSearchParams.set("wave", "2");
    waveData = { ...createWave(false), id: "2" };
    rerender(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByText("child")).toBeInTheDocument();
    });
    act(() => {
      latestTabsProps.onViewChange(BrainView.ABOUT);
    });

    expect(await screen.findByTestId("about-sections-bar")).toHaveTextContent(
      SidebarTab.ABOUT
    );
  });

  it.each([
    { pathname: "/waves/1", isDirectMessage: false },
    { pathname: "/messages/1", isDirectMessage: true },
  ])(
    "returns from $pathname to its list on an interior swipe",
    async ({ pathname, isDirectMessage }) => {
      mockPathname = pathname;
      mockActiveWaveId = "1";
      waveData = createWave(isDirectMessage);

      render(<BrainMobile>child</BrainMobile>);

      const waveContent = await screen.findByText("child");
      fireEvent.touchStart(waveContent, {
        touches: [{ identifier: 1, clientX: 60, clientY: 100 }],
      });
      fireEvent.touchMove(waveContent, {
        touches: [{ identifier: 1, clientX: 180, clientY: 104 }],
      });
      fireEvent.touchEnd(waveContent, {
        touches: [],
        changedTouches: [{ identifier: 1, clientX: 210, clientY: 106 }],
      });

      expect(mockRequestMainWavesList).toHaveBeenCalledTimes(
        isDirectMessage ? 0 : 1
      );
      await waitFor(() => {
        expect(mockClearLastVisited).toHaveBeenCalledWith(
          isDirectMessage ? "dm" : "wave"
        );
        expect(mockSetActiveWave).toHaveBeenCalledWith(null, {
          isDirectMessage,
        });
      });
    }
  );

  it("enables wave-list swipe when the active wave comes from the URL", async () => {
    mockPathname = "/waves/1";
    mockActiveWaveId = null;
    waveData = createWave(false);

    render(<BrainMobile>child</BrainMobile>);

    const waveContent = await screen.findByText("child");
    fireEvent.touchStart(waveContent, {
      touches: [{ identifier: 1, clientX: 60, clientY: 100 }],
    });
    fireEvent.touchMove(waveContent, {
      touches: [{ identifier: 1, clientX: 180, clientY: 104 }],
    });
    fireEvent.touchEnd(waveContent, {
      touches: [],
      changedTouches: [{ identifier: 1, clientX: 210, clientY: 106 }],
    });

    expect(mockRequestMainWavesList).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(mockClearLastVisited).toHaveBeenCalledWith("wave");
      expect(mockSetActiveWave).toHaveBeenCalledWith(null, {
        isDirectMessage: false,
      });
    });
  });

  it.each([
    { app: false, pathname: "/waves/1", query: "" },
    { app: true, pathname: "/waves/1", query: "drop=drop-1" },
    { app: true, pathname: "/waves/1", query: "create=wave" },
  ])(
    "does not enable wave-list swipe for app=$app path=$pathname query=$query",
    async ({ app, pathname, query }) => {
      isApp = app;
      mockPathname = pathname;
      mockSearchParams = new URLSearchParams(query);
      mockActiveWaveId = "1";
      waveData = createWave(pathname.startsWith("/messages/"));

      render(<BrainMobile>child</BrainMobile>);

      const waveContent = await screen.findByText("child");
      fireEvent.touchStart(waveContent, {
        touches: [{ identifier: 1, clientX: 60, clientY: 100 }],
      });
      fireEvent.touchMove(waveContent, {
        touches: [{ identifier: 1, clientX: 180, clientY: 100 }],
      });
      fireEvent.touchEnd(waveContent, {
        touches: [],
        changedTouches: [{ identifier: 1, clientX: 210, clientY: 100 }],
      });

      expect(mockRequestMainWavesList).not.toHaveBeenCalled();
      expect(mockClearLastVisited).not.toHaveBeenCalled();
      expect(mockSetActiveWave).not.toHaveBeenCalled();
    }
  );

  it("keeps Votes available for guests on memes waves", async () => {
    mockSearchParams.set("wave", "1");
    waveData = createWave(false);
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: null,
    });
    mockUseWave.mockReturnValue({
      isMemesWave: true,
      isCurationWave: false,
      isRankWave: true,
      isDm: false,
    });

    render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => expect(screen.getByTestId("tabs")).toBeInTheDocument());

    act(() => {
      latestTabsProps.onViewChange(BrainView.MY_VOTES);
    });

    await waitFor(() => {
      expect(latestTabsProps.activeView).toBe(BrainView.MY_VOTES);
      expect(screen.getByText("child")).toBeInTheDocument();
    });
  });

  it("keeps the quick-vote runtime off the idle waves shell", async () => {
    mockPathname = "/waves";

    render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("waves")).toBeInTheDocument();
    });

    expect(mockDialogMountCount).toBe(0);
    expect(screen.queryByTestId("quick-vote-dialog")).toBeNull();
  });

  it("shows the profile feed for app /waves?view=profile-feed without quick vote", async () => {
    mockPathname = "/waves";
    mockSearchParams = new URLSearchParams("view=profile-feed");

    render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("profile-feed")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("waves")).toBeNull();
    expect(mockBrainMobileWaves).not.toHaveBeenCalled();
    expect(mockDialogMountCount).toBe(0);
  });

  it("drops a stale local tab selection when navigation context changes", async () => {
    mockSearchParams.set("wave", "1");
    waveData = createWave(false);

    const { rerender } = render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => expect(screen.getByTestId("tabs")).toBeInTheDocument());

    act(() => {
      latestTabsProps.onViewChange(BrainView.ABOUT);
    });

    await waitFor(() => {
      expect(screen.getByTestId("about")).toBeInTheDocument();
    });

    mockSearchParams.delete("wave");
    mockPathname = "/messages";
    waveData = null;
    rerender(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("messages")).toBeInTheDocument();
      expect(screen.queryByTestId("about")).toBeNull();
    });
  });

  it("restores the remembered tab independently when revisiting a wave", async () => {
    mockSearchParams.set("wave", "1");
    waveData = createWave(false);

    const { rerender } = render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => expect(screen.getByTestId("tabs")).toBeInTheDocument());

    act(() => {
      latestTabsProps.onViewChange(BrainView.ABOUT);
    });

    await waitFor(() => {
      expect(screen.getByTestId("about")).toBeInTheDocument();
    });

    mockSearchParams.set("wave", "2");
    waveData = { ...createWave(false), id: "2" };
    rerender(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.queryByTestId("about")).toBeNull();
      expect(screen.getByText("child")).toBeInTheDocument();
    });

    mockSearchParams.set("wave", "1");
    waveData = createWave(false);
    rerender(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("about")).toBeInTheDocument();
      expect(screen.queryByText("child")).toBeNull();
    });
  });

  it("records native tab selection and restores the matching history entry", async () => {
    mockPathname = "/waves/1";
    waveData = createWave(false);
    const { unmount } = render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => expect(screen.getByTestId("tabs")).toBeInTheDocument());
    act(() => {
      latestTabsProps.onViewChange(BrainView.LEADERBOARD);
    });
    expect(mockRememberWaveView).toHaveBeenCalledWith({
      waveId: "1",
      view: BrainView.LEADERBOARD,
    });
    unmount();

    mockCurrentWaveView = { waveId: "1", view: BrainView.LEADERBOARD };
    render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(latestTabsProps.activeView).toBe(BrainView.LEADERBOARD);
      expect(screen.getByText("child")).toBeInTheDocument();
    });
  });

  it.each([
    { app: true, rememberedWaveId: "2" },
    { app: false, rememberedWaveId: "1" },
  ])(
    "ignores history tabs for app=$app remembered wave=$rememberedWaveId",
    async ({ app, rememberedWaveId }) => {
      isApp = app;
      mockPathname = "/waves/1";
      waveData = createWave(false);
      mockCurrentWaveView = {
        waveId: rememberedWaveId,
        view: BrainView.LEADERBOARD,
      };
      render(<BrainMobile>child</BrainMobile>);

      expect(await screen.findByText("child")).toBeInTheDocument();
      expect(screen.queryByTestId("leaderboard")).toBeNull();
      expect(mockRememberWaveView).not.toHaveBeenCalled();
    }
  );

  it("does not remember a non-wave view as a wave tab", async () => {
    mockSearchParams.set("wave", "1");
    waveData = createWave(false);
    window.history.replaceState(null, "", "/waves/1");
    const initial = JSON.stringify({ "1": "ABOUT" });
    localStorage.setItem(WAVE_TAB_STORAGE_KEY, initial);
    render(<BrainMobile>child</BrainMobile>);
    await waitFor(() => expect(screen.getByTestId("tabs")).toBeInTheDocument());
    act(() => latestTabsProps.onViewChange(BrainView.MESSAGES));
    expect(localStorage.getItem(WAVE_TAB_STORAGE_KEY)).toBe(initial);
    expect(getHistoryWaveTab("1")).toBeUndefined();
  });

  it("keeps the selected shell tab when web create modal query changes", async () => {
    isApp = false;
    mockPathname = "/waves";

    const { rerender } = render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("waves")).toBeInTheDocument();
      expect(screen.getByTestId("tabs")).toBeInTheDocument();
    });

    act(() => {
      latestTabsProps.onViewChange(BrainView.MESSAGES);
    });

    await waitFor(() => {
      expect(screen.getByTestId("messages")).toBeInTheDocument();
      expect(screen.queryByTestId("waves")).toBeNull();
    });

    mockSearchParams.set("create", "wave");
    rerender(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("messages")).toBeInTheDocument();
      expect(screen.queryByTestId("waves")).toBeNull();
    });

    mockSearchParams.delete("create");
    rerender(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("messages")).toBeInTheDocument();
      expect(screen.queryByTestId("waves")).toBeNull();
    });
  });

  it("closes app create overlay by replacing only the create query param", () => {
    isApp = true;
    mockPathname = "/waves";
    mockSearchParams = new URLSearchParams(
      "view=following&create=wave&drop=d1"
    );
    globalThis.history.replaceState(
      null,
      "",
      "/waves?view=following&create=wave&drop=d1"
    );
    const replaceState = jest.spyOn(globalThis.history, "replaceState");

    render(<BrainMobile>child</BrainMobile>);

    fireEvent.click(screen.getByRole("button", { name: "Close create wave" }));

    expect(replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/waves?view=following&drop=d1"
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("loads and reuses the page-owned quick-vote runtime across repeated waves footer openings", async () => {
    mockPathname = "/waves";

    render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.getByTestId("waves")).toBeInTheDocument();
    });

    expect(mockDialogMountCount).toBe(0);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Open quick vote from waves footer",
      })
    );

    await waitFor(() => {
      expect(screen.getByText("Session 1")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Close Quick Vote" }));
    expect(screen.queryByTestId("quick-vote-dialog")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Open quick vote from waves footer",
      })
    );

    await waitFor(() => {
      expect(screen.getByText("Session 2")).toBeInTheDocument();
    });
    expect(mockDialogMountCount).toBe(2);
  });

  it("renders the Sales view for non-rank curation waves and falls back when unavailable", async () => {
    mockSearchParams.set("wave", "1");
    waveData = { id: "1", wave: { type: "APPROVE" } };
    mockUseWave.mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
      isRankWave: false,
      isDm: false,
    });

    const { rerender } = render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => expect(screen.getByTestId("tabs")).toBeInTheDocument());

    act(() => {
      latestTabsProps.onViewChange(BrainView.SALES);
    });

    await waitFor(() =>
      expect(screen.getByTestId("sales")).toBeInTheDocument()
    );
    expect(mockMyStreamWaveSales).toHaveBeenCalledWith({ waveId: "1" });

    mockUseWave.mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
      isDm: false,
    });
    rerender(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(screen.queryByTestId("sales")).toBeNull();
      expect(screen.getByText("child")).toBeInTheDocument();
    });
  });

  it.each(["outcome", "outcomes"])(
    "opens retired %s links in Settings regardless of historical visibility",
    async (tab) => {
      mockSearchParams.set("wave", "1");
      mockSearchParams.set("tab", tab);
      waveData = createWave(false);
      const { rerender } = render(<BrainMobile>child</BrainMobile>);
      await waitFor(() => {
        expect(latestTabsProps.activeView).toBe(BrainView.CONFIGURATION);
        expect(screen.getByText("child")).toBeInTheDocument();
      });
      mockOutcomesVisible = false;
      rerender(<BrainMobile>child</BrainMobile>);
      await waitFor(() => {
        expect(latestTabsProps.activeView).toBe(BrainView.CONFIGURATION);
        expect(screen.queryByTestId("outcome")).toBeNull();
        expect(screen.getByText("child")).toBeInTheDocument();
      });
    }
  );

  it("falls back to default when winners becomes unavailable", async () => {
    mockSearchParams.set("wave", "1");
    waveData = createWave(false);
    mockFirstDecisionDone = true;

    const { rerender } = render(<BrainMobile>child</BrainMobile>);

    await waitFor(() => expect(screen.getByTestId("tabs")).toBeInTheDocument());

    act(() => {
      latestTabsProps.onViewChange(BrainView.WINNERS);
    });

    await waitFor(() => {
      expect(latestTabsProps.activeView).toBe(BrainView.WINNERS);
      expect(screen.getByText("child")).toBeInTheDocument();
    });

    mockFirstDecisionDone = false;
    rerender(<BrainMobile>child</BrainMobile>);

    await waitFor(() => {
      expect(latestTabsProps.activeView).toBe(BrainView.DEFAULT);
      expect(screen.queryByTestId("winners")).toBeNull();
      expect(screen.getByText("child")).toBeInTheDocument();
    });
  });
});
