import { MainStageTabTransitionProvider } from "@/components/brain/MainStageTabTransition";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MyStreamWaveTab } from "@/types/waves.types";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { Time } from "@/helpers/time";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";

const setActiveTab = jest.fn();
const searchParamsGet = jest.fn();
const onSelectCuration = jest.fn();
let mockCurations: ApiWaveCuration[] = [];
let mockWavePollSummary = { hasPolls: false, unansweredPolls: 0 };
let mockPathname = "/waves/wave-1";

jest.mock("@/components/brain/my-stream/WaveChatUnread", () => ({
  WaveChatUnreadBadge: () => null,
}));

jest.mock("@/hooks/competitions/useWaveCompetitionsTab", () => ({
  useWaveCompetitionsTab: () => ({ hasCompetitions: false, activeCount: 0 }),
}));

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => mockPathname,
  useSearchParams: () => ({
    get: searchParamsGet,
  }),
}));

jest.mock("@/components/brain/ContentTabContext", () => {
  const actual = jest.requireActual(
    "../../../../components/brain/ContentTabContext"
  );
  return {
    __esModule: true,
    ...actual,
    useContentTab: () => ({
      availableTabs: mockAvailableTabs,
    }),
  };
});

jest.mock("@/hooks/useWave", () => ({
  useWave: () => ({
    ...mockWaveInfo,
    pauses: {
      isPaused: false,
      currentPause: null,
      nextPause: null,
      showPause: jest.fn(() => null),
      hasDecisionsBeforePause: jest.fn(() => false),
      filterDecisionsDuringPauses: jest.fn((decisions) => decisions),
      getNextValidDecision: jest.fn(() => null),
    },
  }),
}));

jest.mock("@/hooks/useWaveTimers", () => ({
  useWaveNavigationPhases: () => ({
    isReady: true,
    voting: mockVoting,
    decisions: { firstDecisionDone: false },
  }),
}));

jest.mock("@/hooks/waves/useDecisionPoints", () => ({
  useDecisionPoints: () => ({
    allDecisions: mockDecisions,
    hasMoreFuture: false,
    loadMoreFuture: jest.fn(),
  }),
}));

jest.mock("@/hooks/waves/useWaveCurationTabs", () => ({
  useWaveCurationTabs: () => ({ data: mockCurations }),
}));

jest.mock("@/hooks/waves/useWaveCurationReorderMutation", () => ({
  useWaveCurationReorderMutation: () => ({
    reorderCuration: jest.fn(),
    isPending: false,
  }),
}));

const mockApproveLabels = {
  approvals: "Proposals",
  approved: "Approved",
};

jest.mock("@/hooks/waves/useWaveMetadata", () => ({
  useApproveWaveCustomTabLabels: () => mockApproveLabels,
  useWaveOutcomeVisibility: () => mockOutcomesVisible,
  useWaveSubmissionButtonLabelOverride: () => null,
}));

jest.mock("@/hooks/useProfileWave", () => ({
  getProfileWaveIdentity: () => "",
  useProfileWave: () => ({ data: null }),
}));

jest.mock("@/hooks/useWaveHasPolls", () => ({
  useWaveHasPolls: () => mockWavePollSummary.hasPolls,
  useWavePollSummary: () => mockWavePollSummary,
}));

