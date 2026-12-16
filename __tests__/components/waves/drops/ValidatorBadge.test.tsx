import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom";
import userEvent from "@testing-library/user-event";
import { ValidatorBadge } from "@/components/waves/drops/ValidatorBadge";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { mockDefaultTimeZone } from "@/__tests__/utils/timeZoneHydration";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

const mockedUseBrowserLocale = useBrowserLocale as jest.MockedFunction<
  typeof useBrowserLocale
>;

// 2026-11-13T00:00:00.000Z, the start of a validator's first UTC day.
const NOVEMBER_13_2026 = Date.UTC(2026, 10, 13);
const LABEL = "Validator on record since November 13, 2026";

const getBadge = () => screen.getByRole("img", { name: LABEL });

async function expectTooltipClosed() {
  await waitFor(() =>
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument()
  );
}

describe("ValidatorBadge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseBrowserLocale.mockReturnValue("en-US");
  });

  it("names the badge with its validator date and is not a button", () => {
    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

    expect(getBadge()).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("names the badge in the viewer's locale", () => {
    mockedUseBrowserLocale.mockReturnValue("en-GB");

    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

    expect(
      screen.getByRole("img", {
        name: "Validator on record since 13 November 2026",
      })
    ).toBeInTheDocument();
  });

  it("shows the same text in a tooltip on hover", async () => {
    render(
      <ValidatorBadge
        validatorSince={NOVEMBER_13_2026}
        tooltipId="author-validator"
      />
    );

    const badge = getBadge();
    expect(badge.getAttribute("data-tooltip-id")).toMatch(/^author-validator-/);

    fireEvent.mouseEnter(badge);
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent(LABEL);
    expect(tooltip.id).toBe(badge.getAttribute("data-tooltip-id"));

    fireEvent.mouseLeave(badge);
    await expectTooltipClosed();
  });

  // WCAG 1.4.13: the pointer can move onto the tooltip without it closing.
  it("keeps the tooltip open while the pointer is over it", async () => {
    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

    const badge = getBadge();
    fireEvent.mouseEnter(badge);
    const tooltip = await screen.findByRole("tooltip");

    fireEvent.mouseLeave(badge);
    fireEvent.mouseEnter(tooltip);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(screen.getByRole("tooltip")).toHaveTextContent(LABEL);

    fireEvent.mouseLeave(tooltip);
    await expectTooltipClosed();
  });

  // WCAG 1.4.13: Escape dismisses the tooltip without moving the pointer.
  it("closes the tooltip on Escape", async () => {
    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

    fireEvent.mouseEnter(getBadge());
    await screen.findByRole("tooltip");

    fireEvent.keyDown(globalThis.window, { key: "Escape" });
    await expectTooltipClosed();
  });

  it("can be reached with the keyboard and shows the tooltip on focus", async () => {
    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

    const badge = getBadge();
    expect(badge).toHaveAttribute("tabindex", "0");

    act(() => badge.focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(LABEL);

    act(() => badge.blur());
    await expectTooltipClosed();
  });

  it("shows the tooltip on a tap and closes it on a tap elsewhere", async () => {
    render(
      <>
        <ValidatorBadge validatorSince={NOVEMBER_13_2026} />
        <p>Elsewhere</p>
      </>
    );

    const user = userEvent.setup();

    await user.pointer({ keys: "[TouchA]", target: getBadge() });
    expect(await screen.findByRole("tooltip")).toHaveTextContent(LABEL);

    await user.pointer({
      keys: "[TouchA]",
      target: screen.getByText("Elsewhere"),
    });
    await expectTooltipClosed();
  });

  it.each([
    ["default", "tw-size-5"],
    ["compact", "tw-size-[18px]"],
  ] as const)("uses the %s author badge size", (size, sizeClass) => {
    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} size={size} />);

    expect(getBadge()).toHaveClass(sizeClass);
  });

  // The date is the UTC day the API names, so a viewer west of UTC must not
  // see November 12.
  it.each(["UTC", "America/Los_Angeles", "Pacific/Auckland"])(
    "prints the UTC day in %s",
    (zone) => {
      const restoreTimeZone = mockDefaultTimeZone(zone);
      try {
        render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

        expect(getBadge()).toBeInTheDocument();
      } finally {
        restoreTimeZone();
      }
    }
  );

  it("gives each badge its own gradient", () => {
    const { container } = render(
      <>
        <ValidatorBadge validatorSince={NOVEMBER_13_2026} />
        <ValidatorBadge validatorSince={NOVEMBER_13_2026} />
      </>
    );

    const gradients = container.querySelectorAll("linearGradient");
    expect(gradients).toHaveLength(2);
    const [first, second] = Array.from(gradients);
    expect(first?.id).not.toBe(second?.id);

    const svgs = container.querySelectorAll("svg");
    svgs.forEach((svg, index) => {
      expect(svg).toHaveAttribute("aria-hidden", "true");
      const gradientId = gradients[index]?.id;
      expect(svg.querySelector("path")).toHaveAttribute(
        "fill",
        `url(#${gradientId})`
      );
    });
  });
});
