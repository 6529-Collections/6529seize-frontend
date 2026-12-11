import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ValidatorBadge } from "@/components/waves/drops/ValidatorBadge";
import useIsMobileDevice from "@/hooks/isMobileDevice";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { mockDefaultTimeZone } from "@/__tests__/utils/timeZoneHydration";

jest.mock("@/hooks/isMobileDevice", () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(() => ({ hasTouchScreen: false })),
}));

jest.mock("react-tooltip", () => ({
  Tooltip: ({ children, isOpen, ...props }: any) => (
    <div data-testid="tooltip" data-open={String(isOpen)} {...props}>
      {children}
    </div>
  ),
}));

const mockedUseIsMobileDevice = useIsMobileDevice as jest.MockedFunction<
  typeof useIsMobileDevice
>;
const mockedUseDeviceInfo = useDeviceInfo as jest.Mock;

// 2026-11-13T00:00:00.000Z, the start of a validator's first UTC day.
const NOVEMBER_13_2026 = Date.UTC(2026, 10, 13);
const LABEL = "Validator since: November 13, 2026";

describe("ValidatorBadge", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseIsMobileDevice.mockReturnValue(false);
    mockedUseDeviceInfo.mockReturnValue({ hasTouchScreen: false });
  });

  it("names the badge with its validator date and is not a button", () => {
    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

    expect(screen.getByRole("img", { name: LABEL })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the same text in a tooltip on hover", () => {
    render(
      <ValidatorBadge
        validatorSince={NOVEMBER_13_2026}
        tooltipId="author-validator"
      />
    );

    const badge = screen.getByRole("img", { name: LABEL });
    const tooltip = screen.getByTestId("tooltip");
    expect(badge.getAttribute("data-tooltip-id")).toBe(tooltip.id);
    expect(tooltip.id).toMatch(/^author-validator-/);
    expect(tooltip).toHaveTextContent(LABEL);
    expect(tooltip).toHaveAttribute("data-open", "false");

    fireEvent.mouseEnter(badge);
    expect(tooltip).toHaveAttribute("data-open", "true");

    fireEvent.mouseLeave(badge);
    expect(tooltip).toHaveAttribute("data-open", "false");
  });

  it.each([
    ["a mobile device", true, false],
    ["a touch screen", false, true],
  ])("has no tooltip on %s", (_case, isMobile, hasTouchScreen) => {
    mockedUseIsMobileDevice.mockReturnValue(isMobile);
    mockedUseDeviceInfo.mockReturnValue({ hasTouchScreen });

    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

    const badge = screen.getByRole("img", { name: LABEL });
    expect(badge).not.toHaveAttribute("data-tooltip-id");
    expect(screen.queryByTestId("tooltip")).not.toBeInTheDocument();
  });

  it.each([
    ["default", "tw-size-5"],
    ["compact", "tw-size-[18px]"],
  ] as const)("uses the %s author badge size", (size, sizeClass) => {
    render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} size={size} />);

    expect(screen.getByRole("img", { name: LABEL })).toHaveClass(sizeClass);
  });

  // The date is the UTC day the API names, so a viewer west of UTC must not
  // see November 12.
  it.each(["UTC", "America/Los_Angeles", "Pacific/Auckland"])(
    "prints the UTC day in %s",
    (zone) => {
      const restoreTimeZone = mockDefaultTimeZone(zone);
      try {
        render(<ValidatorBadge validatorSince={NOVEMBER_13_2026} />);

        expect(screen.getByRole("img", { name: LABEL })).toBeInTheDocument();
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
