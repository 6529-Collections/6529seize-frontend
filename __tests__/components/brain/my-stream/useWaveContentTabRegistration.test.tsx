import { createMockApiWave } from "@/__tests__/utils/mockFactories";
import type * as ContentTabContext from "@/components/brain/ContentTabContext";
import { WaveVotingState } from "@/components/brain/ContentTabContext";
import { useWaveContentTabRegistration } from "@/components/brain/my-stream/useWaveContentTabRegistration";
import { ApiCompetitionCapability } from "@/generated/models/ApiCompetitionCapability";
import { ApiCompetitionComputedPhase } from "@/generated/models/ApiCompetitionComputedPhase";
import { ApiCompetitionLifecycle } from "@/generated/models/ApiCompetitionLifecycle";
import { ApiCompetitionType } from "@/generated/models/ApiCompetitionType";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useWavePollSummary } from "@/hooks/useWaveHasPolls";
import { MyStreamWaveTab } from "@/types/waves.types";
import { useWaveNavigationPhases } from "@/hooks/useWaveTimers";
import { act, renderHook } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

const updateAvailableTabs = jest.fn();
const setActiveTab = jest.fn();
const createWaveInfo = () => ({
  isChatWave: false,
  isApproveWave: false,
  isMemesWave: false,
  isCurationWave: false,
  isRankWave: false,
});
let mockWaveInfo = createWaveInfo();
let mockPathname = "/waves/wave-1";
let mockSearch = new URLSearchParams();
let mockConnectedHandle: string | null = "alice";
let mockVoting = { isUpcoming: false, isCompleted: false };
let mockFirstDecisionDone = false;
let mockOutcomesVisible = true;
let mockHasPolls = false;
let mockDefaultId: string | null = null;
let mockFlat = false;

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearch,
}));

jest.mock("@/components/brain/ContentTabContext", () => {
  const actual = jest.requireActual<typeof ContentTabContext>(
    "@/components/brain/ContentTabContext"
  );
  return {
    ...actual,
    useContentTab: () => ({
      activeContentTab: MyStreamWaveTab.LEADERBOARD,
      availableTabs: [MyStreamWaveTab.CHAT, MyStreamWaveTab.LEADERBOARD],
      updateAvailableTabs,
      setActiveContentTab: setActiveTab,
    }),
  };
});

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile:
      mockConnectedHandle === null ? null : { handle: mockConnectedHandle },
  }),
}));

jest.mock("@/contexts/CompetitionNavigationContext", () => ({
  useCompetitionNavigation: () => ({ flat: mockFlat, nativeCompetition: null }),
}));

jest.mock("@/hooks/competitions/useWaveCompetitionsTab", () => ({
  useWaveCompetitionsTab: () => ({
    hasCompetitions: false,
    hideCompetitionsTab: false,
    defaultCompetitionId: mockDefaultId,
    defaultSelectionEnabled: false,
  }),
}));

jest.mock("@/hooks/useWave", () => ({
  useWave: () => mockWaveInfo,
}));

jest.mock("@/hooks/useWaveHasPolls", () => ({
  useWavePollSummary: jest.fn(() => ({ hasPolls: mockHasPolls })),
}));

jest.mock("@/hooks/useWaveTimers", () => ({
  useWaveNavigationPhases: jest.fn(),
}));

jest.mock("@/hooks/waves/useWaveMetadata", () => ({
  useWaveMetadata: () => ({ isPending: false }),
  useWaveOutcomeVisibility: () => mockOutcomesVisible,
}));

const wave = createMockApiWave({ id: "wave-1" });

