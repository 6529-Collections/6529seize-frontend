import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import MyStreamWave from "@/components/brain/my-stream/MyStreamWave";
import type * as ContentTabContext from "@/components/brain/ContentTabContext";
import { HeaderProvider, useHeaderContext } from "@/contexts/HeaderContext";
import { markMobileLaunchStep } from "@/utils/monitoring/mobileLaunchTiming";
import { useCompetitionEvents } from "@/hooks/competitions/useCompetitionEvents";
import { MyStreamWaveTab } from "@/types/waves.types";
import type { ChatSubmitDropAction } from "@/components/brain/my-stream/chatSubmitDrop.types";
import { useWaveData } from "@/hooks/useWaveData";
import { CompetitionState } from "@/components/competitions/CompetitionState";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiCompetition } from "@/generated/models/ApiCompetition";
import { ApiWaveType } from "@/generated/models/ApiWaveType";

const mockUseCompetitionSubmissionWave = jest.fn(
  (wave: ApiWave | null | undefined, enabled = true) => ({
    wave:
      wave && enabled
        ? {
            ...wave,
            competition: Object.assign(new ApiCompetition(), {
              id: "primary",
              wave_id: wave.id,
              presentation: [],
              capabilities: [],
            }),
          }
        : null,
    pending: false,
    retry: jest.fn(),
  })
);
jest.mock("@/hooks/competitions/useCompetitionSubmissionWave", () => {
  const { useMemo } = jest.requireActual<typeof import("react")>("react");

  return {
    useCompetitionSubmissionWave(
      wave: ApiWave | null | undefined,
      enabled = true
    ) {
      // Match the real hook's stable wave identity across header updates.
      return useMemo(
        () => mockUseCompetitionSubmissionWave(wave, enabled),
        [wave, enabled]
      );
    },
  };
});

jest.mock("@/hooks/competitions/useCompetitionEvents", () => ({
  useCompetitionEvents: jest.fn(),
}));

jest.mock("@/utils/monitoring/mobileLaunchTiming", () => ({
  markMobileLaunchStep: jest.fn(),
}));

const markMobileLaunchStepMock = markMobileLaunchStep as jest.Mock;

const mockEditingDropState: {
  editingDropId: string | null;
  setEditingDropId: jest.Mock;
} = {
  editingDropId: null,
  setEditingDropId: jest.fn(),
};

let mockActiveContentTab = "CHAT";

jest.mock("@/contexts/EditingDropContext", () => ({
  useEditingDrop: () => mockEditingDropState,
  EditingDropProvider: ({ children }: { children: React.ReactNode }) =>
    children,
}));

const mockRegisterWave = jest.fn();
const mockUpdateAvailableTabs = jest.fn();
const mockSetActiveContentTab = jest.fn();
let mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.CONFIGURATION];
const mockWaveTabs = jest.fn(
  (_props: { readonly chatSubmitDropAction: ChatSubmitDropAction }) => (
    <div data-testid="tabs" />
  )
);
const mockCompleteInitialRegistration = jest.fn();
const mockSetQueryData = jest.fn();
const mockSetWaveData = jest.fn();
const mockSetViewMode = jest.fn();
const mockToggleViewMode = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockSharedWaveTabs = jest.fn((_props: { showGalleryToggle: boolean }) => (
  <div data-testid="tabs" />
));
const mockMemesArtSubmissionModal = jest.fn((props: any) =>
  props.isOpen ? <div data-testid="memes-submit-modal" /> : null
);
let mockSearchParams = new URLSearchParams();
let mockPathname = "/waves/wave-1";
const mockWave = {
  id: "wave-1",
  name: "Wave 1",
  chat: { authenticated_user_eligible: true, scope: { group: null } },
  voting: { authenticated_user_eligible: true },
  participation: {
    authenticated_user_eligible: true,
    submission_strategy: null,
  },
  wave: { authenticated_user_eligible_for_admin: false },
  metrics: {},
} as any;
let mockResolvedWave = mockWave;
let mockIsApp = false;
let mockWaveInfo: any;

