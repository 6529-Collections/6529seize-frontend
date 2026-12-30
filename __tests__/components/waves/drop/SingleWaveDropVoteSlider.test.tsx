import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import SingleWaveDropVoteSlider from "@/components/waves/drop/SingleWaveDropVoteSlider";
import { SingleWaveDropVoteSize } from "@/components/waves/drop/SingleWaveDropVote.types";

// Mock framer-motion
jest.mock("framer-motion", () => {
  const MotionDiv = ({ children, style, ...props }: any) => {
    // Don't pass framer-motion specific props to DOM
    const domProps = { ...props };
    delete domProps.whileHover;
    delete domProps.whileTap;
    delete domProps.animate;
    delete domProps.initial;
    delete domProps.transition;
    return (
      <div {...domProps} style={style}>
        {children}
      </div>
    );
  };

  return {
    domAnimation: {},
    LazyMotion: ({ children }: any) => <>{children}</>,
    m: {
      div: MotionDiv,
    },
    motion: {
      div: MotionDiv,
    },
    useMotionValue: (initialValue: number) => ({
      set: jest.fn(),
      get: () => initialValue,
    }),
    useSpring: (value: any) => value,
    useTransform: () => 1,
  };
});

// Mock formatNumberWithCommas
jest.mock("@/helpers/Helpers", () => ({
  formatNumberWithCommas: (num: number) => num.toLocaleString("en-US"),
}));

