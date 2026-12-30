import {
  axisTicks,
  chartData,
  composition,
  firstLevel,
  pointAt,
} from "@/components/user/user-page-header/profileChartModel";
import { useMinWidth } from "@/hooks/useMinWidth";
import { fireEvent, render, screen, within } from "@testing-library/react";
import ProfileLevelScale from "@/components/user/user-page-header/ProfileLevelScale";
import {
  levelWindow,
  threshold,
} from "@/components/user/user-page-header/profileLevelRange";

jest.mock("@/hooks/useMinWidth", () => ({ useMinWidth: jest.fn() }));

function expectLevelGap(text: string) {
  expect(
    screen.getByText((_, node) => node?.textContent === text)
  ).toBeVisible();
}

async function expectProgress(percent: string, details: string) {
  const button = screen.getByRole("button", { name: `${percent} complete` });
  expect(button).toBeVisible();
  fireEvent.focus(button);
  expect(await screen.findByRole("tooltip")).toHaveTextContent(details);
  fireEvent.blur(button);
}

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
      expect(
        screen.queryByRole("button", { name: /Back to Level/ })
      ).toBeNull();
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
    "identifies both steps in the comparison at level %i",
    async (level, steps, insight) => {
      render(
        <ProfileLevelScale
          profile={{ level, tdh: threshold(level)!, rep: 0 }}
        />
      );
      fireEvent.click(screen.getByRole("button", { name: /Compare levels/ }));
      const panel = within(
        screen.getByRole("group", { name: "Compare levels" })
      );
      const rows = panel.getAllByRole("button", { name: /Level \d+ to \d+/ });
      const related = rows.filter((row) => row.hasAttribute("data-tooltip-id"));
      expect(related).toHaveLength(2);
      for (const row of related) {
        expect(row).toHaveAccessibleDescription(`${insight}. ${steps}`);
      }
      expect(screen.queryByRole("tooltip")).toBeNull();
      fireEvent.focus(related[0]!);
      const tooltip = await screen.findByRole("tooltip");
      expect(tooltip).toHaveTextContent(steps);
      expect(tooltip).toHaveTextContent(insight);
    }
  );
  it("keeps the original step explanation accessible when browsing distant levels", async () => {
    render(<ProfileLevelScale profile={{ level: 16, tdh: 36512, rep: 422 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Compare levels" }));
    fireEvent.change(screen.getByRole("slider", { name: "Choose a level" }), {
      target: { value: "134" },
    });
    const steps = "15 → 16 → 17";
    const help = await screen.findByRole("button", { name: steps });
    expect(help).toHaveAccessibleDescription(
      `Both steps take 5,000 points. ${steps}`
    );
    fireEvent.focus(help);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Both steps take 5,000 points"
    );
    fireEvent.click(screen.getByRole("button", { name: "Back to Level 16" }));
    expect(help).not.toBeInTheDocument();
  });
  it("keeps the score split and progress fixed when exploring other levels", () => {
    const { container, rerender } = render(
      <ProfileLevelScale profile={{ level: 16, tdh: 36512, rep: 422 }} />
    );
    expect(container.querySelectorAll("[data-score-split]")).toHaveLength(1);
    expect(container).toHaveTextContent("36,934 TDH + Rep");
    expect(container).toHaveTextContent("98.9% TDH");
    expect(container).toHaveTextContent("1.1% Rep");
    const breakdown = screen.getByRole("button", {
      name: "TDH 36,512, 98.9%. Rep 422, 1.1%. 36,934 TDH + Rep",
    });
    const fillWidth = () =>
      breakdown.querySelector<HTMLElement>("[data-score-split] > span")?.style
        .width;
    expect(fillWidth()).toBe("38.68%");
    expect(container).not.toHaveTextContent(/rank/i);
    const perLevel = screen.getByRole("tab", { name: "Per level" });
    const total = screen.getByRole("tab", { name: "Total" });
    expect(perLevel).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("button", {
        name: /Level 16 → 17\s*5,000 whole step · 40,000 total/,
      })
    ).toBeVisible();
    fireEvent.click(total);
    fireEvent.click(screen.getByRole("button", { name: "Next chart level" }));
    expect(total).toHaveAttribute("aria-selected", "true");
    expect(fillWidth()).toBe("38.68%");
    expectLevelGap("3,066 left to Level 17");
    expect(
      screen.getByRole("button", { name: "38.68% complete" })
    ).toBeVisible();
    const step = screen.getByRole("button", { name: /Level 17 → 18/ });
    fireEvent.click(step);
    const slider = screen.getByRole("slider", { name: "Choose a level" });
    expect(slider).toHaveValue("18");
    fireEvent.keyDown(slider, { key: "Escape" });
    expect(step).toHaveFocus();
    fireEvent.click(
      screen.getByRole("button", { name: "Reset chart for Level 16" })
    );
    expect(perLevel).toHaveFocus();
    expect(perLevel).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: /Level 16 → 17/ })).toBeVisible();
    rerender(<ProfileLevelScale profile={{ level: 16, tdh: 39999, rep: 0 }} />);
    expectLevelGap("1 left to Level 17");
  });
  it("labels distinct step costs and explains the last exact threshold", () => {
    const profile = { level: 134, tdh: 91204330, rep: 4952507 };
    const { container } = render(<ProfileLevelScale profile={profile} />);
    const labels = Array.from(
      container.querySelectorAll("[data-level-ruler] svg > text"),
      (label) => label.textContent
    );
    expect(labels).toContain("2.11M");
    expect(labels).toContain("6.83M");
    const selection = () => container.querySelector("[data-picked-level]");
    expect(selection()).toHaveTextContent("3.79M");
    expect(container.querySelector("[data-level-ruler] circle")).toBeNull();
    expect(screen.getByRole("slider")).toHaveAccessibleDescription(
      /The white number belongs to the selected level\./
    );
    fireEvent.click(screen.getByRole("tab", { name: "Total" }));
    expect(selection()).toHaveTextContent("98.65M");
    fireEvent.click(screen.getByRole("button", { name: "Next chart level" }));
    expect(selection()).toHaveTextContent("102.6M");
    expect(
      screen.getByRole("button", {
        name: /Level 135 → 136\s*3,946,087 whole step · 102,598,279 total/,
      })
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Reset chart for Level 134" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Compare levels" }));
    const help = screen.getByText("How levels work");
    expect(screen.getByText(/Levels have no upper limit/)).not.toBeVisible();
    fireEvent.click(help);
    expect(screen.getByText(/Levels have no upper limit/)).toBeVisible();
    expect(screen.getByText(/shows the points for one step/)).toBeVisible();
    expect(screen.queryByText(/The chart stops at Level/)).toBeNull();
    const slider = screen.getByRole("slider", { name: "Choose a level" });
    fireEvent.change(slider, { target: { value: "602" } });
    expect(screen.getByText(/The chart stops at Level 602/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Back to Level 134" }));
    expect(screen.queryByText(/The chart stops at Level/)).toBeNull();
  });
  it("allows inspecting one interval directly", () => {
    render(
      <ProfileLevelScale profile={{ level: 60, tdh: 1088504, rep: 277050 }} />
    );
    expectLevelGap("134,446 left to Level 61");
    fireEvent.click(
      screen.getByRole("button", { name: "Previous chart level" })
    );
    const step = screen.getByRole("button", { name: /Level 59 → 60/ });
    expect(step).toHaveAccessibleDescription(/Level 59 to 60 · \+250,000/);
    fireEvent.click(step);
    expect(screen.getByRole("slider", { name: "Choose a level" })).toHaveValue(
      "60"
    );
    expect(
      screen.getByRole("group", { name: "Compare levels" })
    ).toHaveTextContent("115,554 above this threshold");
  });
  it("compares actual costs, locates the next threshold and returns focus", async () => {
    render(
      <ProfileLevelScale profile={{ level: 60, tdh: 1088504, rep: 277050 }} />
    );
    await expectProgress(
      "46.22%",
      "Progress to Level 61 46.22% · 115,554 of 250,000"
    );
    expect(
      screen.queryByText("The step rose from 50,000 to 250,000")
    ).toBeNull();
    expect(screen.getByText("1,500,000")).toBeVisible();
    const current = screen.getByRole("button", { name: /Level 60 \u2192 61/ });
    expect(current).toHaveAccessibleName(/Level 60 \u2192 61.*1,500,000 total/);
    expect(current).toHaveAccessibleDescription(
      /Thresholds 1,250,000 to 1,500,000/
    );
    fireEvent.click(current);
    expect(
      screen.getByRole("button", { name: /Level 59 to 60/ })
    ).toHaveAccessibleDescription(/The step rose from 50,000 to 250,000/);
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
  it("renders after the stats in a supplied outlet and hides stale comparisons", async () => {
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
      await expectProgress(
        "34.23%",
        "Progress to Level 135 34.23% · 1,298,960 of 3,794,315"
      );
      expect(screen.getByText("98,652,192")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: /Compare levels/ }));
      expect(
        within(host).getByRole("button", { name: /Level 134 to 135/ })
      ).toHaveAccessibleDescription(/Each step takes about 4% more points/);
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
    expectLevelGap("1 left to Level 602");
    expect(
      screen.getByRole("button", { name: "99.99% complete" })
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: /Level 601 \u2192 602/ })
    );
    expect(screen.getByRole("slider", { name: "Choose a level" })).toHaveValue(
      "602"
    );
    expect(screen.getByRole("button", { name: "Next level" })).toBeDisabled();
    expect(
      screen.getByRole("group", { name: "Compare levels" })
    ).toHaveTextContent("1 below this threshold");
  });
  it("compares the score with a selected threshold without shifting the rows", () => {
    render(<ProfileLevelScale profile={{ level: 16, tdh: 36551, rep: 422 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Compare levels" }));
    const panel = screen.getByRole("group", { name: "Compare levels" });
    const rows = () =>
      within(panel).getAllByRole("button", { name: /Level \d+ to \d+/ });
    const before = rows();
    expect(before).toHaveLength(5);
    expect(panel).toHaveTextContent("1,973 above this threshold");
    expect(panel).not.toHaveTextContent("36,973");
    expect(panel).toHaveTextContent("Level 16 35,000 TDH + REP");
    expect(panel).toHaveTextContent("+5,000 from Level 15");
    const goal = within(panel).getByRole("button", {
      name: "Level 17 to 18 · +5,000",
    });
    fireEvent.click(goal);
    expect(goal).toHaveAttribute("aria-pressed", "true");
    expect(goal).toHaveTextContent("+5,000");
    expect(
      within(panel).getByRole("button", { name: /Level 16 to 17/ })
    ).toHaveAttribute("aria-current", "step");
    expect(panel).toHaveTextContent("Level 18 45,000 TDH + REP");
    expect(panel).toHaveTextContent("+5,000 from Level 17");
    expect(panel).toHaveTextContent("8,027 below this threshold");
    expect(rows()).toEqual(before);
    fireEvent.click(within(panel).getByRole("button", { name: "Next level" }));
    expect(panel).toHaveTextContent("13,027 below this threshold");
    expect(panel).toHaveTextContent("Level 19 50,000 TDH + REP");
    fireEvent.click(
      within(panel).getByRole("button", { name: "Back to Level 16" })
    );
    expect(panel).toHaveTextContent("Level 16 35,000 TDH + REP");
    expect(
      within(panel).queryByRole("button", { name: "Back to Level 16" })
    ).toBeNull();
    expect(within(panel).getByRole("slider")).toHaveFocus();
  });
  it("shows five step costs and keeps the selected step cost beside the progress bar", () => {
    render(
      <ProfileLevelScale profile={{ level: 50, tdh: 550000, rep: 13741 }} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Compare levels" }));
    const panel = screen.getByRole("group", { name: "Compare levels" });
    const details = within(panel);
    expect(
      details.getByRole("heading", { name: "Points per level" })
    ).toBeVisible();
    expect(details.queryByText("Total per level")).toBeNull();
    expect(details.getAllByText("TDH + REP")).toHaveLength(2);
    expect(
      details.getByRole("heading", { name: "Level thresholds" })
    ).toBeVisible();
    const rows = details.getAllByRole("button", { name: /Level \d+ to \d+/ });
    expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual([
      "Level 47 to 48 · +20,000",
      "Level 48 to 49 · +20,000",
      "Level 49 to 50 · +50,000",
      "Level 50 to 51 · +50,000",
      "Level 51 to 52 · +50,000",
    ]);
    expect(rows[2]).toHaveAttribute("aria-pressed", "true");
    expect(rows.map((row) => row.querySelector("bdi")?.textContent)).toEqual([
      "+20,000",
      "+20,000",
      "+50,000",
      "+50,000",
      "+50,000",
    ]);
    expect(rows[3]).toHaveAttribute("aria-current", "step");
    expect(panel).toHaveTextContent("Level 50 550,000 TDH + REP");
    expect(panel).toHaveTextContent("+50,000 from Level 49");
    expect(panel).toHaveTextContent("13,741 above this threshold");
    expect(
      details.getByText(/Levels through 100 use fixed thresholds/)
    ).toBeVisible();
  });
  it("shows a split only for the next level and keeps the selected total separate from its cost", () => {
    render(
      <ProfileLevelScale
        profile={{ level: 134, tdh: 91204330, rep: 4952507 }}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Compare levels" }));
    const panel = screen.getByRole("group", { name: "Compare levels" });
    const slider = within(panel).getByRole("slider");
    const bar = panel.querySelector<HTMLElement>(
      "[data-level-comparison-bar]"
    )!;
    expect(panel).toHaveTextContent("1,298,960 above this threshold");
    expect(panel).toHaveTextContent("+3,648,379 from Level 133");
    expect(bar.firstElementChild).toHaveClass("tw-bg-[#72ecd2]");
    fireEvent.change(slider, { target: { value: "135" } });
    expect(panel).toHaveTextContent("Level 135 98,652,192 TDH + REP");
    expect(panel).toHaveTextContent("2,495,355 below this threshold");
    expect(panel).toHaveTextContent("+3,794,315 from Level 134");
    const fill = bar.querySelector<HTMLElement>("div")!;
    expect(parseFloat(fill.style.width)).toBeCloseTo(34.23);
    expect(fill.firstElementChild).toHaveClass("tw-bg-[#72ecd2]");
    expect(fill.lastElementChild).toHaveClass("tw-bg-[#c1a5ff]");
    fireEvent.change(slider, { target: { value: "137" } });
    expect(bar).toBeEmptyDOMElement();
    expect(panel).toHaveTextContent("10,545,373 below this threshold");
    fireEvent.change(slider, { target: { value: "120" } });
    expect(bar.firstElementChild).toHaveClass("tw-bg-[#2f6f63]");
    expect(panel).toHaveTextContent("41,378,771 above this threshold");
  });
  it("describes a score exactly on its current threshold", () => {
    render(<ProfileLevelScale profile={{ level: 16, tdh: 35000, rep: 0 }} />);
    const bar = screen.getByRole("button", { name: /TDH 35,000, 100%/ });
    expect(
      bar.querySelector<HTMLElement>("[data-score-split] > span")?.style.width
    ).toBe("0%");
    expect(
      bar.querySelectorAll("[data-score-split] > span > span")
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Compare levels" }));
    expect(screen.getByText("At this threshold")).toBeVisible();
  });
  it("scales comparison bars to the largest visible step cost", () => {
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

it("hides stale progress within the same level and recovers on agreement", async () => {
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
    expect(screen.queryByText(/TDH \+ REP/i)).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
    expect(screen.queryByText("79.7%")).toBeNull();
    expect(screen.getByText("Level 60")).toBeVisible();
  }
  rerender(<ProfileLevelScale profile={profile} observed={observed} />);
  await expectProgress(
    "46.22%",
    "Progress to Level 61 46.22% · 115,554 of 250,000"
  );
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
    fireEvent.click(screen.getByRole("tab", { name: "Total" }));
    expect(screen.getByRole("tab", { name: "Total" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Previous chart level" })
    );
    expect(chart).toHaveValue("60");
    expect(chart).toHaveAccessibleDescription(
      /Level 60 shows the actual score/
    );
    expect(
      screen.getByRole("button", { name: "46.22% complete" })
    ).toBeVisible();
    expectLevelGap("134,446 left to Level 61");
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
    expect(screen.getByRole("tab", { name: "Per level" })).toHaveAttribute(
      "aria-selected",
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
    expectLevelGap("200,000 left to Level 61");
    expect(screen.queryByText(/Colors at/)).toBeNull();
    rerender(<ProfileLevelScale profile={{ level: 0, tdh: 4, rep: -12 }} />);
    expectLevelGap("33 left to Level 1");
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
    expectLevelGap("15 left to Level 1");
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

describe("Single-column profile level", () => {
  beforeEach(() => {
    jest.mocked(useMinWidth).mockReturnValue(false);
  });
  const summary = {
    handle: "northlight",
  };

  it("shows the chart inline on tablets and keeps both score links", () => {
    jest.mocked(useMinWidth).mockReturnValue(true);
    render(
      <ProfileLevelScale
        summary={summary}
        profile={{ level: 50, tdh: 36792, rep: 527183 }}
      />
    );
    expect(
      screen.getByRole("slider", { name: "Select a level on the chart" })
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "6.5% TDH" })).toHaveAttribute(
      "href",
      "/northlight/collected"
    );
    expect(screen.getByRole("link", { name: "93.5% Rep" })).toHaveAttribute(
      "href",
      "/northlight"
    );
    fireEvent.click(screen.getByRole("button", { name: "Compare levels" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("slider", { name: "Choose a level" })
    ).toBeVisible();
  });

  it("keeps the level, progress and shares on one card with the chart in the sheet", () => {
    const { container } = render(
      <ProfileLevelScale
        summary={summary}
        profile={{ level: 50, tdh: 36792, rep: 527183 }}
      />
    );
    expect(container).toHaveTextContent("Level 50");
    expect(container).toHaveTextContent("6.5%");
    expect(container).toHaveTextContent("93.5%");
    expect(container).toHaveTextContent("27.95% complete");
    expect(container).toHaveTextContent("36,025 left to Level 51");
    expect(container.querySelector("[data-tdh-day-change]")).toBeNull();
    expect(container).not.toHaveTextContent(/raters/);
    const level = container.querySelector("[data-profile-level]");
    expect(level).toHaveTextContent("563,975 TDH + Rep");
    expect(level).toHaveTextContent("Compare levels");
    expect(level).not.toHaveTextContent("Points per level");
    expect(container.querySelector("[data-level-ruler]")).toBeNull();
    expect(screen.getByRole("button", { name: "Level 50" })).toHaveAttribute(
      "aria-haspopup",
      "dialog"
    );
    expect(
      screen.getByRole("button", { name: "Compare levels" })
    ).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByRole("link", { name: "6.5% TDH" })).toHaveAttribute(
      "href",
      "/northlight/collected"
    );
    expect(screen.getByRole("link", { name: "93.5% Rep" })).toHaveAttribute(
      "href",
      "/northlight"
    );
  });

  it("opens one comparison and keeps both controls and the selected row together", async () => {
    render(
      <ProfileLevelScale
        summary={summary}
        profile={{ level: 50, tdh: 36792, rep: 527183 }}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Compare levels" }));
    const sheet = within(
      await screen.findByRole("dialog", { name: "Compare levels" })
    );
    expect(sheet.queryByRole("button", { name: "Compare levels" })).toBeNull();
    expect(sheet.queryByText("6.5%")).toBeNull();
    const chart = sheet.getByRole("slider", {
      name: "Select a level on the chart",
    });
    const picker = sheet.getByRole("slider", { name: "Choose a level" });
    expect(picker).toHaveValue("51");
    expect(chart).toHaveValue("51");
    const reset = () =>
      sheet.queryByRole("button", { name: "Back to Level 50" });
    expect(sheet.getByText("Level 51")).toBeVisible();
    const steps = sheet.getByText("Points per level");
    const help = sheet.getByText("How levels work");
    expect(steps.closest("details")).not.toHaveAttribute("open");
    expect(help.closest("details")).not.toHaveAttribute("open");
    expect(sheet.getByText(/Levels through 100/)).not.toBeVisible();
    expect(sheet.getByText("Level 51").compareDocumentPosition(chart)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(chart.compareDocumentPosition(picker)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(reset()).toBeVisible();
    fireEvent.click(sheet.getByRole("tab", { name: "Total" }));
    expect(
      sheet.queryByRole("button", { name: "Reset chart for Level 50" })
    ).toBeNull();
    expect(reset()).toBeVisible();
    fireEvent.change(picker, { target: { value: "50" } });
    expect(reset()).toBeNull();
    fireEvent.change(picker, { target: { value: "49" } });
    fireEvent.click(sheet.getByRole("button", { name: "Back to Level 50" }));
    const total = sheet.getByRole("tab", { name: "Total" });
    expect(total).toHaveFocus();
    expect(total).toHaveAttribute("aria-selected", "true");
    expect(chart).toHaveValue("50");
    expect(reset()).toBeNull();
    expect(picker).toHaveValue("50");
    fireEvent.change(chart, { target: { value: "61" } });
    expect(picker).toHaveValue("61");
    fireEvent.click(steps);
    expect(sheet.getByText(/Levels through 100/)).toBeVisible();
    expect(
      sheet.getByRole("group", {
        name: "Each bar shows the points needed to gain one level.",
      })
    ).toBeVisible();
    expect(help.closest("details")).not.toHaveAttribute("open");
    const adjacent = sheet.getByRole("button", { name: /Level 61 to 62/ });
    fireEvent.click(adjacent);
    expect(chart).toHaveValue("62");
    expect(picker).toHaveValue("62");
    expect(adjacent).toHaveAttribute("aria-pressed", "true");
    expect(adjacent).toHaveTextContent("+250,000");
    expect(sheet.getByText(/from Level 61/)).toHaveTextContent(
      "+250,000 from Level 61"
    );
    fireEvent.change(picker, { target: { value: "1" } });
    expect(chart).toHaveValue("1");
    expect(
      sheet.getByRole("button", { name: "Previous level" })
    ).toBeDisabled();
    fireEvent.click(sheet.getByRole("button", { name: "Back to Level 50" }));
    expect(picker).toHaveValue("50");
    expect(chart).toHaveValue("50");
    expect(reset()).toBeNull();
  });

  it("keeps the assigned level without presenting a stale chart or total", () => {
    const { container } = render(
      <ProfileLevelScale
        summary={summary}
        profile={{ level: 50, tdh: 36792, rep: 527183 }}
        observed={{ rep: { total: "527182", raters: 19 } }}
      />
    );
    expect(container.querySelector("[data-profile-level]")?.textContent).toBe(
      "Level 50"
    );
    expect(container.querySelector("[data-tdh-day-change]")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("preserves the zero, negative and last exact level messages", () => {
    const { container, rerender } = render(
      <ProfileLevelScale
        summary={summary}
        profile={{ level: 0, tdh: 0, rep: 0 }}
      />
    );
    expect(container).toHaveTextContent("No TDH or Rep yet.");
    expect(container.querySelector("[data-score-split]")).toBeNull();
    rerender(
      <ProfileLevelScale
        summary={summary}
        profile={{ level: 0, tdh: 4, rep: -12 }}
      />
    );
    expect(container).toHaveTextContent("Negative Rep reduces the score.");
    expect(container).toHaveTextContent("33 left to Level 1");
    expect(screen.queryByRole("button")).toBeNull();
    rerender(
      <ProfileLevelScale
        summary={summary}
        profile={{ level: 602, tdh: threshold(602)!, rep: 0 }}
      />
    );
    expect(container).toHaveTextContent("Level 602");
    expect(container).not.toHaveTextContent("Level 603");
    expect(
      container.querySelector<HTMLElement>("[data-score-split] > span")?.style
        .width
    ).toBe("100%");
    expect(screen.queryByRole("button", { name: "Compare levels" })).toBeNull();
  });
});