const getDefaultMockWaveInfo = () => ({
  isRankWave: false,
  isApproveWave: false,
  isMemesWave: false,
  isCurationWave: false,
  isQuorumWave: false,
  isDm: false,
  isChatWave: false,
  participation: {
    canSubmitNow: true,
    currentSubmissions: 0,
    endTime: Date.now() + 60_000,
    hasReachedLimit: false,
    isEligible: true,
    isWithinPeriod: true,
    maxSubmissions: null,
    remainingSubmissions: null,
    startTime: Date.now() - 60_000,
    status: "ACTIVE",
  },
});

jest.mock("@tanstack/react-query", () => ({
  useQuery: jest.fn(() => ({
    data: [],
    isLoading: false,
  })),
  useQueryClient: () => ({
    setQueryData: mockSetQueryData,
  }),
}));

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  useSearchParams: () => mockSearchParams,
}));

jest.mock("react-use", () => ({
  createBreakpoint: () => () => "LG",
}));

jest.mock("@/contexts/TitleContext", () => ({
  useSetWaveData: (waveData: unknown) => mockSetWaveData(waveData),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    activeProfileProxy: null,
    connectedProfile: { handle: "tester" },
  }),
}));

jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () => ({
  QueryKey: {
    DROP: "DROP",
  },
}));

jest.mock("@/components/brain/ContentTabContext", () => ({
  ...jest.requireActual<typeof ContentTabContext>(
    "@/components/brain/ContentTabContext"
  ),
  useContentTab: () => ({
    activeContentTab: mockActiveContentTab,
    availableTabs: mockAvailableTabs,
    setActiveContentTab: mockSetActiveContentTab,
    updateAvailableTabs: mockUpdateAvailableTabs,
  }),
}));

jest.mock("@/hooks/competitions/useWaveCompetitionsTab", () => ({
  useWaveCompetitionsTab: () => ({
    hasCompetitions: false,
    hideCompetitionsTab: false,
    defaultCompetitionId: null,
    defaultSelectionEnabled: false,
  }),
}));

jest.mock("@/hooks/useWaveHasPolls", () => ({
  useWavePollSummary: () => ({ hasPolls: false }),
}));

jest.mock("@/hooks/useWaveTimers", () => ({
  useWaveNavigationPhases: () => ({
    isReady: true,
    voting: { isUpcoming: false, isCompleted: false },
    decisions: { firstDecisionDone: false },
  }),
}));

jest.mock("@/hooks/useWaveData", () => ({
  useWaveData: jest.fn(() => ({
    data: mockResolvedWave,
  })),
}));

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStream: () => ({
    waves: { list: [] },
    directMessages: { list: [] },
    registerWave: mockRegisterWave,
    serverFeedSeed: {
      completeInitialRegistration: mockCompleteInitialRegistration,
    },
  }),
}));

jest.mock("@/hooks/useWaveViewMode", () => ({
  useWaveViewMode: () => ({
    viewMode: "chat",
    setViewMode: mockSetViewMode,
    toggleViewMode: mockToggleViewMode,
  }),
}));

let mockFrozen = false;
jest.mock("@/hooks/useWave", () => ({
  SubmissionStatus: {
    ACTIVE: "ACTIVE",
    ENDED: "ENDED",
    NOT_STARTED: "NOT_STARTED",
  },
  useWave: () => {
    // As useWave reads the move: once frozen, paused unless the scope
    // around it is a wave that stays.
    const { useWavesMoveScope } = jest.requireActual<
      typeof import("@/components/waves-move/WavesMoveScope")
    >("@/components/waves-move/WavesMoveScope");
    const scope = useWavesMoveScope();
    if (!mockFrozen || scope === "stays") {
      return mockWaveInfo;
    }
    return {
      ...mockWaveInfo,
      participation: {
        ...mockWaveInfo.participation,
        isPausedForMove: true,
        canSubmitNow: false,
      },
    };
  },
}));

jest.mock("@/hooks/waves/useApprovalWaveStatus", () => ({
  useApprovalWaveStatus: () => ({
    isVotingControlsLocked: false,
  }),
}));

