import { t } from "@/i18n/messages";
import { CollectedStatsSeasonTile } from "@/components/user/collected/stats/subcomponents/CollectedStatsSeasonTile";
import type { DisplaySeason } from "@/components/user/collected/stats/types";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";

let shouldReduceMotion = false;

jest.mock("framer-motion", () => ({
  useReducedMotion: () => shouldReduceMotion,
}));

const RADIUS = 24;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const buildSeason = (
  overrides: Partial<DisplaySeason> = {}
): DisplaySeason => ({
  id: "Season 2",
  label: "SZN2",
  seasonNumber: 2,
  totalCards: 39,
  setsHeld: 1,
  nextSetCards: 26,
  totalCardsHeld: 1413,
  isStarted: true,
  isRestingComplete: false,
  progressPct: 26 / 39,
  detailText: "26/39 to set 2",
  ...overrides,
});

const tile = (season: DisplaySeason) => (
  <CollectedStatsSeasonTile
    season={season}
    isSelected={false}
    showDetailText={false}
    hasTouchScreen={false}
    shouldAnimateProgressOnMount
    onPreview={jest.fn()}
  />
);

const renderTile = (season: DisplaySeason) => render(tile(season));

describe("CollectedStatsSeasonTile", () => {
  beforeEach(() => {
    shouldReduceMotion = false;
  });

  it.each([true, false])(
    "keeps the server tile through hydration with reduced motion set to %s",
    (reducedMotion) => {
      const element = tile(buildSeason());
      const container = document.createElement("div");
      document.body.appendChild(container);
      container.innerHTML = renderToString(element);
      const button = container.querySelector("button");
      button?.focus();
      expect(button).toHaveFocus();
      expect(container.querySelector("animate")).toBeNull();
      const onRecoverableError = jest.fn();
      shouldReduceMotion = reducedMotion;

      // jsdom has no SVG animation timeline.
      const beginElement = jest.fn();
      Object.defineProperty(SVGElement.prototype, "beginElement", {
        configurable: true,
        value: beginElement,
      });
      try {
        const { rerender } = render(element, {
          container,
          hydrate: true,
          onRecoverableError,
        });

        expect(onRecoverableError).not.toHaveBeenCalled();
        expect(container.querySelector("button")).toBe(button);
        expect(button).toHaveFocus();
        const expectedStarts = reducedMotion ? 0 : 1;
        expect(container.querySelectorAll("animate")).toHaveLength(
          expectedStarts
        );
        expect(beginElement).toHaveBeenCalledTimes(expectedStarts);
        rerender(tile(buildSeason()));
        expect(beginElement).toHaveBeenCalledTimes(expectedStarts);
      } finally {
        Reflect.deleteProperty(SVGElement.prototype, "beginElement");
      }
    }
  );

  it("renders a declarative entry animation for partial progress arcs", () => {
    const season = buildSeason();
    const { container } = renderTile(season);

    const progressCircle = container.querySelectorAll("circle")[1];
    const progressAnimation = progressCircle?.querySelector("animate");

    expect(progressCircle).toHaveAttribute(
      "stroke-dashoffset",
      `${CIRCUMFERENCE - season.progressPct * CIRCUMFERENCE}`
    );
    expect(progressAnimation).toHaveAttribute("begin", "indefinite");
    expect(progressAnimation).toHaveAttribute("from", `${CIRCUMFERENCE}`);
    expect(progressAnimation).toHaveAttribute(
      "to",
      `${CIRCUMFERENCE - season.progressPct * CIRCUMFERENCE}`
    );
    expect(progressAnimation).toHaveAttribute("dur", "1.2s");
    expect(progressAnimation).toHaveAttribute("keySplines", "0.22 1 0.36 1");
  });

  it("renders the entry animation for full progress arcs", () => {
    const { container } = renderTile(
      buildSeason({
        setsHeld: 2,
        nextSetCards: 0,
        isRestingComplete: true,
        progressPct: 1,
        detailText: "Set 2 complete",
      })
    );

    const progressCircle = container.querySelectorAll("circle")[1];
    const progressAnimation = progressCircle?.querySelector("animate");

    expect(progressCircle).toHaveAttribute("stroke-dashoffset", "0");
    expect(progressAnimation).toHaveAttribute("to", "0");
  });

  it("does not render a progress arc when there is no visible progress", () => {
    const { container } = renderTile(
      buildSeason({
        setsHeld: 0,
        nextSetCards: 0,
        totalCardsHeld: 0,
        isStarted: false,
        isRestingComplete: false,
        progressPct: 0,
        detailText: null,
      })
    );

    expect(container.querySelectorAll("circle")).toHaveLength(1);
    expect(container.querySelector("animate")).not.toBeInTheDocument();
    expect(screen.getByText("0 sets")).toBeInTheDocument();
  });

  it("skips the entry animation when reduced motion is enabled", () => {
    shouldReduceMotion = true;

    const season = buildSeason();
    const { container } = renderTile(season);

    const progressCircle = container.querySelectorAll("circle")[1];

    expect(progressCircle).toHaveAttribute(
      "stroke-dashoffset",
      `${CIRCUMFERENCE - season.progressPct * CIRCUMFERENCE}`
    );
    expect(progressCircle?.querySelector("animate")).not.toBeInTheDocument();
  });

  it("does not trigger the selection handler on hover", async () => {
    const user = userEvent.setup();
    const onPreview = jest.fn();
    const onSelect = jest.fn();

    render(
      <CollectedStatsSeasonTile
        season={buildSeason()}
        isSelected={false}
        showDetailText={false}
        hasTouchScreen={false}
        shouldAnimateProgressOnMount
        onPreview={onPreview}
        onSelect={onSelect}
      />
    );

    const button = screen.getByRole("button", { name: /szn2/i });

    await user.hover(button);

    expect(onPreview).toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("shows a subtle selected state on the whole tile", () => {
    render(
      <CollectedStatsSeasonTile
        season={buildSeason()}
        isSelected
        showDetailText={false}
        hasTouchScreen={false}
        shouldAnimateProgressOnMount
        onPreview={jest.fn()}
      />
    );

    expect(screen.getByRole("button", { name: /szn2/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("button", { name: /szn2/i })).toHaveClass(
      "tw-border-iron-700",
      "tw-bg-iron-950/80"
    );
  });

  it("uses hover-only scaling for the season tile", () => {
    render(
      <CollectedStatsSeasonTile
        season={buildSeason()}
        isSelected={false}
        showDetailText={false}
        hasTouchScreen={false}
        shouldAnimateProgressOnMount
        onPreview={jest.fn()}
      />
    );

    const button = screen.getByRole("button", { name: /szn2/i });

    expect(button).toHaveClass("tw-border-transparent", "tw-bg-transparent");
    expect(button).toHaveClass("desktop-hover:hover:tw-scale-105");
    expect(button).not.toHaveClass(
      "hover:tw-scale-[1.01]",
      "focus-visible:tw-scale-[1.01]"
    );
  });

  it("does not trigger preview when selection is activated by click", () => {
    const onPreview = jest.fn();
    const onSelect = jest.fn();

    render(
      <CollectedStatsSeasonTile
        season={buildSeason()}
        isSelected={false}
        showDetailText={false}
        hasTouchScreen
        shouldAnimateProgressOnMount
        onPreview={onPreview}
        onSelect={onSelect}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /szn2/i }));

    expect(onPreview).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalled();
  });

  it("keeps detail text constrained to a single centered line", () => {
    render(
      <CollectedStatsSeasonTile
        season={buildSeason({
          detailText: "Set 1 complete",
        })}
        isSelected={false}
        showDetailText
        hasTouchScreen={false}
        shouldAnimateProgressOnMount
        onPreview={jest.fn()}
      />
    );

    expect(screen.getByText("Set 1 complete")).toHaveClass(
      "tw-w-full",
      "tw-whitespace-nowrap",
      "tw-text-center"
    );
    expect(screen.getByRole("button", { name: /szn2/i })).toHaveClass(
      "tw-w-[70px]",
      "md:tw-w-[88px]",
      "tw-px-2"
    );
  });

  it("uses localized set count labels", () => {
    const { rerender } = render(
      <CollectedStatsSeasonTile
        season={buildSeason({ setsHeld: 1 })}
        isSelected={false}
        showDetailText={false}
        hasTouchScreen={false}
        shouldAnimateProgressOnMount
        onPreview={jest.fn()}
      />
    );

    expect(screen.getByText("1 set")).toBeInTheDocument();

    rerender(
      <CollectedStatsSeasonTile
        season={buildSeason({ setsHeld: 3 })}
        isSelected={false}
        showDetailText={false}
        hasTouchScreen={false}
        shouldAnimateProgressOnMount
        onPreview={jest.fn()}
      />
    );

    expect(screen.getByText("3 sets")).toBeInTheDocument();

    rerender(
      <CollectedStatsSeasonTile
        season={buildSeason({ setsHeld: 3000 })}
        isSelected={false}
        showDetailText={false}
        locale="de-DE"
        hasTouchScreen={false}
        shouldAnimateProgressOnMount
        onPreview={jest.fn()}
      />
    );

    expect(
      screen.getByText(
        t("de-DE", "user.collected.stats.seasonTile.sets.many", {
          count: "3.000",
        })
      )
    ).toBeInTheDocument();
  });
});
