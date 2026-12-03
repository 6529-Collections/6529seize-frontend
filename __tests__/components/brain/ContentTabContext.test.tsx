import React from "react";
import { act, render, renderHook, screen } from "@testing-library/react";
import { MainStageTabTransitionProvider } from "@/components/brain/MainStageTabTransition";
import {
  ContentTabProvider,
  useContentTab,
  WaveVotingState,
} from "@/components/brain/ContentTabContext";
import { MyStreamWaveTab } from "@/types/waves.types";
import { CompetitionNavigationContext } from "@/contexts/CompetitionNavigationContext";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useDefaultCompetitionNavigation } from "@/hooks/competitions/useDefaultCompetitionNavigation";

jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useDefaultCompetition: () => ({
    isSuccess: true,
    isError: false,
    data: { competition_id: "primary" },
  }),
  useCompetitionHub: () => ({
    isSuccess: true,
    data: { legacy_primary_competition_id: "primary" },
  }),
}));

let mockPathname = "/waves";
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockSearch = new URLSearchParams();
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearch,
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

function setup() {
  const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <ContentTabProvider>{children}</ContentTabProvider>
  );
  return renderHook(() => useContentTab(), { wrapper });
}

describe("ContentTabContext", () => {
  beforeEach(() => {
    localStorage.clear();
    mockPathname = "/waves";
    mockSearch = new URLSearchParams();
    mockPush.mockClear();
    mockReplace.mockClear();
  });

  it("keeps the loading tab when the native wave shell mounts", async () => {
    mockPathname = "/waves/main-stage";
    mockSearch = new URLSearchParams({ tab: "chat" });
    const destination = "/waves/main-stage/decisions/alpha?tab=leaderboard";
    const navigation = Promise.withResolvers<void>();

    function WaveTabs() {
      const { navigateToCompetitionTab, pendingCompetitionTab } =
        useContentTab();
      return (
        <button
          aria-busy={pendingCompetitionTab !== undefined}
          onClick={() =>
            React.startTransition(async () => {
              navigateToCompetitionTab?.(
                destination,
                MyStreamWaveTab.LEADERBOARD,
                true
              );
              await navigation.promise;
            })
          }
        >
          Leaderboard
        </button>
      );
    }

    const layout = (shell: string) => (
      <MainStageTabTransitionProvider>
        <ContentTabProvider key={shell}>
          <WaveTabs />
        </ContentTabProvider>
      </MainStageTabTransitionProvider>
    );
    const view = render(layout("startup"));
    const tab = () => screen.getByRole("button", { name: "Leaderboard" });

    try {
      await act(async () => tab().click());
      expect(mockPush).toHaveBeenCalledWith(destination, { scroll: false });
      expect(tab()).toHaveAttribute("aria-busy", "true");
      view.rerender(layout("native"));
      expect(tab()).toHaveAttribute("aria-busy", "true");

      mockPathname = "/waves/main-stage/decisions/alpha";
      mockSearch = new URLSearchParams({ tab: "leaderboard" });
      view.rerender(layout("native"));
      expect(tab()).toHaveAttribute("aria-busy", "false");
    } finally {
      await act(async () => navigation.resolve());
    }
  });

  it.each([
    ["leaderboard", MyStreamWaveTab.LEADERBOARD],
    ["decisions", MyStreamWaveTab.WINNERS],
    ["votes", MyStreamWaveTab.MY_VOTES],
    ["outcomes", MyStreamWaveTab.CONFIGURATION],
    ["rules", MyStreamWaveTab.CONFIGURATION],
  ])(
    "selects the wave-level %s tab on a flat default route",
    (tab, expected) => {
      mockPathname = "/waves/hub/decisions/alpha";
      mockSearch = new URLSearchParams({ tab });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <CompetitionNavigationContext.Provider
          value={{ flat: true, nativeCompetition: null }}
        >
          <ContentTabProvider>{children}</ContentTabProvider>
        </CompetitionNavigationContext.Provider>
      );
      const { result } = renderHook(() => useContentTab(), { wrapper });
      act(() =>
        result.current.updateAvailableTabs({
          waveId: "hub",
          isChatWave: true,
          hasCompetitions: true,
          defaultCompetitionId: "alpha",
          hasCompetitionConfiguration: true,
          defaultSelectionEnabled: true,
          hasAuthenticatedProfile: true,
          isMemesWave: false,
          isCurationWave: false,
          votingState: WaveVotingState.ONGOING,
          hasFirstDecisionPassed: false,
        })
      );
      expect(result.current.activeContentTab).toBe(expected);
      act(() => result.current.setActiveContentTab(MyStreamWaveTab.CHAT));
      expect(mockPush).toHaveBeenCalledWith(
        "/waves/hub?tab=chat&competition=alpha",
        { scroll: false }
      );
    }
  );

  it("keeps a competition deep link selected and navigates Chat back to its wave", () => {
    mockPathname = "/waves/chat-wave/decisions/first";
    const { result, rerender } = setup();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.COMPETITIONS);
    expect(result.current.availableTabs).not.toContain(
      MyStreamWaveTab.COMPETITIONS
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.CHAT));
    expect(mockPush).toHaveBeenCalledWith(
      "/waves/chat-wave?tab=chat&competition=first",
      {
        scroll: false,
      }
    );
    mockPathname = "/waves/chat-wave";
    rerender();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    mockPathname = "/waves/chat-wave/decisions/first";
    rerender();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.COMPETITIONS);
  });

  it.each([
    ["rules", MyStreamWaveTab.CONFIGURATION],
    ["decisions", MyStreamWaveTab.WINNERS],
    ["votes", MyStreamWaveTab.MY_VOTES],
    ["outcomes", MyStreamWaveTab.CONFIGURATION],
  ])(
    "renders flat legacy %s before desktop tab availability is registered",
    (tab, expected) => {
      mockPathname = "/waves/hub/decisions/alpha";
      mockSearch = new URLSearchParams({ tab });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <CompetitionNavigationContext.Provider
          value={{ flat: true, nativeCompetition: null }}
        >
          <ContentTabProvider>{children}</ContentTabProvider>
        </CompetitionNavigationContext.Provider>
      );
      const { result } = renderHook(() => useContentTab(), { wrapper });
      expect(result.current.activeContentTab).toBe(expected);
    }
  );

  it.each<[boolean, MyStreamWaveTab]>([
    [true, MyStreamWaveTab.CONFIGURATION],
    [false, MyStreamWaveTab.LEADERBOARD],
  ])(
    "applies registered Configuration availability to flat legacy rules (available=%s)",
    (hasCompetitionConfiguration, expected) => {
      mockPathname = "/waves/hub/decisions/alpha";
      mockSearch = new URLSearchParams({ tab: "rules" });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <CompetitionNavigationContext.Provider
          value={{ flat: true, nativeCompetition: null }}
        >
          <ContentTabProvider>{children}</ContentTabProvider>
        </CompetitionNavigationContext.Provider>
      );
      const { result } = renderHook(() => useContentTab(), { wrapper });
      expect(result.current.activeContentTab).toBe(
        MyStreamWaveTab.CONFIGURATION
      );

      act(() =>
        result.current.updateAvailableTabs({
          waveId: "hub",
          isChatWave: false,
          hasCompetitions: true,
          hasCompetitionConfiguration,
          defaultCompetitionId: "alpha",
          defaultSelectionEnabled: true,
          hasAuthenticatedProfile: true,
          isMemesWave: false,
          isCurationWave: false,
          votingState: WaveVotingState.ONGOING,
          hasFirstDecisionPassed: false,
        })
      );

      expect(
        result.current.availableTabs.includes(MyStreamWaveTab.CONFIGURATION)
      ).toBe(hasCompetitionConfiguration);
      expect(result.current.activeContentTab).toBe(expected);
    }
  );

  it.each([
    ["tab=chat&competition=older", "older"],
    ["tab=chat", "newer"],
  ])(
    "routes familiar tabs using explicit selection before default (%s)",
    (query, competitionId) => {
      mockPathname = "/waves/hub";
      mockSearch = new URLSearchParams(query);
      const { result } = setup();
      act(() =>
        result.current.updateAvailableTabs({
          waveId: "hub",
          isChatWave: true,
          hasCompetitions: true,
          hasAuthenticatedProfile: true,
          isMemesWave: false,
          isCurationWave: false,
          votingState: WaveVotingState.ONGOING,
          hasFirstDecisionPassed: false,
          defaultCompetitionId: "newer",
          defaultSelectionEnabled: true,
        })
      );
      expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
      act(() => result.current.setActiveContentTab(MyStreamWaveTab.WINNERS));
      expect(mockPush).toHaveBeenCalledWith(
        `/waves/hub/decisions/${competitionId}?tab=decisions`,
        { scroll: false }
      );
      expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    }
  );

  it("retains an intentional competition view while the default is still loading", () => {
    mockPathname = "/waves/hub";
    const { result, rerender } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "hub",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.ONGOING,
        hasFirstDecisionPassed: true,
        defaultCompetitionId: null,
        defaultSelectionEnabled: true,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.WINNERS));
    expect(mockPush).toHaveBeenCalledWith("/waves/hub?tab=winners", {
      scroll: false,
    });
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    mockSearch = new URLSearchParams("tab=winners");
    rerender();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.WINNERS);
  });

  it("opens Chat when a fresh wave route changes only its competition context", () => {
    mockPathname = "/waves/hub";
    mockSearch = new URLSearchParams({ competition: "older" });
    const { result, rerender } = setup();
    const waveTabs = {
      waveId: "hub",
      isChatWave: false,
      hasAuthenticatedProfile: true,
      isMemesWave: false,
      isCurationWave: false,
      votingState: WaveVotingState.ONGOING,
      hasFirstDecisionPassed: true,
    };
    act(() => result.current.updateAvailableTabs(waveTabs));
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.MY_VOTES));
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.MY_VOTES);

    mockSearch = new URLSearchParams({ competition: "newer" });
    rerender();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    act(() => result.current.updateAvailableTabs(waveTabs));
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("defaults to CHAT when params null", () => {
    const { result } = setup();
    act(() => result.current.updateAvailableTabs(null));
    expect(result.current.availableTabs).toEqual([MyStreamWaveTab.CHAT]);
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("keeps familiar wave tabs visible on competition routes", () => {
    mockPathname = "/waves/legacy/decisions/primary";
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "legacy",
        isChatWave: false,
        hasCompetitions: true,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.ENDED,
        hasFirstDecisionPassed: true,
      })
    );
    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.SUBMISSIONS,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.COMPETITIONS,
    ]);
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.COMPETITIONS);
  });

  it("preserves a legacy competition view when its entry link includes a serial target", () => {
    mockPathname = "/waves/legacy/decisions/primary";
    mockSearch = new URLSearchParams("tab=decisions&serialNo=42");
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ContentTabProvider competitionOnly>{children}</ContentTabProvider>
    );
    const { result } = renderHook(() => useContentTab(), { wrapper });
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "legacy",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.ONGOING,
        hasFirstDecisionPassed: true,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.WINNERS);
  });

  it("preserves tabs and explicit competition identity across route changes", () => {
    mockPathname = "/waves/hub";
    const { result, rerender } = setup();
    const updateTabs = () =>
      result.current.updateAvailableTabs({
        waveId: "hub",
        isChatWave: true,
        hasCompetitions: true,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.ONGOING,
        hasFirstDecisionPassed: false,
        defaultCompetitionId: "newer",
        defaultSelectionEnabled: true,
      });
    act(updateTabs);
    const familiarTabs = [...result.current.availableTabs];
    expect(familiarTabs).toContain(MyStreamWaveTab.WINNERS);
    mockPathname = "/waves/hub/decisions/older";
    mockSearch = new URLSearchParams("tab=leaderboard");
    rerender();
    act(updateTabs);
    expect(result.current.availableTabs).toEqual(familiarTabs);
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.WINNERS));
    expect(mockPush).toHaveBeenLastCalledWith(
      "/waves/hub/decisions/older?tab=decisions",
      { scroll: false }
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.COMPETITIONS));
    expect(mockPush).toHaveBeenLastCalledWith("/waves/hub/decisions", {
      scroll: false,
    });
    mockPathname = "/waves/hub/decisions";
    mockSearch = new URLSearchParams();
    rerender();
    act(updateTabs);
    expect(result.current.availableTabs).toEqual(familiarTabs);
  });

  it("records explicit Chat intent even on a bare wave URL", () => {
    mockPathname = "/waves/hub";
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "hub",
        isChatWave: true,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.ONGOING,
        hasFirstDecisionPassed: false,
        defaultCompetitionId: "first",
        defaultSelectionEnabled: true,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.CHAT));
    expect(mockReplace).toHaveBeenCalledWith("/waves/hub?tab=chat", {
      scroll: false,
    });
  });

  it("keeps the visible collection tab actionable before hub availability loads", () => {
    mockPathname = "/waves/hub/decisions/older";
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "hub",
        isChatWave: true,
        hasCompetitions: false,
        hasAuthenticatedProfile: false,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.ONGOING,
        hasFirstDecisionPassed: false,
        defaultCompetitionId: "older",
        defaultSelectionEnabled: true,
      })
    );
    expect(result.current.availableTabs).toContain(
      MyStreamWaveTab.COMPETITIONS
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.COMPETITIONS));
    expect(mockPush).toHaveBeenCalledWith("/waves/hub/decisions", {
      scroll: false,
    });
  });

  it("routes the collection from the explicit competition URL before wave registration", () => {
    mockPathname = "/waves/hub/decisions/older";
    mockSearch = new URLSearchParams("tab=decisions");
    const { result } = setup();

    act(() => result.current.setActiveContentTab(MyStreamWaveTab.COMPETITIONS));

    expect(mockPush).toHaveBeenCalledWith("/waves/hub/decisions", {
      scroll: false,
    });
  });

  it("keeps legacy competition tabs separate from the wave's remembered collection tab", () => {
    mockPathname = "/waves/legacy/decisions/primary";
    localStorage.setItem(
      "memes_wave_last_tab_by_id",
      JSON.stringify({ legacy: MyStreamWaveTab.COMPETITIONS })
    );
    const { result } = renderHook(() => useContentTab(), {
      wrapper: ({ children }) => (
        <ContentTabProvider competitionOnly>{children}</ContentTabProvider>
      ),
    });
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "legacy",
        isChatWave: false,
        hasCompetitions: true,
        hasPolls: true,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.ENDED,
        hasFirstDecisionPassed: true,
      })
    );
    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.SUBMISSIONS,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.MY_VOTES,
    ]);
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.SUBMISSIONS);
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.WINNERS));
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.WINNERS);
    expect(mockPush).toHaveBeenCalledWith(
      "/waves/legacy/decisions/primary?tab=decisions",
      { scroll: false }
    );
    expect(
      JSON.parse(localStorage.getItem("memes_wave_last_tab_by_id")!)
    ).toEqual({
      legacy: MyStreamWaveTab.COMPETITIONS,
    });
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.COMPETITIONS));
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.SUBMISSIONS);
  });

  it("prevents setting unavailable tab", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "chat-wave",
        isChatWave: true,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.WINNERS));
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("places competitions beside chat and falls back when access disappears", () => {
    mockPathname = "/waves/chat-wave";
    const { result } = setup();
    const params = {
      waveId: "chat-wave",
      isChatWave: true,
      hasAuthenticatedProfile: true,
      isMemesWave: false,
      isCurationWave: false,
      votingState: WaveVotingState.NOT_STARTED,
      hasFirstDecisionPassed: false,
    };
    act(() =>
      result.current.updateAvailableTabs({ ...params, hasCompetitions: true })
    );
    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.COMPETITIONS,
    ]);
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.COMPETITIONS));
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.COMPETITIONS);
    act(() =>
      result.current.updateAvailableTabs({ ...params, hasCompetitions: false })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    expect(result.current.availableTabs).toEqual([MyStreamWaveTab.CHAT]);
  });

  it.each([
    WaveVotingState.NOT_STARTED,
    WaveVotingState.ONGOING,
    WaveVotingState.ENDED,
  ])("puts Chat first in meme wave tabs when voting is %s", (votingState) => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        hasPolls: true,
        votingState,
        hasFirstDecisionPassed: true,
      })
    );
    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      votingState === WaveVotingState.ENDED
        ? MyStreamWaveTab.SUBMISSIONS
        : MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.POLLS,
      MyStreamWaveTab.FAQ,
    ]);
  });

  it.each([
    [MyStreamWaveTab.FAQ, "42"],
    [MyStreamWaveTab.FAQ, ""],
    [MyStreamWaveTab.SALES, "42"],
    [MyStreamWaveTab.SALES, ""],
  ])(
    "keeps a serial target on Chat ahead of %s (serialNo=%s)",
    (tab, serialNo) => {
      mockPathname = "/waves/serial-wave";
      mockSearch = new URLSearchParams({ tab: tab.toLowerCase(), serialNo });
      const { result, rerender } = setup();
      act(() =>
        result.current.updateAvailableTabs({
          waveId: "serial-wave",
          isChatWave: false,
          hasAuthenticatedProfile: true,
          isMemesWave: tab === MyStreamWaveTab.FAQ,
          isCurationWave: tab === MyStreamWaveTab.SALES,
          votingState: WaveVotingState.ONGOING,
          hasFirstDecisionPassed: false,
          transientPreferredTab: MyStreamWaveTab.CHAT,
        })
      );
      expect(result.current.availableTabs).toContain(tab);
      expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
      mockSearch = new URLSearchParams({ tab: tab.toLowerCase() });
      rerender();
      expect(result.current.activeContentTab).toBe(tab);
    }
  );

  it("exposes Votes for guests on memes waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: false,
        isMemesWave: true,
        isCurationWave: false,
        hasPolls: true,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.POLLS,
      MyStreamWaveTab.FAQ,
    ]);
  });

  it("defaults to CHAT for memes waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("defaults to CHAT for non-memes waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "default-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        hasPolls: true,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("adds My Votes for authenticated normal rank waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "rank-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        hasPolls: true,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.POLLS,
    ]);
  });

  it("exposes Votes for guests on normal rank waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "rank-wave",
        isChatWave: false,
        hasAuthenticatedProfile: false,
        isMemesWave: false,
        isCurationWave: false,
        hasPolls: true,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.POLLS,
    ]);
  });

  it("omits Outcome and normalizes active tab when outcomes are hidden", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "rank-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        hasPolls: true,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.OUTCOME));

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "rank-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).not.toContain(MyStreamWaveTab.OUTCOME);
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("forces CHAT for chat waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "default-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.LEADERBOARD));

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "chat-wave",
        isChatWave: true,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        hasPolls: true,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.POLLS,
    ]);
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("adds SALES and omits OUTCOME for curation waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "curation-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: true,
        hasPolls: true,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.SALES,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.POLLS,
    ]);
  });

  it("offers SUBMISSIONS while opening completed waves in CHAT", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "ended-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        hasPolls: true,
        votingState: WaveVotingState.ENDED,
        hasFirstDecisionPassed: true,
      })
    );

    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.SUBMISSIONS,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.POLLS,
    ]);
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("adds My Votes for authenticated normal approve waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "approve-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        isApproveWave: true,
        hasPolls: true,
        votingState: WaveVotingState.ENDED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.POLLS,
    ]);
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("exposes Votes for guests on normal approve waves", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "approve-wave",
        isChatWave: false,
        hasAuthenticatedProfile: false,
        isMemesWave: false,
        isCurationWave: false,
        isApproveWave: true,
        hasPolls: true,
        votingState: WaveVotingState.ENDED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).toEqual([
      MyStreamWaveTab.CHAT,
      MyStreamWaveTab.LEADERBOARD,
      MyStreamWaveTab.WINNERS,
      MyStreamWaveTab.MY_VOTES,
      MyStreamWaveTab.POLLS,
    ]);
  });

  it("exposes Votes for guest approve waves when outcomes are hidden", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "approve-wave",
        isChatWave: false,
        hasAuthenticatedProfile: false,
        isMemesWave: false,
        isCurationWave: false,
        isApproveWave: true,
        votingState: WaveVotingState.ENDED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).not.toContain(MyStreamWaveTab.OUTCOME);
    expect(result.current.availableTabs).toContain(MyStreamWaveTab.MY_VOTES);
  });

  it("normalizes stored LEADERBOARD to SUBMISSIONS once voting ends", () => {
    const { result } = setup();

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "ended-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.LEADERBOARD));

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "ended-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.ENDED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.availableTabs).toContain(MyStreamWaveTab.SUBMISSIONS);
    expect(result.current.availableTabs).not.toContain(
      MyStreamWaveTab.LEADERBOARD
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.SUBMISSIONS);
  });

  it("restores stored tab for memes wave even when it is CHAT", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.CHAT));
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "default-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("opens a fresh visit in CHAT after a transient tab override", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    act(() =>
      result.current.setActiveContentTab(MyStreamWaveTab.CHAT, {
        persist: false,
      })
    );

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "other-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("uses transient preferred tab to override stored or default tab", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.OUTCOME));

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "other-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
        transientPreferredTab: MyStreamWaveTab.CHAT,
      })
    );

    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("opens a fresh visit in CHAT after leaving a transient preferred tab", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
        transientPreferredTab: MyStreamWaveTab.CHAT,
      })
    );

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "other-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("keeps transient active tab during same-wave availability recalculations", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    act(() =>
      result.current.setActiveContentTab(MyStreamWaveTab.CHAT, {
        persist: false,
      })
    );
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: true,
      })
    );

    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("keeps transient preferred tab during same-wave availability recalculations", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
        transientPreferredTab: MyStreamWaveTab.CHAT,
      })
    );
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "meme-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: true,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: true,
      })
    );

    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("keeps the fallback CHAT when an unavailable tab becomes available again", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "default-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: true,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.WINNERS));

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "default-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "default-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: true,
      })
    );

    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("falls back to default when stored tab is unavailable", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "default-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: true,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.WINNERS));
    act(() =>
      result.current.updateAvailableTabs({
        waveId: "default-wave",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it("falls back to CHAT when stored OUTCOME becomes unavailable for curation wave", () => {
    const { result } = setup();

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "wave-1",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: false,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.OUTCOME));

    act(() =>
      result.current.updateAvailableTabs({
        waveId: "wave-1",
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: true,
        votingState: WaveVotingState.NOT_STARTED,
        hasFirstDecisionPassed: false,
      })
    );

    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    expect(result.current.availableTabs).not.toContain(MyStreamWaveTab.OUTCOME);
  });
  it.each(["/waves/hub?tab=competitions", "/waves/hub/decisions"])(
    "preserves an explicitly opened collection when its navigation becomes hidden (%s)",
    (url) => {
      const [pathname, query] = url.split("?");
      mockPathname = pathname!;
      mockSearch = new URLSearchParams(query);
      const { result } = setup();
      act(() =>
        result.current.updateAvailableTabs({
          waveId: "hub",
          isChatWave: true,
          hasCompetitions: true,
          hideCompetitionsTab: true,
          hasCompetitionConfiguration: true,
          defaultCompetitionId: "sole",
          defaultSelectionEnabled: true,
          hasAuthenticatedProfile: true,
          isMemesWave: false,
          isCurationWave: false,
          votingState: WaveVotingState.ONGOING,
          hasFirstDecisionPassed: false,
        })
      );
      expect(result.current.availableTabs).not.toContain(
        MyStreamWaveTab.COMPETITIONS
      );
      expect(result.current.availableTabs.slice(-2)).toEqual([
        MyStreamWaveTab.MY_VOTES,
        MyStreamWaveTab.CONFIGURATION,
      ]);
      expect(result.current.activeContentTab).toBe(
        MyStreamWaveTab.COMPETITIONS
      );
      expect(mockReplace).not.toHaveBeenCalled();
    }
  );
});