jest.mock("@/hooks/waves/useWaveMetadata", () => ({
  useWaveMetadata: () => ({ isPending: false }),
  useWaveOutcomeVisibility: () => true,
  useWaveSubmissionButtonLabelOverride: () => null,
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({ isApp: mockIsApp }),
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveChat", () => ({
  __esModule: true,
  default: () => <div data-testid="chat" />,
}));

// Where the wave's notices go; their own tests cover what they say.
jest.mock("@/components/chain-waves/ChainCatchingUpNotice", () => ({
  __esModule: true,
  default: () => <div data-testid="chain-catching-up-slot" />,
}));
jest.mock("@/components/waves-move/WavesMoveNotice", () => ({
  __esModule: true,
  default: () => <div data-testid="waves-move-slot" />,
}));

jest.mock(
  "@/components/brain/my-stream/curations/MyStreamWaveCurationContent",
  () => ({
    __esModule: true,
    default: () => <div data-testid="curation" />,
  })
);

jest.mock("@/components/brain/my-stream/MyStreamWaveLeaderboard", () => ({
  __esModule: true,
  default: () => <div data-testid="leaderboard" />,
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveSubmissions", () => ({
  __esModule: true,
  default: () => <div data-testid="submissions" />,
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveOutcome", () => ({
  __esModule: true,
  default: () => <div data-testid="outcome" />,
}));

jest.mock("@/components/waves/winners/WaveWinners", () => ({
  WaveWinners: () => <div data-testid="winners" />,
}));

jest.mock("@/components/brain/my-stream/tabs/MyStreamWaveTabs", () => ({
  MyStreamWaveTabs: (props: {
    readonly chatSubmitDropAction: ChatSubmitDropAction;
    readonly showGalleryToggle: boolean;
  }) => {
    mockWaveTabs(props);
    return mockSharedWaveTabs(props);
  },
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveDesktopTabs", () => ({
  __esModule: true,
  default: () => <div data-testid="competition-tabs" />,
}));

jest.mock("@/components/waves/memes/LazyMemesArtSubmissionModal", () => ({
  __esModule: true,
  default: (props: any) => mockMemesArtSubmissionModal(props),
}));

jest.mock("@/components/brain/my-stream/votes/MyStreamWaveMyVotes", () => ({
  __esModule: true,
  default: () => <div data-testid="my-votes" />,
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveFAQ", () => ({
  __esModule: true,
  default: () => <div data-testid="faq" />,
}));

jest.mock("@/components/brain/my-stream/MyStreamWaveSales", () => ({
  __esModule: true,
  default: () => <div data-testid="sales" />,
}));

const HeaderActionProbe = () => {
  const { waveDropAction } = useHeaderContext();
  return (
    <div>
      <div data-testid="header-action">{waveDropAction?.label ?? "none"}</div>
      {waveDropAction && (
        <button
          type="button"
          disabled={!waveDropAction.canOpen}
          onClick={waveDropAction.onOpen}
        >
          Open header action
        </button>
      )}
    </div>
  );
};

const renderWave = (editingDropId: string | null = null) => {
  mockEditingDropState.editingDropId = editingDropId;

  return render(
    <HeaderProvider>
      <MyStreamWave waveId="wave-1" />
      <HeaderActionProbe />
    </HeaderProvider>
  );
};

