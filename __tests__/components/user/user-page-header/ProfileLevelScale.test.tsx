import {
  axisTicks,
  chartData,
  composition,
  firstLevel,
  pointAt,
} from "@/components/user/user-page-header/profileChartModel";
import { fireEvent, render, screen, within } from "@testing-library/react";
import ProfileLevelScale from "@/components/user/user-page-header/ProfileLevelScale";
import {
  levelWindow,
  threshold,
} from "@/components/user/user-page-header/profileLevelRange";

describe("Profile level scale", () => {
  it("positions the marker and intervals by actual TDH plus Rep thresholds", () => {
    const range = levelWindow(60, 1365554)!;
    expect(range.segments.map((item) => item.width)).toEqual([
      5, 5, 5, 5, 5, 25, 25, 25,
    ]);
    expect(range.marker).toBeCloseTo(61.5554);
    expect(range.needed).toBe(134446);
  });
  it("keeps proportional geometry through every exact threshold", () => {
    for (let level = 0; level < 602; level++) {
      const range = levelWindow(level, threshold(level)!)!;
      expect(range.marker).toBeGreaterThanOrEqual(0);
      expect(range.marker).toBeLessThan(100);
      expect(
        range.segments.reduce((sum, item) => sum + item.width, 0)
      ).toBeCloseTo(100);
    }
  });
  it.each([
    [0, -1],
    [0, 25],
    [60, 1000],
    [60, 1500000],
    [602, Number.MAX_SAFE_INTEGER],
    [999999999, Infinity],
  ])("avoids misleading targets at level %i with score %i", (level, score) => {
    expect(levelWindow(level, score)).toBeNull();
  });
  it("keeps the assigned level even when a score is stale", () => {
    render(<ProfileLevelScale profile={{ level: 100, tdh: 0, rep: 0 }} />);
    expect(screen.getByText("Level 100")).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it.each([0, 1, 60, 100, 101, 599, 601])(
    "opens a comparison with real costs for level %i",
    (level) => {
      render(
        <ProfileLevelScale
          profile={{ level, tdh: threshold(level)!, rep: 0 }}
        />
      );
      const open = screen.getByRole("button", { name: /Compare levels/ });
      fireEvent.click(open);
      const slider = screen.getByRole("slider", { name: "Choose a level" });
      expect(slider).toHaveValue(String(Math.max(1, level)));
      fireEvent.change(slider, { target: { value: level + 1 } });
      expect(slider).toHaveAttribute(
        "aria-valuetext",
        `Level ${level + 1} · ${threshold(level + 1)!.toLocaleString("en-US")} TDH + REP`
      );
      fireEvent.click(screen.getByRole("button", { name: /Close/ }));
      expect(
        screen.queryByRole("slider", { name: "Choose a level" })
      ).toBeNull();
    }
  );
  it.each([
    [16, "15 → 16 → 17", "Both steps take 5,000 points"],
    [60, "58 → 59 → 60", "The step rose from 50,000 to 250,000"],
  ] as const)(
    "identifies both steps in the desktop comparison at level %i",
    (level, steps, insight) => {
      render(
        <ProfileLevelScale
          desktopLayout
          profile={{ level, tdh: threshold(level)!, rep: 0 }}
        />
      );
      fireEvent.click(screen.getByRole("button", { name: /Compare levels/ }));
      const panel = within(
        screen.getByRole("group", { name: "Compare levels" })
      );
      expect(panel.getByText(steps)).toBeInTheDocument();
      const summary = panel.getByText(insight);
      fireEvent.mouseEnter(summary);
      expect(summary).toHaveTextContent(insight);
      expect(summary.closest("button")).toBeNull();
    }
  );
  it("allows inspecting one interval directly", () => {
    render(
      <ProfileLevelScale profile={{ level: 60, tdh: 1088504, rep: 277050 }} />
    );
    expect(screen.getByText("134,446 to Level 61")).toBeVisible();
    const step = screen.getByRole("button", { name: /Level 59 to 60/ });
    fireEvent.focus(step);
    expect(screen.getByText("Level 59 to 60 · +250,000")).toBeVisible();
    fireEvent.click(step);
    expect(screen.getByRole("slider", { name: "Choose a level" })).toHaveValue(
      "60"
    );
    expect(screen.getByText("115,554 above this threshold")).toBeVisible();
  });
  it("compares actual costs, locates the next threshold and returns focus", () => {
    render(
      <ProfileLevelScale profile={{ level: 60, tdh: 1088504, rep: 277050 }} />
    );
    expect(screen.getByText("115,554 of 250,000")).toBeVisible();
    expect(
      screen.getByText("The step rose from 50,000 to 250,000")
    ).toBeVisible();
    expect(screen.getByText("46.22%")).toBeVisible();
    expect(screen.getByText("1,500,000")).toBeVisible();
    const current = screen.getByRole("button", { name: /Level 60 \u2192 61/ });
    expect(current).toHaveAccessibleName(/Level 60 \u2192 61.*1,500,000 total/);
    expect(current).toHaveAccessibleDescription(
      /Thresholds 1,250,000 to 1,500,000/
    );
    fireEvent.click(current);
    const slider = screen.getByRole("slider", { name: "Choose a level" });
    expect(slider).toHaveFocus();
    expect(slider).toHaveValue("61");
    expect(
      screen.getByRole("button", { name: /Level 59 to 60/, pressed: false })
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Previous level" }));
    expect(slider).toHaveValue("60");
    fireEvent.keyDown(slider, { key: "Escape" });
    expect(current).toHaveFocus();
    expect(screen.queryByRole("slider", { name: "Choose a level" })).toBeNull();
  });
  it("renders after the stats in a supplied outlet and hides stale comparisons", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const outlet = { current: host };
    try {
      const { rerender } = render(
        <ProfileLevelScale
          outlet={outlet}
          profile={{ level: 134, tdh: 91204330, rep: 4952507 }}
        />
      );
      expect(screen.getByText("1,298,960 of 3,794,315")).toBeVisible();
      expect(
        screen.getByText("Each step takes about 4% more points")
      ).toBeVisible();
      expect(screen.getByText("34.23%")).toBeVisible();
      expect(screen.getByText("98,652,192")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: /Compare levels/ }));
      expect(host).toContainElement(
        screen.getByRole("slider", { name: "Choose a level" })
      );
      fireEvent.change(screen.getByRole("slider", { name: "Choose a level" }), {
        target: { value: "602" },
      });
      expect(screen.getByRole("button", { name: "Next level" })).toBeDisabled();
      rerender(
        <ProfileLevelScale
          outlet={outlet}
          profile={{ level: 134, tdh: 0, rep: 0 }}
        />
      );
      expect(host).toBeEmptyDOMElement();
      expect(screen.queryByRole("button")).toBeNull();
    } finally {
      host.remove();
    }
  });
  it("shows the last safe threshold without rounding away the last point", () => {
    const next = threshold(602)!;
    render(
      <ProfileLevelScale profile={{ level: 601, tdh: next - 1, rep: 0 }} />
    );
    expect(screen.getByText("1 to Level 602")).toBeVisible();
    expect(screen.getByText("99.99%")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: /Level 601 \u2192 602/ })
    );
    expect(screen.getByRole("slider", { name: "Choose a level" })).toHaveValue(
      "602"
    );
    expect(screen.getByRole("button", { name: "Next level" })).toBeDisabled();
    expect(screen.getByText("1 below this threshold")).toBeVisible();
  });
  it("changes comparison rows with the same scale and exact interval costs", () => {
    render(
      <ProfileLevelScale profile={{ level: 60, tdh: 1088504, rep: 277050 }} />
    );
    fireEvent.click(screen.getByRole("button", { name: /Compare levels/ }));
    const row = screen.getByRole("button", { name: /Level 58 to 59/ });
    const bar = row.querySelector<HTMLElement>('[aria-hidden="true"]');
    expect(bar?.style.width).toBe("20%");
    fireEvent.click(row);
    expect(screen.getByRole("slider", { name: "Choose a level" })).toHaveValue(
      "59"
    );
    expect(row).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Back to Level 60" }));
    expect(screen.getByRole("slider", { name: "Choose a level" })).toHaveValue(
      "60"
    );
    fireEvent.change(screen.getByRole("slider", { name: "Choose a level" }), {
      target: { value: "1" },
    });
    expect(
      screen.getByRole("button", { name: "Previous level" })
    ).toBeDisabled();
  });
});