describe("useWaveContentTabRegistration", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWaveInfo = createWaveInfo();
    mockPathname = "/waves/wave-1";
    mockSearch = new URLSearchParams();
    mockConnectedHandle = "alice";
    mockVoting = { isUpcoming: false, isCompleted: false };
    mockFirstDecisionDone = false;
    mockOutcomesVisible = true;
    mockHasPolls = false;
    mockFlat = false;
    mockDefaultId = null;
    jest.mocked(useWaveNavigationPhases).mockImplementation(() => ({
      isReady: true,
      voting: mockVoting,
      decisions: { firstDecisionDone: mockFirstDecisionDone },
    }));
  });

  it("waits for the client clock before registering hydrated winner tabs", async () => {
    const timers = jest.requireActual<typeof import("@/hooks/useWaveTimers")>(
      "@/hooks/useWaveTimers"
    );
    jest
      .mocked(useWaveNavigationPhases)
      .mockImplementation(timers.useWaveNavigationPhases);
    mockWaveInfo.isRankWave = true;
    mockSearch.set("tab", "winners");
    const completedWave = {
      ...wave,
      voting: { ...wave.voting, period: { min: 1, max: 2000 } },
      wave: {
        ...wave.wave,
        decisions_strategy: {
          first_decision_time: 1000,
          is_rolling: false,
          subsequent_decisions: [],
        },
      },
    };
    function Registration() {
      useWaveContentTabRegistration(completedWave, false);
      return null;
    }
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Registration />);
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <Registration />);
    });
    try {
      expect(updateAvailableTabs).toHaveBeenCalledTimes(1);
      expect(updateAvailableTabs).toHaveBeenCalledWith(
        expect.objectContaining({
          votingState: WaveVotingState.ENDED,
          hasFirstDecisionPassed: true,
        })
      );
    } finally {
      act(() => root.unmount());
    }
  });

  it.each(["isRankWave", "isApproveWave"] as const)(
    "registers Configuration for a flat legacy app rules route (%s)",
    (waveType) => {
      mockFlat = true;
      mockPathname = "/waves/wave-1/decisions/legacy";
      mockSearch.set("tab", "rules");
      mockWaveInfo[waveType] = true;

      renderHook(() => useWaveContentTabRegistration(wave, false));

      expect(updateAvailableTabs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          waveId: "wave-1",
          hasCompetitionConfiguration: true,
          defaultCompetitionId: "legacy",
        })
      );
    }
  );

  it("retains a directly selected competition while default data is unavailable", () => {
    mockPathname = "/waves/wave-1/decisions/older";
    mockWaveInfo.isChatWave = true;
    mockSearch.set("competition", "stale");

    renderHook(() => useWaveContentTabRegistration(wave, false));

    expect(updateAvailableTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        defaultCompetitionId: "older",
      })
    );
  });

  it("registers an explicitly selected chat competition from the query without default data", () => {
    mockWaveInfo.isChatWave = true;
    mockSearch.set("competition", "older");

    renderHook(() => useWaveContentTabRegistration(wave, false));

    expect(updateAvailableTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        defaultCompetitionId: "older",
        hasCompetitionConfiguration: true,
      })
    );
  });

  it("passes curation flag into tab availability update", () => {
    mockWaveInfo.isCurationWave = true;

    renderHook(() => useWaveContentTabRegistration(wave, false));

    expect(updateAvailableTabs).toHaveBeenCalledWith(
      expect.objectContaining({
        isChatWave: false,
        hasAuthenticatedProfile: true,
        isMemesWave: false,
        isCurationWave: true,
        isApproveWave: false,
      })
    );
  });

  it("forces a transient switch to Chat when serialNo is present", () => {
    mockSearch.set("serialNo", "42");

    renderHook(() => useWaveContentTabRegistration(wave, false));

    expect(updateAvailableTabs).toHaveBeenCalledWith(
      expect.objectContaining({
        transientPreferredTab: MyStreamWaveTab.CHAT,
      })
    );
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it.each([
    ApiCompetitionComputedPhase.ParticipationOpen,
    ApiCompetitionComputedPhase.VotingOpen,
  ])("keeps Main Stage Leaderboard available during %s", (phase) => {
    mockWaveInfo.isMemesWave = true;
    mockWaveInfo.isRankWave = true;
    mockDefaultId = "primary";
    mockVoting.isCompleted = true;
    const competition = {
      id: "primary",
      wave_id: wave.id,
      capabilities: [ApiCompetitionCapability.MainStage],
      type: ApiCompetitionType.Rank,
      lifecycle: ApiCompetitionLifecycle.Published,
      computed_phase: phase,
      voting: { ends_at: Date.now() + 60_000 },
    };
    const { rerender } = renderHook(
      (selected) => useWaveContentTabRegistration(wave, false, selected),
      { initialProps: competition }
    );
    expect(updateAvailableTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({ votingState: WaveVotingState.ONGOING })
    );

    for (const changed of [
      { wave_id: "another-wave" },
      { id: "another-competition" },
      { capabilities: [] },
      { type: ApiCompetitionType.Approve },
      { voting: { ends_at: Date.now() - 1 } },
      { lifecycle: ApiCompetitionLifecycle.Archived },
      { lifecycle: ApiCompetitionLifecycle.Ended },
      { computed_phase: ApiCompetitionComputedPhase.Completed },
    ]) {
      rerender(competition);
      rerender({ ...competition, ...changed });
      expect(updateAvailableTabs).toHaveBeenLastCalledWith(
        expect.objectContaining({ votingState: WaveVotingState.ENDED })
      );
    }
  });

  it("switches at voting close without new props or a refetch", () => {
    const timers = jest.requireActual<typeof import("@/hooks/useWaveTimers")>(
      "@/hooks/useWaveTimers"
    );
    mockWaveInfo.isMemesWave = true;
    mockWaveInfo.isRankWave = true;
    mockDefaultId = "primary";
    const rolling = createMockApiWave({
      id: wave.id,
      wave: {
        ...wave.wave,
        decisions_strategy: {
          first_decision_time: 1000,
          subsequent_decisions: [86_400_000],
          is_rolling: true,
        },
      },
      participation: { ...wave.participation, period: { min: 1, max: 1000 } },
      voting: { ...wave.voting, period: { min: 1, max: 3000 } },
    });
    const contest = {
      id: "primary",
      wave_id: wave.id,
      capabilities: [ApiCompetitionCapability.MainStage],
      type: ApiCompetitionType.Rank,
      lifecycle: ApiCompetitionLifecycle.Published,
      computed_phase: ApiCompetitionComputedPhase.VotingOpen,
      voting: { ends_at: 3000 },
    };
    jest.useFakeTimers().setSystemTime(2000);
    try {
      const timerHook = jest.mocked(useWaveNavigationPhases);
      timerHook.withImplementation(timers.useWaveNavigationPhases, () => {
        const { unmount } = renderHook(() =>
          useWaveContentTabRegistration(rolling, false, contest)
        );
        act(() => {
          jest.advanceTimersByTime(1000);
        });
        expect(updateAvailableTabs).toHaveBeenLastCalledWith(
          expect.objectContaining({ votingState: WaveVotingState.ONGOING })
        );
        act(() => {
          jest.advanceTimersByTime(1000);
        });
        expect(updateAvailableTabs).toHaveBeenLastCalledWith(
          expect.objectContaining({ votingState: WaveVotingState.ENDED })
        );
        unmount();
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    ["0xabc", "0xabc", true],
    ["0xABC", "0xabc", false],
    ["0xdef", "0xabc", false],
    ["0xabc", null, false],
    [null, null, false],
  ] as const)("matches route %s to %s", (route, chainId, open) => {
    mockVoting.isCompleted = true;
    mockDefaultId = null;
    if (route) mockPathname = `/waves/wave-1/decisions/${route}`;
    renderHook(() =>
      useWaveContentTabRegistration(wave, false, {
        id: "selected",
        chain_id: chainId,
        wave_id: wave.id,
        capabilities: [ApiCompetitionCapability.MainStage],
        type: ApiCompetitionType.Rank,
        lifecycle: ApiCompetitionLifecycle.Published,
        computed_phase: ApiCompetitionComputedPhase.VotingOpen,
        voting: { ends_at: null },
      })
    );
    expect(updateAvailableTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mainStageOpen: open,
        votingState: open ? WaveVotingState.ONGOING : WaveVotingState.ENDED,
      })
    );
  });

  it("uses only the selected Main Stage contest when details arrive late", () => {
    mockWaveInfo.isMemesWave = true;
    mockWaveInfo.isRankWave = true;
    mockDefaultId = "older";
    mockVoting.isCompleted = true;
    const selected = {
      id: "selected",
      wave_id: wave.id,
      capabilities: [ApiCompetitionCapability.MainStage],
      type: ApiCompetitionType.Rank,
      lifecycle: ApiCompetitionLifecycle.Published,
      computed_phase: ApiCompetitionComputedPhase.ParticipationOpen,
      voting: { ends_at: null },
    };
    mockSearch.set("competition", selected.id);
    const { rerender } = renderHook(
      (value: typeof selected | undefined) =>
        useWaveContentTabRegistration(wave, false, value),
      { initialProps: undefined }
    );
    const expectTab = (votingState: WaveVotingState) =>
      expect(updateAvailableTabs).toHaveBeenLastCalledWith(
        expect.objectContaining({ votingState })
      );

    expectTab(WaveVotingState.ENDED);
    rerender({ ...selected, id: "older" });
    expectTab(WaveVotingState.ENDED);
    rerender(selected);
    expectTab(WaveVotingState.ONGOING);
    mockSearch.delete("competition");
    rerender(selected);
    expectTab(WaveVotingState.ENDED);
  });

  it("registers ended voting and hidden Outcome with the current authentication state", () => {
    mockWaveInfo.isRankWave = true;
    mockConnectedHandle = null;
    mockVoting.isCompleted = true;
    mockFirstDecisionDone = true;
    mockOutcomesVisible = false;
    mockHasPolls = true;

    const { rerender } = renderHook(() =>
      useWaveContentTabRegistration(wave, false)
    );

    expect(updateAvailableTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        waveId: "wave-1",
        hasAuthenticatedProfile: false,
        votingState: WaveVotingState.ENDED,
        hasFirstDecisionPassed: true,
        hasPolls: true,
      })
    );

    mockConnectedHandle = "alice";
    rerender();

    expect(updateAvailableTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({
        hasAuthenticatedProfile: true,
        votingState: WaveVotingState.ENDED,
      })
    );
  });

  it.each<[boolean, boolean, WaveVotingState]>([
    [true, false, WaveVotingState.NOT_STARTED],
    [false, false, WaveVotingState.ONGOING],
    [false, true, WaveVotingState.ENDED],
  ])(
    "registers voting state for upcoming=%s completed=%s",
    (isUpcoming, isCompleted, votingState) => {
      mockVoting = { isUpcoming, isCompleted };

      renderHook(() => useWaveContentTabRegistration(wave, false));

      expect(updateAvailableTabs).toHaveBeenLastCalledWith(
        expect.objectContaining({ votingState })
      );
    }
  );

  it("waits for wave data before registering availability or enabling its polls", () => {
    const initialProps: { readonly loadedWave: ApiWave | undefined } = {
      loadedWave: undefined,
    };
    const { rerender } = renderHook(
      ({ loadedWave }) => useWaveContentTabRegistration(loadedWave, false),
      { initialProps }
    );

    expect(updateAvailableTabs).not.toHaveBeenCalled();
    expect(useWavePollSummary).toHaveBeenLastCalledWith({
      waveId: undefined,
      enabled: false,
    });

    rerender({ loadedWave: wave });

    expect(updateAvailableTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({ waveId: "wave-1" })
    );
    expect(useWavePollSummary).toHaveBeenLastCalledWith({
      waveId: "wave-1",
      enabled: true,
    });
  });
});