describe("SingleWaveDropVoteSlider", () => {
  const defaultProps = {
    voteValue: 50,
    minValue: -100,
    maxValue: 100,
    setVoteValue: jest.fn(),
    label: "Rep",
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const expectTooltipValue = (value: string) => {
    const values = screen.getAllByText((content, element) => {
      return (
        content === value || element?.textContent?.replace(/\s+/g, "") === value
      );
    });
    expect(values.length).toBeGreaterThan(0);
  };

  it("renders slider with basic elements", () => {
    render(<SingleWaveDropVoteSlider {...defaultProps} />);

    expect(screen.getByRole("slider")).toBeInTheDocument();
    expectTooltipValue("50");
  });

  it.each(Object.values(SingleWaveDropVoteSize))(
    "has one named keyboard stop with a visible thumb focus style in %s",
    async (size) => {
      const user = userEvent.setup();
      const { container } = render(
        <>
          <SingleWaveDropVoteSlider {...defaultProps} size={size} />
          <button type="button">After</button>
        </>
      );
      const range = screen.getByRole("slider");
      expect(range).toHaveAccessibleName("Your vote amount");
      expect(range).toHaveAttribute("aria-valuetext", "50 Rep");
      expect(range).toHaveAttribute("type", "range");
      expect(range).toHaveClass("tw-w-full");
      const padding = size === SingleWaveDropVoteSize.MINI ? "-16px" : "-24px";
      expect(range.style.top).toBe(padding);
      expect(range.style.height).toBe(
        size === SingleWaveDropVoteSize.MINI
          ? "calc(100% + 32px)"
          : "calc(100% + 48px)"
      );
      await user.tab();
      expect(range).toHaveFocus();
      expect(range.parentElement).toHaveClass("tw-group/vote-slider");
      expect(container.querySelector("[data-vote-slider-thumb]")).toHaveClass(
        "group-has-[input:focus-visible]/vote-slider:tw-outline",
        "group-has-[input:focus-visible]/vote-slider:tw-outline-2"
      );
      await user.tab();
      expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
      await user.tab({ shift: true });
      expect(range).toHaveFocus();
    }
  );

  it("steps in actual votes through zero and reaches both endpoints", async () => {
    const user = userEvent.setup();
    function Vote() {
      const [value, setValue] = useState<string | number>(0);
      return (
        <SingleWaveDropVoteSlider
          {...defaultProps}
          voteValue={value}
          setVoteValue={setValue}
        />
      );
    }
    render(<Vote />);
    const range = screen.getByRole("slider");
    await user.tab();
    for (const [key, amount] of [
      ["ArrowRight", 1],
      ["ArrowUp", 2],
      ["ArrowLeft", 1],
      ["ArrowDown", 0],
      ["ArrowLeft", -1],
      ["PageUp", 19],
      ["PageDown", -1],
      ["Home", -100],
      ["ArrowDown", -100],
      ["End", 100],
      ["ArrowRight", 100],
    ] as const) {
      await user.keyboard(`{${key}}`);
      expect(range).toHaveAttribute("aria-valuetext", `${amount} Rep`);
      expect(range).toHaveFocus();
    }
  });

  it("displays vote value in tooltip", () => {
    render(<SingleWaveDropVoteSlider {...defaultProps} voteValue={75} />);

    expectTooltipValue("75");
  });

  it("handles string vote value by defaulting to 0", () => {
    render(<SingleWaveDropVoteSlider {...defaultProps} voteValue="invalid" />);

    expectTooltipValue("0");
  });

  it("calls setVoteValue when slider changes", () => {
    const setVoteValue = jest.fn();
    render(
      <SingleWaveDropVoteSlider {...defaultProps} setVoteValue={setVoteValue} />
    );

    fireEvent.change(screen.getByRole("slider"), { target: { value: "50" } });

    expect(setVoteValue).toHaveBeenCalledWith(10);
  });

  it("accepts clicks near the track start and thumb through the same range", () => {
    const onValueAccepted = jest.fn();
    render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        onValueAccepted={onValueAccepted}
      />
    );

    const range = screen.getByRole("slider");
    fireEvent.click(range, { clientX: 2 });
    fireEvent.click(range, { clientX: 93 });

    expect(onValueAccepted).toHaveBeenCalledTimes(2);
  });

  it("clamps accepted values to the slider min and max", () => {
    const onValueAccepted = jest.fn();
    const { rerender } = render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        voteValue={-5}
        minValue={0}
        maxValue={10}
        onValueAccepted={onValueAccepted}
      />
    );

    fireEvent.click(screen.getByRole("slider"));

    expect(onValueAccepted).toHaveBeenLastCalledWith(0);

    rerender(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        voteValue={200}
        minValue={0}
        maxValue={100}
        onValueAccepted={onValueAccepted}
      />
    );

    fireEvent.click(screen.getByRole("slider"));

    expect(onValueAccepted).toHaveBeenLastCalledWith(100);
  });

  it("uses semantic progress color for the mini slider", () => {
    const { container } = render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        voteValue={50}
        size={SingleWaveDropVoteSize.MINI}
      />
    );

    expect(container.querySelector(".tw-bg-emerald-500")).toBeInTheDocument();
  });

  it("uses negative semantic progress color for the mini slider", () => {
    const { container } = render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        voteValue={-50}
        size={SingleWaveDropVoteSize.MINI}
      />
    );

    expect(container.querySelector(".tw-bg-rose-500")).toBeInTheDocument();
  });

  it("uses neutral semantic progress color for the mini slider", () => {
    const { container } = render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        voteValue={0}
        size={SingleWaveDropVoteSize.MINI}
      />
    );

    expect(container.querySelector(".tw-bg-iron-400")).toBeInTheDocument();
  });

  it("uses semantic progress color for the normal slider", () => {
    const { container } = render(
      <SingleWaveDropVoteSlider {...defaultProps} voteValue={50} />
    );

    expect(container.querySelector(".tw-bg-emerald-500")).toBeInTheDocument();
  });

  it("handles zero range case", () => {
    render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        minValue={0}
        maxValue={0}
        voteValue={0}
      />
    );

    expectTooltipValue("0");
  });

  it("handles negative vote values", () => {
    render(<SingleWaveDropVoteSlider {...defaultProps} voteValue={-25} />);

    expectTooltipValue("-25");
  });

  it("stops click propagation from the range input", () => {
    render(<SingleWaveDropVoteSlider {...defaultProps} />);

    const slider = screen.getByRole("slider");
    const clickEvent = new MouseEvent("click", { bubbles: true });
    const stopPropagation = jest.spyOn(clickEvent, "stopPropagation");

    slider.dispatchEvent(clickEvent);

    expect(stopPropagation).toHaveBeenCalled();
  });

  it("keeps mouse drag events within the slider", () => {
    const parent = jest.fn();
    render(
      <div onMouseDown={parent} onMouseUp={parent}>
        <SingleWaveDropVoteSlider {...defaultProps} />
      </div>
    );
    const slider = screen.getByRole("slider");
    fireEvent.mouseDown(slider);
    fireEvent.mouseUp(slider);
    expect(parent).not.toHaveBeenCalled();
  });

  it("focuses on touch and accepts the value only when the drag finishes", () => {
    const onValueAccepted = jest.fn();
    render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        voteValue={0}
        onValueAccepted={onValueAccepted}
      />
    );
    const slider = screen.getByRole("slider");
    fireEvent.touchStart(slider);
    expect(slider).toHaveFocus();
    fireEvent.touchCancel(slider);
    expect(onValueAccepted).not.toHaveBeenCalled();
    fireEvent.touchStart(slider);
    fireEvent.touchEnd(slider);
    expect(onValueAccepted).toHaveBeenCalledTimes(1);
    expect(onValueAccepted).toHaveBeenCalledWith(0);
  });

  it("displays correct credit type in tooltip", () => {
    render(<SingleWaveDropVoteSlider {...defaultProps} label="Rep" />);

    expect(screen.getByText("Rep")).toBeInTheDocument();
  });

  it("handles edge case where all values are zero", () => {
    render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        minValue={0}
        maxValue={0}
        voteValue={0}
      />
    );

    // Should render without crashing and show 0 value
    expectTooltipValue("0");
  });

  it("formats large numbers with commas in tooltip", () => {
    render(<SingleWaveDropVoteSlider {...defaultProps} voteValue={1234567} />);

    const tooltips = screen.getAllByText((_content, element) => {
      return Boolean(element?.textContent?.includes("1,234,567"));
    });
    expect(tooltips.length).toBeGreaterThan(0);
  });

  it("keeps the value whole and lets the unit truncate in the vote panel bubble", () => {
    render(
      <SingleWaveDropVoteSlider
        {...defaultProps}
        minValue={0}
        maxValue={90487675}
        voteValue={15000000}
        label="TDH + XTDH"
      />
    );

    const value = screen.getAllByText("15,000,000")[0]!;
    expect(value).toHaveClass("tw-shrink-0");
    expect(value).not.toHaveClass("tw-truncate");
    const unit = screen.getAllByText("TDH + XTDH")[0]!;
    expect(unit.className).toContain(
      "group-[.is-vote-panel]/inline-vote:tw-truncate"
    );
    // The bubble has room for value and unit inside the vote panel.
    expect(value.closest("[style]")?.className).toContain(
      "group-[.is-vote-panel]/inline-vote:tw-max-w-[11rem]"
    );
  });

  // The track scale is not linear, so only the ends and zero have exact shifts.
  it.each([
    [-100, "0%"],
    [0, "-50%"],
    [100, "-100%"],
  ])(
    "slides the bubble with the thumb so it stays on the track (value %d)",
    (voteValue, shift) => {
      render(
        <SingleWaveDropVoteSlider
          {...defaultProps}
          voteValue={voteValue}
          label="TDH + XTDH"
        />
      );

      const bubble = screen
        .getAllByText("TDH + XTDH")[0]!
        .closest<HTMLElement>(".tw-whitespace-nowrap");
      // Left edge at the start, centered in the middle, right edge at the end.
      expect(bubble?.style.transform).toBe(`translateX(${shift})`);
    }
  );
});
