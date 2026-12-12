import { act, render, screen } from "@testing-library/react";
import React from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";

const lineMock = jest.fn((props: any) => (
  <canvas
    aria-label={props["aria-label"]}
    data-testid="chart"
    role={props.role}
  />
));

jest.mock("react-chartjs-2", () => ({ Line: (props: any) => lineMock(props) }));

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  (window as any).matchMedia = jest.fn().mockReturnValue({ matches: false });
  lineMock.mockClear();
});

afterAll(() => {
  window.matchMedia = originalMatchMedia;
});

const ProgressChart = require("@/components/levels/ProgressChart").default;

describe("ProgressChart", () => {
  it("provides an accessible name and localized exact-value tooltip", () => {
    render(<ProgressChart />);
    expect(
      screen.getByRole("img", {
        name: /TDH \+ Rep thresholds from Level 0 through Level 200/i,
      })
    ).toBeInTheDocument();

    const props = lineMock.mock.calls[0][0];
    expect(props.data.labels).toHaveLength(201);
    expect(props.data.labels.at(-1)).toBe(200);
    expect(props.data.datasets[0].data.at(-1)).toBe(1_262_623_144);
    const options = props.options;
    expect(options.animation).toBeUndefined();
    expect(options.onHover).toBeUndefined();
    expect(
      options.plugins.tooltip.callbacks.label({
        label: "2",
        parsed: { y: 50 },
      })
    ).toBe("Level 2: 50 TDH + Rep");
  });

  it("labels the x-axis every 25 levels, including 100 and 200", () => {
    render(<ProgressChart />);

    const ticks = lineMock.mock.calls[0]?.[0].options.scales.x.ticks;
    expect(ticks.autoSkip).toBe(false);
    const shown = Array.from({ length: 201 }, (_, index) =>
      ticks.callback(index)
    ).filter((label: string | null) => label !== null);
    expect(shown).toEqual([
      "0",
      "25",
      "50",
      "75",
      "100",
      "125",
      "150",
      "175",
      "200",
    ]);
  });

  it("creates the chart without animation when the user prefers reduced motion", () => {
    (window as any).matchMedia = jest.fn().mockReturnValue({ matches: true });
    render(<ProgressChart />);

    // The first chart already has animation off, so no draw-in starts that
    // a later update would cut short.
    expect(lineMock).toHaveBeenCalledTimes(1);
    expect(lineMock.mock.calls[0]?.[0].options.animation).toBe(false);
  });

  it("keeps the animation when the browser has no matchMedia", () => {
    (window as any).matchMedia = undefined;
    render(<ProgressChart />);

    expect(lineMock).toHaveBeenCalledTimes(1);
    expect(lineMock.mock.calls[0]?.[0].options.animation).toBeUndefined();
  });

  it("hydrates the server's markup and starts without animation under reduced motion", async () => {
    // The server renders as if motion were allowed.
    (window as any).matchMedia = jest.fn().mockReturnValue({ matches: false });
    const container = document.createElement("div");
    document.body.appendChild(container);
    container.innerHTML = renderToString(<ProgressChart />);
    lineMock.mockClear();

    (window as any).matchMedia = jest.fn().mockReturnValue({ matches: true });
    const errorSpy = jest.spyOn(console, "error").mockImplementation();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, <ProgressChart />);
    });

    expect(errorSpy).not.toHaveBeenCalled();
    expect(lineMock.mock.calls[0]?.[0].options.animation).toBe(false);
    expect(
      lineMock.mock.calls.every(([props]) => props.options.animation === false)
    ).toBe(true);

    await act(async () => {
      root?.unmount();
    });
    errorSpy.mockRestore();
    container.remove();
  });
});