it("hides stale progress within the same level and recovers on agreement", () => {
  const profile = { level: 60, tdh: 1088504, rep: 277050, chain_id: "0xAB" };
  const observed = {
    principalId: "0xab" as const,
    level: { level: 60, tdh: "1088504" },
    rep: { total: "277050", raters: 4 },
  };
  const { rerender } = render(
    <ProfileLevelScale profile={profile} observed={observed} />
  );
  fireEvent.click(screen.getByRole("button", { name: /Compare levels/ }));
  expect(screen.getByRole("slider", { name: "Choose a level" })).toBeVisible();
  for (const conflict of [
    { ...observed, principalId: "0xcd" as const },
    { ...observed, rep: null },
    { level: observed.level, rep: observed.rep },
    { ...observed, level: { level: 61 } },
    { ...observed, level: { level: 60, tdh: "1088505" } },
    { ...observed, rep: { total: "277051", raters: 4 } },
  ]) {
    rerender(<ProfileLevelScale profile={profile} observed={conflict} />);
    expect(screen.queryByRole("slider", { name: "Choose a level" })).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/TDH \+ REP/)).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByText("79.7%")).toBeNull();
    expect(screen.getByText("Level 60")).toBeVisible();
  }
  rerender(<ProfileLevelScale profile={profile} observed={observed} />);
  expect(screen.getByText("115,554 of 250,000")).toBeVisible();
  expect(screen.queryByRole("slider", { name: "Choose a level" })).toBeNull();
});