describe("MyStreamWave registration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsApp = false;
    mockActiveContentTab = "CHAT";
    mockWaveInfo = getDefaultMockWaveInfo();
    mockResolvedWave = mockWave;
    mockFrozen = false;
    mockSearchParams = new URLSearchParams();
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.CONFIGURATION];
    mockPathname = "/waves/wave-1";
    window.history.replaceState(null, "", mockPathname);
  });

  it("registers the mounted wave for direct URL loads", async () => {
    renderWave();
    expect(useCompetitionEvents).toHaveBeenCalledWith("wave-1", true);

    await waitFor(() => {
      expect(mockRegisterWave).toHaveBeenCalledWith("wave-1", true);
      expect(mockUseCompetitionSubmissionWave).toHaveBeenCalledWith(
        mockResolvedWave,
        true
      );
      expect(mockCompleteInitialRegistration).toHaveBeenCalledWith("wave-1");
      expect(mockUpdateAvailableTabs).toHaveBeenCalledWith(
        expect.objectContaining({ waveId: "wave-1" })
      );
    });
  });

  it("keeps the desktop leaderboard panel in place while its code loads", async () => {
    mockActiveContentTab = MyStreamWaveTab.LEADERBOARD;
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.LEADERBOARD];
    renderWave();

    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("id", "my-stream-wave-tabpanel-leaderboard");
    expect(screen.getByRole("status")).toHaveTextContent("Loading drops...");
    expect(panel).toContainElement(await screen.findByTestId("leaderboard"));
    expect(screen.queryByText("Loading drops...")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chat")).not.toBeInTheDocument();
  });

  it.each([
    { pathname: "/waves/wave-1", visible: true },
    { pathname: "/waves/wave-1/decisions/alpha", visible: false },
  ])(
    "scopes the shared Chat gallery action on $pathname with a native submission target",
    ({ pathname, visible }) => {
      mockPathname = pathname;
      mockResolvedWave = {
        ...mockWave,
        wave: { ...mockWave.wave, type: ApiWaveType.Chat },
      };
      renderWave();
      expect(mockUseCompetitionSubmissionWave).toHaveBeenCalledWith(
        mockResolvedWave,
        true
      );
      expect(mockSharedWaveTabs).toHaveBeenCalledWith(
        expect.objectContaining({ showGalleryToggle: visible })
      );
    }
  );

  it.each([
    "/waves/wave-1/decisions",
    "/waves/wave-1/decisions/alpha",
    "/waves/wave-1/decisions/new",
  ])(
    "keeps the competition error route available on a missing wave (%s)",
    (pathname) => {
      mockPathname = pathname;
      renderWave();
      const options = jest.mocked(useWaveData).mock.calls.at(-1)![0];
      expect(options.onWaveNotFound).toBeUndefined();
      act(() => options.onWaveNotFound?.());
      expect(mockPush).not.toHaveBeenCalled();
    }
  );

  it("renders the competition error and Retry without wave metadata", () => {
    mockPathname = "/waves/wave-1/decisions/alpha";
    mockResolvedWave = undefined;
    const retry = jest.fn();
    render(
      <HeaderProvider>
        <MyStreamWave
          waveId="wave-1"
          competitionContent={<CompetitionState error retry={retry} />}
        />
      </HeaderProvider>
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This decision could not be loaded"
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("shows loading identity without mounting chat or unrelated competition content", () => {
    mockResolvedWave = undefined;
    render(
      <HeaderProvider>
        <MyStreamWave
          waveId="wave-1"
          competitionContent={<CompetitionState error retry={jest.fn()} />}
        />
      </HeaderProvider>
    );
    expect(screen.getByRole("status")).toHaveTextContent("Loading wave…");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByTestId("chat")).toBeNull();
  });

  it.each([
    ["/waves/wave-1", "/waves"],
    ["/messages/wave-1", "/messages"],
  ])(
    "still clears an ordinary missing-wave route (%s)",
    (pathname, destination) => {
      mockPathname = pathname;
      mockSearchParams = new URLSearchParams("wave=wave-1&serialNo=23");
      window.history.replaceState(null, "", `${pathname}?${mockSearchParams}`);
      renderWave();
      const options = jest.mocked(useWaveData).mock.calls.at(-1)![0];
      expect(options.onWaveNotFound).toBeDefined();
      act(() => options.onWaveNotFound?.());
      expect(mockPush).toHaveBeenCalledWith(`${destination}?serialNo=23`, {
        scroll: false,
      });
    }
  );

  it.each([
    "/waves/wave-1/decisions/alpha?tab=leaderboard",
    "/waves/wave-2?tab=chat",
    "/network?wave=wave-1",
  ])(
    "ignores a captured missing-wave callback after moving to %s",
    (target) => {
      renderWave();
      const callback = jest.mocked(useWaveData).mock.calls.at(-1)![0]
        .onWaveNotFound;
      expect(callback).toBeDefined();
      window.history.replaceState(null, "", target);
      act(() => callback?.());
      expect(mockPush).not.toHaveBeenCalled();
    }
  );

  it("renders embedded competition tabs without a second wave header", () => {
    render(
      <HeaderProvider>
        <MyStreamWave waveId="wave-1" competitionOnly />
      </HeaderProvider>
    );
    expect(screen.getByTestId("competition-tabs")).toBeVisible();
    expect(useCompetitionEvents).toHaveBeenCalledWith("wave-1", false);
    expect(screen.queryByTestId("tabs")).not.toBeInTheDocument();
  });

  it("keeps a staying wave's submit action open after the freeze, and pauses a moving wave's", () => {
    mockFrozen = true;
    mockResolvedWave = { ...mockWave, stays_on_site: true };
    const staying = renderWave();
    expect(
      mockWaveTabs.mock.calls.at(-1)?.[0].chatSubmitDropAction.canOpen
    ).toBe(true);
    staying.unmount();

    mockResolvedWave = { ...mockWave, stays_on_site: false };
    renderWave();
    expect(
      mockWaveTabs.mock.calls.at(-1)?.[0].chatSubmitDropAction.canOpen
    ).toBe(false);
  });

  it("puts the catching-up notice above the move notice in a wave, and neither in a DM", () => {
    const inWave = renderWave();
    const catchingUp = screen.getByTestId("chain-catching-up-slot");
    expect(
      catchingUp.compareDocumentPosition(
        screen.getByTestId("waves-move-slot")
      ) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    inWave.unmount();

    mockWaveInfo = { ...getDefaultMockWaveInfo(), isDm: true };
    renderWave();
    expect(
      screen.queryByTestId("chain-catching-up-slot")
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("waves-move-slot")).not.toBeInTheDocument();
  });

  it("keeps native rules navigation when Configuration is not registered", () => {
    mockAvailableTabs = [MyStreamWaveTab.CHAT];
    renderWave();
    const action = mockWaveTabs.mock.calls.at(-1)?.[0].chatSubmitDropAction;
    expect(action).toBeDefined();
    expect(action?.onViewRules).toBeUndefined();
  });

  it.each([false, true])(
    "retains existing local rules navigation for available web tabs or app mode: %s",
    (isApp) => {
      mockIsApp = isApp;
      if (isApp) mockAvailableTabs = [MyStreamWaveTab.CHAT];
      renderWave();
      const action = mockWaveTabs.mock.calls.at(-1)?.[0].chatSubmitDropAction;
      expect(action?.onViewRules).toBeDefined();
      action?.onViewRules?.();
      expect(mockSetActiveContentTab).toHaveBeenCalledWith(
        MyStreamWaveTab.CONFIGURATION
      );
    }
  );

  it("marks wave metadata as loaded for launch timing", async () => {
    renderWave();

    await waitFor(() => {
      expect(markMobileLaunchStepMock).toHaveBeenCalledWith(
        "wave_metadata_loaded"
      );
    });
  });

  it("exposes the app header drop action outside edit mode", async () => {
    mockIsApp = true;

    renderWave();

    await waitFor(() => {
      expect(screen.getByTestId("header-action")).toHaveTextContent(
        "Submit drop"
      );
    });
    expect(screen.queryByTestId("competition-tabs")).not.toBeInTheDocument();
    expect(mockUpdateAvailableTabs).toHaveBeenCalledWith(
      expect.objectContaining({
        waveId: "wave-1",
        hasAuthenticatedProfile: true,
        votingState: "ONGOING",
      })
    );
  });

  it("does not expose the app header drop action while editing", async () => {
    mockIsApp = true;

    renderWave("drop-1");

    await waitFor(() => {
      expect(screen.getByTestId("header-action")).toHaveTextContent("none");
    });
  });

  it.each(["CHAT", "LEADERBOARD"])(
    "exposes the app header memes submit action on %s",
    async (tab) => {
      mockIsApp = true;
      mockActiveContentTab = tab;
      mockWaveInfo = {
        ...getDefaultMockWaveInfo(),
        isMemesWave: true,
      };

      renderWave();

      await waitFor(() => {
        expect(screen.getByTestId("header-action")).toHaveTextContent(
          "Submit Work to The Memes"
        );
      });

      fireEvent.click(
        screen.getByRole("button", { name: "Open header action" })
      );

      expect(screen.getByTestId("memes-submit-modal")).toBeInTheDocument();
    }
  );
});
