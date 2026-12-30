import type { ApiWave } from "@/generated/models/ApiWave";
import { renderHook, act } from "@testing-library/react";
import { useWaveNavigationPhases, useWaveTimers } from "@/hooks/useWaveTimers";

function setVisibility(value: DocumentVisibilityState) {
  act(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

describe("useWaveTimers", () => {
  beforeEach(() => {
    setVisibility("visible");
    jest.useFakeTimers().setSystemTime(new Date(0));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const baseWave = {
    participation: { period: { min: 1000, max: 2000 } },
    voting: { period: { min: 3000, max: 4000 } },
    wave: {
      decisions_strategy: {
        first_decision_time: 3100,
        subsequent_decisions: [],
        is_rolling: false,
      },
    },
  } as any;

  it("wakes navigation only at voting and decision boundaries", () => {
    const render = jest.fn();
    const { result } = renderHook(() => {
      render();
      return useWaveNavigationPhases(baseWave);
    });
    const initialRenders = render.mock.calls.length;
    act(() => jest.advanceTimersByTime(2999));
    expect(render).toHaveBeenCalledTimes(initialRenders);
    expect(result.current.voting.isUpcoming).toBe(true);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.voting.isUpcoming).toBe(false);
    expect(result.current.decisions.firstDecisionDone).toBe(false);
    act(() => jest.advanceTimersByTime(100));
    expect(result.current.decisions.firstDecisionDone).toBe(true);
    expect(result.current.voting.isCompleted).toBe(false);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.voting.isCompleted).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
    const completedRenders = render.mock.calls.length;
    act(() => jest.advanceTimersByTime(60_000));
    expect(render).toHaveBeenCalledTimes(completedRenders);
  });

  it("reschedules navigation on wave change and catches up on resume", () => {
    const { result, rerender, unmount } = renderHook(
      (wave: ApiWave | null) => useWaveNavigationPhases(wave),
      { initialProps: baseWave }
    );
    expect(jest.getTimerCount()).toBe(1);
    setVisibility("hidden");
    expect(jest.getTimerCount()).toBe(0);
    act(() => jest.advanceTimersByTime(5000));
    expect(result.current.voting.isUpcoming).toBe(true);
    setVisibility("visible");
    expect(result.current.voting.isCompleted).toBe(true);
    rerender(null);
    expect(result.current.decisions.firstDecisionDone).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
    rerender({ ...baseWave, wave: {}, voting: { period: { min: 6000 } } });
    expect(result.current.voting.isUpcoming).toBe(true);
    expect(jest.getTimerCount()).toBe(1);
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("handles distant voting dates and an open-ended wave without polling", () => {
    const startsAt = 2_147_483_647 + 60_000;
    const wave = {
      ...baseWave,
      wave: {},
      voting: { period: { min: startsAt } },
    };
    const { result } = renderHook(() => useWaveNavigationPhases(wave));
    act(() => jest.advanceTimersByTime(startsAt - 1));
    expect(result.current.voting.isUpcoming).toBe(true);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.voting.isUpcoming).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("computes initial upcoming phases", () => {
    const { result } = renderHook(() => useWaveTimers(baseWave));
    expect(result.current.participation.isUpcoming).toBe(true);
    expect(result.current.voting.isUpcoming).toBe(true);
    expect(result.current.decisions.firstDecisionDone).toBe(false);
  });

  it("updates phases over time", () => {
    const { result } = renderHook(() => useWaveTimers(baseWave));
    act(() => {
      jest.setSystemTime(new Date(5000));
      jest.advanceTimersByTime(5000);
    });
    expect(result.current.participation.isCompleted).toBe(true);
    expect(result.current.voting.isCompleted).toBe(true);
  });

  it("stops timers in the background and immediately catches up on resume", () => {
    const { result } = renderHook(() => useWaveTimers(baseWave));
    // One shared timer drives participation, voting and decision updates.
    expect(jest.getTimerCount()).toBe(1);
    setVisibility("hidden");
    expect(jest.getTimerCount()).toBe(0);
    act(() => jest.advanceTimersByTime(5000));
    // Hidden pages keep their last value until they are shown again.
    expect(result.current.participation.isUpcoming).toBe(true);
    setVisibility("visible");
    expect(result.current.participation.isCompleted).toBe(true);
    expect(result.current.voting.isCompleted).toBe(true);
    expect(result.current.decisions.firstDecisionDone).toBe(true);
  });
});
