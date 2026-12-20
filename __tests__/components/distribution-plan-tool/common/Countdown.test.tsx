import { act, render, screen } from "@testing-library/react";
import Countdown from "@/components/distribution-plan-tool/common/Countdown";

describe("Countdown component", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("counts down and stops", () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 0, 1) });
    const target = Date.now() + 5000;
    render(<Countdown timestamp={target} />);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByText("4 seconds")).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(screen.getByText("1 second")).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByText("Countdown finished!")).toBeInTheDocument();
    expect(jest.getTimerCount()).toBe(0);
  });
});