const rememberedWaveParams = {
  isChatWave: false,
  hasAuthenticatedProfile: true,
  isMemesWave: false,
  isCurationWave: false,
  votingState: WaveVotingState.ONGOING,
  hasFirstDecisionPassed: true,
};

describe("remembered wave entries", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, "", "/");
    mockSearch = new URLSearchParams();
    mockPathname = "/waves/main-stage";
    mockPush.mockClear();
    mockReplace.mockClear();
  });

  it("shows a remembered competition section on the first destination render before tabs register", () => {
    localStorage.setItem(
      "memes_wave_last_tab_by_id",
      JSON.stringify({
        "main-stage": {
          tab: MyStreamWaveTab.LEADERBOARD,
          competitionId: "primary",
        },
      })
    );
    mockPathname = "/waves/chat";
    const { result, rerender } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "chat",
        isChatWave: true,
      })
    );
    mockPathname = "/waves/main-stage";
    rerender();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.LEADERBOARD);
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
        tabsReady: false,
        defaultSelectionEnabled: true,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.LEADERBOARD);
    jest.restoreAllMocks();
  });

  it("honors a deliberate Chat selection while the destination tabs are still registering", () => {
    localStorage.setItem(
      "memes_wave_last_tab_by_id",
      JSON.stringify({
        "main-stage": {
          tab: MyStreamWaveTab.LEADERBOARD,
          competitionId: "primary",
        },
      })
    );
    mockPathname = "/waves/chat";
    const { result, rerender } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "chat",
        isChatWave: true,
      })
    );
    mockPathname = "/waves/main-stage";
    rerender();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.LEADERBOARD);
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.CHAT));
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    mockPathname = "/waves/another";
    rerender();
    mockPathname = "/waves/main-stage";
    rerender();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.LEADERBOARD);
    jest.restoreAllMocks();
  });

  it("honors an explicit pending leaderboard before wave registration without selecting Chat", () => {
    mockPathname = "/waves/main-stage";
    mockSearch = new URLSearchParams("tab=leaderboard");
    const { result } = setup();
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.LEADERBOARD);
  });

  it("keeps Main Stage Leaderboard and Maybes Bar Chat independent across visits and remounts", () => {
    const { result, rerender, unmount } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.LEADERBOARD));
    mockPathname = "/waves/maybes-bar";
    rerender();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "maybes-bar",
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.CHAT));
    mockPathname = "/waves/main-stage";
    rerender();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.LEADERBOARD);
    unmount();
    const remount = setup();
    act(() =>
      remount.result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
      })
    );
    expect(remount.result.current.activeContentTab).toBe(
      MyStreamWaveTab.LEADERBOARD
    );
    mockPathname = "/waves/maybes-bar";
    remount.rerender();
    act(() =>
      remount.result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "maybes-bar",
      })
    );
    expect(remount.result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
  });

  it.each([
    "tab=chat",
    "drop=some-drop",
    "entry=some-entry",
    "serialNo=3",
    "curation=gallery",
    "editPost=some-drop",
    "edit=1",
    "create=wave",
  ])("keeps %s ahead of remembered Leaderboard", (query) => {
    localStorage.setItem(
      "memes_wave_last_tab_by_id",
      JSON.stringify({ "main-stage": MyStreamWaveTab.LEADERBOARD })
    );
    mockSearch = new URLSearchParams(query);
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    expect(
      JSON.parse(localStorage.getItem("memes_wave_last_tab_by_id")!)
    ).toEqual({ "main-stage": MyStreamWaveTab.LEADERBOARD });
  });

  it("waits for available tabs without overwriting a saved section, then preserves a deliberate new choice", () => {
    localStorage.setItem(
      "memes_wave_last_tab_by_id",
      JSON.stringify({ "main-stage": MyStreamWaveTab.POLLS })
    );
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
        hasPolls: false,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
        hasPolls: true,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.POLLS);
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.MY_VOTES));
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
        hasPolls: true,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.MY_VOTES);
  });

  it("restores the Votes view for guests without changing storage", () => {
    localStorage.setItem(
      "memes_wave_last_tab_by_id",
      JSON.stringify({ "main-stage": MyStreamWaveTab.MY_VOTES })
    );
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
        hasAuthenticatedProfile: false,
      })
    );
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.MY_VOTES);
    expect(result.current.availableTabs).toContain(MyStreamWaveTab.MY_VOTES);
    expect(localStorage.getItem("memes_wave_last_tab_by_id")).toContain(
      "MY_VOTES"
    );
  });

  it("records a routed choice with its competition without mounting temporary controls", () => {
    const { result } = setup();
    act(() =>
      result.current.updateAvailableTabs({
        ...rememberedWaveParams,
        waveId: "main-stage",
        defaultSelectionEnabled: true,
        defaultCompetitionId: "primary",
      })
    );
    act(() => result.current.setActiveContentTab(MyStreamWaveTab.LEADERBOARD));
    expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
    expect(mockPush).toHaveBeenCalledWith(
      "/waves/main-stage/decisions/primary?tab=leaderboard",
      { scroll: false }
    );
    expect(
      JSON.parse(localStorage.getItem("memes_wave_last_tab_by_id")!)
    ).toEqual({
      "main-stage": {
        tab: MyStreamWaveTab.LEADERBOARD,
        competitionId: "primary",
      },
    });
  });

  it("keeps a serial-message visit in Chat after URL cleanup without losing remembered Leaderboard", () => {
    try {
      const saved = {
        "main-stage": {
          tab: MyStreamWaveTab.LEADERBOARD,
          competitionId: "primary",
        },
      };
      localStorage.setItem("memes_wave_last_tab_by_id", JSON.stringify(saved));
      mockSearch = new URLSearchParams("serialNo=3");
      window.history.replaceState(null, "", "/waves/main-stage?serialNo=3");
      const wave = {
        id: "main-stage",
        chat: { scope: { group: null } },
      } as ApiWave;
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <ContentTabProvider>{children}</ContentTabProvider>
      );
      const { result, rerender } = renderHook(
        () => {
          useDefaultCompetitionNavigation(wave, true);
          return useContentTab();
        },
        { wrapper }
      );
      act(() =>
        result.current.updateAvailableTabs({
          ...rememberedWaveParams,
          waveId: wave.id,
          defaultSelectionEnabled: true,
          defaultCompetitionId: "primary",
          transientPreferredTab: MyStreamWaveTab.CHAT,
        })
      );
      expect(mockReplace).not.toHaveBeenCalled();
      mockSearch = new URLSearchParams();
      window.history.replaceState(
        window.history.state,
        "",
        "/waves/main-stage"
      );
      rerender();
      expect(result.current.activeContentTab).toBe(MyStreamWaveTab.CHAT);
      expect(mockReplace).not.toHaveBeenCalled();
      expect(
        JSON.parse(localStorage.getItem("memes_wave_last_tab_by_id")!)
      ).toEqual(saved);
    } finally {
      localStorage.clear();
    }
  });
});