it("rejects unsafe inputs even when cancellation produces a safe sum", () => {
  const tdh = 2 ** 53;
  render(<ProfileLevelScale profile={{ level: 1, tdh, rep: 25 - tdh }} />);
  expect(screen.getByText("Level 1")).toBeVisible();
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.queryByText(/TDH \+ REP/)).toBeNull();
});

describe("TDH and Rep composition", () => {
  it("uses one score for both percentages and keeps the current tick when browsing", () => {
    const { container } = render(
      <ProfileLevelScale profile={{ level: 60, tdh: 1088504, rep: 277050 }} />
    );
    expect(screen.getByText("79.7%")).toBeVisible();
    expect(screen.getByText("20.3%")).toBeVisible();
    expect(container.querySelector("[data-score-split]")).toBeInTheDocument();
    const chart = screen.getByRole("slider", {
      name: "Select a level on the chart",
    });
    expect(chart).toHaveValue("61");
    fireEvent.click(screen.getByRole("button", { name: "Total" }));
    expect(screen.getByRole("button", { name: "Total" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Previous chart level" })
    );
    expect(chart).toHaveValue("60");
    expect(chart).toHaveAccessibleDescription(
      /Level 60 shows the actual score/
    );
    expect(screen.getByText(/Progress to Level 61/)).toHaveTextContent(
      "46.22%"
    );
    const values = chartData(250, 50, 60, true, 1365554);
    expect(values[10]?.value).toBe(1365554);
    expect(values[11]?.value).toBe(1500000);
    expect(chartData(250, 50, 60, false, 1365554)[10]?.value).toBe(250000);
    expect(
      container.querySelector('[data-level-tick="60"]')
    ).toBeInTheDocument();
    fireEvent.change(chart, { target: { value: "602" } });
    expect(chart).not.toHaveAccessibleDescription(/Colors|actual score/);
    expect(
      screen.getByRole("button", { name: "Next chart level" })
    ).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Reset chart for Level 60" })
    );
    expect(chart).toHaveValue("61");
    expect(screen.getByRole("button", { name: "Per level" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  it("does not fabricate a ratio for zero or negative balances", () => {
    const { container, rerender } = render(
      <ProfileLevelScale profile={{ level: 0, tdh: 0, rep: 0 }} />
    );
    expect(screen.getByText("No TDH or Rep yet.")).toBeVisible();
    expect(container.querySelector("[data-score-split]")).toBeNull();
    rerender(
      <ProfileLevelScale profile={{ level: 60, tdh: 1400000, rep: -100000 }} />
    );
    expect(screen.getByText("Negative Rep reduces the score.")).toBeVisible();
    expect(screen.getByText("200,000 to Level 61")).toBeVisible();
    expect(screen.queryByText(/Colors at/)).toBeNull();
    rerender(<ProfileLevelScale profile={{ level: 0, tdh: 4, rep: -12 }} />);
    expect(screen.getByText("33 to Level 1")).toBeVisible();
    expect(screen.queryByRole("slider")).toBeNull();
    rerender(
      <ProfileLevelScale
        profile={{ level: 0, tdh: 0, rep: Number.MIN_SAFE_INTEGER }}
      />
    );
    expect(screen.queryByText(/to Level 1/)).toBeNull();
    expect(container.querySelector("[data-score-split]")).toBeNull();
    expect(composition(0, 1)?.repUnits).toBe(1000);
    expect(composition(1, 0)?.tdhUnits).toBe(1000);
    expect(composition(1999, 1)?.tdhUnits).toBe(1000);
    expect(composition(1, 1999)?.tdhUnits).toBe(1);
    expect(composition(1, Number.MAX_SAFE_INTEGER)).toBeNull();
  });

  it("keeps an exact score when the next threshold would be unsafe", () => {
    const limit = threshold(602)!;
    const { container, rerender } = render(
      <ProfileLevelScale profile={{ level: 602, tdh: limit - 1, rep: 1 }} />
    );
    expect(screen.getByText("Level 602")).toBeVisible();
    expect(screen.getByText("<0.1%")).toBeVisible();
    expect(screen.getByText(">99.9%")).toBeVisible();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByText(/Level 603/)).toBeNull();
    rerender(
      <ProfileLevelScale profile={{ level: 602, tdh: limit - 2, rep: 1 }} />
    );
    expect(container.querySelector("[data-score-split]")).toBeNull();
    rerender(<ProfileLevelScale profile={{ level: 0, tdh: 9, rep: 1 }} />);
    expect(screen.getByText("90%")).toBeVisible();
    expect(screen.getByText("10%")).toBeVisible();
    expect(screen.getByText("15 to Level 1")).toBeVisible();
    expect(screen.queryByText(/Colors at/)).toBeNull();
  });

  it("maps narrow touch positions and keeps the current label through every exact step", () => {
    for (let level = 0; level < 602; level++) {
      const first = firstLevel(level);
      for (const total of [false, true]) {
        const bars = chartData(250, first, level, total, threshold(level)!);
        const selected = bars[level + 1 - first]!;
        expect(pointAt(bars, selected.x)).toBe(level + 1);
        expect(selected.value).toBe(
          threshold(level + 1)! - (total ? 0 : threshold(level)!)
        );
        const ticks = axisTicks(bars, 250, level, level + 1);
        if (level)
          expect(ticks.some((tick) => tick.level === level)).toBe(true);
        expect(
          ticks.every(
            ({ x }, i) =>
              x >= 19 && x <= 231 && (!i || x - ticks[i - 1]!.x >= 40)
          )
        ).toBe(true);
      }
    }
  });
});