jest.mock("@/components/waves/leaderboard/time/CompactTimeCountdown", () => ({
  __esModule: true,
  CompactTimeCountdown: ({ timeLeft }: any) => (
    <div data-testid="countdown">{timeLeft.seconds}</div>
  ),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

import MyStreamWaveDesktopTabs from "@/components/brain/my-stream/MyStreamWaveDesktopTabs";

let mockAvailableTabs: MyStreamWaveTab[] = [];
let mockWaveInfo: any = {
  isChatWave: false,
  isApproveWave: false,
  isMemesWave: false,
  isCurationWave: false,
  isRankWave: false,
};
let mockVoting = { isUpcoming: false, isCompleted: false, isInProgress: true };
let mockDecisions: { timestamp: number }[] = [];
let mockOutcomesVisible = true;
const { useAuth } = require("@/components/auth/Auth");

function renderComponent(activeTab: MyStreamWaveTab = MyStreamWaveTab.CHAT) {
  return render(tabRow(activeTab));
}

function tabRow(activeTab: MyStreamWaveTab) {
  return (
    <MyStreamWaveDesktopTabs
      activeTab={activeTab}
      wave={
        {
          id: "wave-1",
          author: { id: "author-1", handle: "author" },
          chat: { scope: { group: { is_direct_message: false } } },
          wave: {
            type: ApiWaveType.Approve,
            authenticated_user_eligible_for_admin: false,
          },
        } as any
      }
      setActiveTab={setActiveTab}
      activeCurationId={null}
      onSelectCuration={onSelectCuration}
    />
  );
}

beforeEach(() => {
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  jest.clearAllMocks();
  mockCurations = [];
  mockApproveLabels.approvals = "Proposals";
  mockApproveLabels.approved = "Approved";
  searchParamsGet.mockReturnValue(null);
  mockPathname = "/waves/wave-1";
  mockAvailableTabs = [MyStreamWaveTab.CHAT];
  mockWaveInfo = {
    isChatWave: false,
    isApproveWave: false,
    isMemesWave: false,
    isCurationWave: false,
    isRankWave: false,
  };
  mockVoting = { isUpcoming: false, isCompleted: false, isInProgress: true };
  mockDecisions = [];
  mockOutcomesVisible = true;
  mockWavePollSummary = { hasPolls: false, unansweredPolls: 0 };
  (useAuth as jest.Mock).mockReturnValue({
    connectedProfile: { handle: "alice" },
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: jest.fn().mockReturnValue({ matches: false }),
  });
});

const setMobileScrollMetrics = (
  scroller: HTMLElement,
  {
    clientWidth,
    scrollLeft,
    scrollWidth,
  }: {
    readonly clientWidth: number;
    readonly scrollLeft: number;
    readonly scrollWidth: number;
  }
) => {
  Object.defineProperties(scroller, {
    clientWidth: { configurable: true, value: clientWidth },
    scrollLeft: { configurable: true, value: scrollLeft, writable: true },
    scrollWidth: { configurable: true, value: scrollWidth },
  });
};

describe("MyStreamWaveDesktopTabs", () => {
  it.each([true, false])(
    "restores an activated tab on route remount only while focus has not moved (moved: %s)",
    async (moved) => {
      mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.LEADERBOARD];
      const route = (tab: MyStreamWaveTab) => (
        <MainStageTabTransitionProvider>
          <button type="button">Outside</button>
          <div key={tab}>{tabRow(tab)}</div>
        </MainStageTabTransitionProvider>
      );
      const { rerender } = render(route(MyStreamWaveTab.CHAT));
      const target = () => {
        const row = screen.getAllByRole("tablist").at(-1);
        if (!row) throw new Error("Missing desktop tablist");
        return within(row).getByRole("tab", { name: "Leaderboard" });
      };
      const before = target();
      act(() => before.focus());
      fireEvent.click(before);
      const outside = screen.getByRole("button", { name: "Outside" });
      if (moved) act(() => outside.focus());
      rerender(route(MyStreamWaveTab.LEADERBOARD));
      const after = target();
      expect(after).not.toBe(before);
      Object.defineProperty(after, "getClientRects", {
        value: () => [new DOMRect(0, 0, 48, 48)],
      });
      await act(
        () =>
          new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      );
      expect(moved ? outside : after).toHaveFocus();
    }
  );

  it("roves within each row without activating tabs, including wrap and boundaries", () => {
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.POLLS,
    ];
    renderComponent();

    for (const row of screen.getAllByRole("tablist")) {
      const tabs = within(row).getAllByRole("tab");
      const chat = within(row).getByRole("tab", { name: "Chat" });
      const last = within(row).getByRole("tab", { name: "Polls" });
      const next = within(row).getByRole("tab", { name: "Leaderboard" });
      expect(within(row).queryAllByRole("status")).toHaveLength(0);
      expect(tabs.filter((tab) => tab.tabIndex === 0)).toEqual([chat]);
      act(() => chat.focus());
      fireEvent.keyDown(chat, { key: "ArrowLeft" });
      expect(last).toHaveFocus();
      fireEvent.keyDown(last, { key: "ArrowRight" });
      expect(chat).toHaveFocus();
      fireEvent.keyDown(chat, { key: "ArrowRight" });
      expect(next).toHaveFocus();
      expect(tabs.filter((tab) => tab.tabIndex === 0)).toEqual([next]);
      fireEvent.keyDown(next, { key: "End" });
      expect(last).toHaveFocus();
      fireEvent.keyDown(last, { key: "Home" });
      expect(chat).toHaveFocus();
      fireEvent.keyDown(chat, { key: "ArrowRight", altKey: true });
      expect(chat).toHaveFocus();
      expect(chat).toHaveAttribute("aria-selected", "true");
    }
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it.each(["pathname", "query"])(
    "shows Votes for an explicitly selected chat competition from the %s without default data",
    (source) => {
      mockWaveInfo.isChatWave = true;
      mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.MY_VOTES];
      if (source === "pathname") {
        mockPathname = "/waves/wave-1/decisions/older";
      } else {
        searchParamsGet.mockImplementation((key) =>
          key === "competition" ? "older" : null
        );
      }
      renderComponent();
      expect(
        screen.getAllByRole("tab", { name: "Votes", hidden: true })
      ).toHaveLength(2);
    }
  );
  it("places Settings and Competitions before curations in both tab rows", () => {
    mockWaveInfo.isRankWave = true;
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.CONFIGURATION,
      MyStreamWaveTab.COMPETITIONS,
    ];
    mockCurations = [
      {
        id: "curation-1",
        name: "Curators' choice",
        wave_id: "wave-1",
        group_id: "group-1",
        priority_order: 1,
        created_at: 1,
        updated_at: 1,
      },
    ];
    renderComponent();
    for (const row of screen.getAllByRole("tablist")) {
      expect(
        within(row)
          .getAllByRole("tab")
          .map((tab) => tab.textContent)
      ).toEqual([
        "Chat",
        "Leaderboard",
        "Votes",
        "Settings",
        "Decisions",
        "Curators' choice",
      ]);
    }
  });
  it("keeps curations selectable in both desktop and mobile web tab strips", () => {
    mockCurations = [
      {
        id: "curation-1",
        name: "Curators' choice",
        wave_id: "wave-1",
        group_id: "group-1",
        priority_order: 1,
        created_at: 1,
        updated_at: 1,
      },
    ];

    renderComponent();

    const tabs = screen.getAllByRole("tab", { name: "Curators' choice" });
    expect(tabs).toHaveLength(2);
    tabs.forEach((tab) => {
      fireEvent.click(tab);
      expect(onSelectCuration).toHaveBeenLastCalledWith("curation-1");
    });
  });

  it("renders Polls for chat waves when available", () => {
    mockWaveInfo = {
      isChatWave: true,
      isApproveWave: false,
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
    };
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.POLLS];

    renderComponent();

    expect(screen.getAllByText("Chat").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Polls").length).toBeGreaterThan(0);
  });

  it("localizes both tab rows while selecting the same Polls tab", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("es-ES");
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.POLLS];
    renderComponent();

    const name = t("es-ES", "wave.navigation.polls");
    expect(name).not.toBe("Polls");
    const tabs = screen.getAllByRole("tab", { name });
    expect(tabs).toHaveLength(2);
    for (const tab of tabs) {
      setActiveTab.mockClear();
      fireEvent.click(tab);
      expect(setActiveTab).toHaveBeenLastCalledWith(MyStreamWaveTab.POLLS);
    }
  });

  it("renders unanswered poll count on the Polls tab", () => {
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.POLLS];
    mockWavePollSummary = { hasPolls: true, unansweredPolls: 7 };

    renderComponent();

    expect(
      screen.getAllByRole("tab", { name: /polls/i }).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("7").length).toBeGreaterThan(0);
  });

  it("filters hidden Votes without correcting the active tab", () => {
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.LEADERBOARD,
    ];
    renderComponent(MyStreamWaveTab.MY_VOTES);
    expect(screen.getAllByText("Chat").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Leaderboard").length).toBeGreaterThan(0);
    expect(screen.queryByText("Votes")).toBeNull();
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it("shows Votes for curation waves", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: false,
      isMemesWave: false,
      isCurationWave: true,
      isRankWave: false,
    };
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.SALES,
      MyStreamWaveTab.MY_VOTES,
    ];
    renderComponent(MyStreamWaveTab.MY_VOTES);

    expect(screen.getAllByText("Sales").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Votes").length).toBeGreaterThan(0);
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it("shows Votes for authenticated normal rank waves", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: false,
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: true,
    };
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.OUTCOME,
      MyStreamWaveTab.MY_VOTES,
    ];

    renderComponent(MyStreamWaveTab.MY_VOTES);

    expect(screen.getAllByText("Votes").length).toBeGreaterThan(0);
  });

  it("shows Polls when available and activates it", () => {
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.POLLS];

    renderComponent(MyStreamWaveTab.CHAT);

    for (const tab of screen.getAllByRole("tab", { name: "Polls" })) {
      setActiveTab.mockClear();
      fireEvent.click(tab);
      expect(setActiveTab).toHaveBeenLastCalledWith(MyStreamWaveTab.POLLS);
    }
  });

  it("shows Votes for guests on normal rank waves", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: false,
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: true,
    };
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.OUTCOME,
      MyStreamWaveTab.MY_VOTES,
    ];
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: null,
    });

    renderComponent(MyStreamWaveTab.MY_VOTES);

    expect(screen.getAllByText("Chat").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Leaderboard").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Votes").length).toBeGreaterThan(0);
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it("omits Votes when the memes mock identifies neither a competition nor a curation", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: false,
      isMemesWave: true,
      isCurationWave: false,
      isRankWave: false,
    };
    mockAvailableTabs = [
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.OUTCOME,
      MyStreamWaveTab.FAQ,
    ];
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: null,
    });

    renderComponent(MyStreamWaveTab.MY_VOTES);

    expect(screen.getAllByText("Leaderboard").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Chat").length).toBeGreaterThan(0);
    expect(screen.queryByText("Votes")).toBeNull();
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it("shows Votes for authenticated normal approve waves", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: true,
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
    };
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.OUTCOME,
      MyStreamWaveTab.MY_VOTES,
    ];

    renderComponent(MyStreamWaveTab.MY_VOTES);

    expect(screen.getAllByText("Votes").length).toBeGreaterThan(0);
  });

  it("shows Votes for guests on normal approve waves", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: true,
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
    };
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.OUTCOME,
      MyStreamWaveTab.MY_VOTES,
    ];
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: null,
    });

    renderComponent(MyStreamWaveTab.MY_VOTES);

    expect(screen.getAllByText("Chat").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Proposals").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Votes").length).toBeGreaterThan(0);
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it("sets the active tab when a visible standard tab is clicked", () => {
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.LEADERBOARD];
    renderComponent(MyStreamWaveTab.CHAT);

    for (const tab of screen.getAllByRole("tab", { name: "Leaderboard" })) {
      setActiveTab.mockClear();
      fireEvent.click(tab);
      expect(setActiveTab).toHaveBeenLastCalledWith(MyStreamWaveTab.LEADERBOARD);
    }
  });

  it("shows compact scroll controls only where more tabs are available", () => {
    mockAvailableTabs = [
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.OUTCOME,
    ];
    const { container } = renderComponent(MyStreamWaveTab.LEADERBOARD);
    const scroller = container.querySelector<HTMLElement>(
      '[data-wave-tabs-scroll="mobile"]'
    );
    expect(scroller).not.toBeNull();
    if (!scroller) return;

    setMobileScrollMetrics(scroller, {
      clientWidth: 240,
      scrollLeft: 0,
      scrollWidth: 520,
    });
    fireEvent(window, new Event("resize"));

    const unavailableLeftControl = screen.getByRole("button", {
      name: "Scroll wave sections left",
    });
    expect(unavailableLeftControl).toHaveClass("tw-invisible");
    expect(unavailableLeftControl).toHaveAttribute("tabindex", "-1");
    const rightControl = screen.getByRole("button", {
      name: "Scroll wave sections right",
    });
    expect(rightControl).toBeInTheDocument();
    expect(rightControl.querySelector("svg")).toHaveClass("tw-translate-x-1.5");

    scroller.scrollLeft = 120;
    fireEvent.scroll(scroller);
    const leftControl = screen.getByRole("button", {
      name: "Scroll wave sections left",
    });
    expect(leftControl).toBeInTheDocument();
    expect(leftControl.querySelector("svg")).toHaveClass("-tw-translate-x-1.5");
    expect(
      screen.getByRole("button", { name: "Scroll wave sections right" })
    ).toBeInTheDocument();

    scroller.scrollLeft = 280;
    fireEvent.scroll(scroller);
    expect(
      screen.getByRole("button", { name: "Scroll wave sections left" })
    ).toBeInTheDocument();
    const unavailableRightControl = screen.getByRole("button", {
      name: "Scroll wave sections right",
    });
    expect(unavailableRightControl).toHaveClass("tw-invisible");
    expect(unavailableRightControl).toHaveAttribute("tabindex", "-1");

    setMobileScrollMetrics(scroller, {
      clientWidth: 520,
      scrollLeft: 0,
      scrollWidth: 520,
    });
    fireEvent(window, new Event("resize"));
    for (const control of screen.getAllByRole("button", {
      name: /scroll wave sections/i,
    })) {
      expect(control).toHaveClass("tw-invisible");
      expect(control).toHaveAttribute("tabindex", "-1");
    }
  });

  it("scrolls compact tabs and respects reduced motion", () => {
    mockAvailableTabs = [
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.OUTCOME,
    ];
    const { container } = renderComponent(MyStreamWaveTab.LEADERBOARD);
    const scroller = container.querySelector<HTMLElement>(
      '[data-wave-tabs-scroll="mobile"]'
    );
    expect(scroller).not.toBeNull();
    if (!scroller) return;

    const scrollBy = jest.fn();
    Object.defineProperty(scroller, "scrollBy", {
      configurable: true,
      value: scrollBy,
    });
    setMobileScrollMetrics(scroller, {
      clientWidth: 200,
      scrollLeft: 0,
      scrollWidth: 500,
    });
    fireEvent(window, new Event("resize"));
    fireEvent.click(
      screen.getByRole("button", { name: "Scroll wave sections right" })
    );

    expect(scrollBy).toHaveBeenLastCalledWith({
      behavior: "smooth",
      left: 160,
    });

    (window.matchMedia as jest.Mock).mockReturnValue({ matches: true });
    fireEvent.click(
      screen.getByRole("button", { name: "Scroll wave sections right" })
    );
    expect(scrollBy).toHaveBeenLastCalledWith({
      behavior: "auto",
      left: 160,
    });
  });

  it("keeps focus available when a compact scroll edge is reached", async () => {
    mockAvailableTabs = [
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.OUTCOME,
    ];
    const { container } = renderComponent(MyStreamWaveTab.LEADERBOARD);
    const scroller = container.querySelector<HTMLElement>(
      '[data-wave-tabs-scroll="mobile"]'
    );
    expect(scroller).not.toBeNull();
    if (!scroller) return;

    setMobileScrollMetrics(scroller, {
      clientWidth: 200,
      scrollLeft: 0,
      scrollWidth: 500,
    });
    fireEvent(window, new Event("resize"));
    const rightControl = screen.getByRole("button", {
      name: "Scroll wave sections right",
    });
    rightControl.focus();

    scroller.scrollLeft = 300;
    fireEvent.scroll(scroller);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Scroll wave sections left" })
      ).toHaveFocus();
    });
  });

  it("keeps Sales hidden outside curation waves", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: false,
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
    };
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.SALES];
    renderComponent(MyStreamWaveTab.SALES);

    expect(screen.getAllByText("Chat").length).toBeGreaterThan(0);
    expect(screen.queryByText("Sales")).toBeNull();
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it("keeps FAQ hidden outside memes waves", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: false,
      isMemesWave: false,
      isCurationWave: true,
      isRankWave: false,
    };
    mockAvailableTabs = [MyStreamWaveTab.CHAT, MyStreamWaveTab.FAQ];
    renderComponent(MyStreamWaveTab.FAQ);

    expect(screen.getAllByText("Chat").length).toBeGreaterThan(0);
    expect(screen.queryByText("FAQ")).toBeNull();
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it("does not render countdown; parent header handles it", () => {
    const spy = jest.spyOn(Time, "currentMillis").mockReturnValue(0);
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: false,
      isMemesWave: true,
      isCurationWave: false,
      isRankWave: false,
    };
    mockAvailableTabs = [MyStreamWaveTab.CHAT];
    mockDecisions = [{ timestamp: 10000 }];
    renderComponent(MyStreamWaveTab.CHAT);
    expect(screen.queryByTestId("countdown")).toBeNull();
    spy.mockRestore();
  });

  it("renames approve wave tabs", () => {
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: true,
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
    };
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.WINNERS,
    ];

    renderComponent(MyStreamWaveTab.LEADERBOARD);

    expect(screen.getAllByText("Chat").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Proposals").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Approved").length).toBeGreaterThan(0);
    expect(screen.queryByText("Leaderboard")).toBeNull();
    expect(screen.queryByText("Winners")).toBeNull();
  });

  it("uses custom approve wave tab labels", () => {
    mockApproveLabels.approvals = "Candidates";
    mockApproveLabels.approved = "Selected";
    mockWaveInfo = {
      isChatWave: false,
      isApproveWave: true,
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
    };
    mockAvailableTabs = [
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.WINNERS,
    ];

    renderComponent(MyStreamWaveTab.LEADERBOARD);

    expect(screen.getAllByText("Candidates").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Selected").length).toBeGreaterThan(0);
    expect(screen.queryByText("Proposals")).toBeNull();
    expect(screen.queryByText("Approved")).toBeNull();
  });
});
