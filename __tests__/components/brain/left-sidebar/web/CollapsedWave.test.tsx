import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { CollapsedWave } from "@/components/brain/left-sidebar/web/WebBrainLeftSidebarWave/subcomponents/CollapsedWave";
import { createMockMinimalWave } from "@/__tests__/utils/mockFactories";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    onMouseEnter,
    onMouseLeave,
    onClick,
    className,
    "aria-label": ariaLabel,
    "data-tooltip-id": tooltipId,
  }: any) => (
    <a
      href={href}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
      className={className}
      aria-label={ariaLabel}
      data-tooltip-id={tooltipId}
    >
      {children}
    </a>
  ),
}));

jest.mock("@/components/waves/WavePicture", () => (props: any) => (
  <img data-testid="wave-picture" alt={props.name} />
));

const baseWave = createMockMinimalWave({
  id: "1",
  name: "Chat Wave",
});

const renderCollapsedWave = (
  overrides: Partial<React.ComponentProps<typeof CollapsedWave>> = {}
) => {
  const onClick = jest.fn();

  render(
    <CollapsedWave
      formattedWaveName="Chat Wave"
      haveNewDrops={false}
      href="/waves/1"
      isActive={false}
      isDropWave={false}
      onClick={onClick}
      showTooltip={false}
      tooltipId="wave-collapsed-1"
      tooltipPlacement="right"
      wave={baseWave}
      {...overrides}
    />
  );

  return { onClick };
};

describe("CollapsedWave", () => {
  it("retains the active row fill and avatar emphasis", () => {
    renderCollapsedWave({ isActive: true });

    const link = screen.getByRole("link", { name: "Chat Wave" });
    expect(link.parentElement).toHaveClass("tw-bg-iron-700/60");
    expect(screen.getByTestId("wave-picture").parentElement).toHaveClass(
      "tw-opacity-100",
      "tw-ring-white/30"
    );
  });

  it("suppresses direct unread badges and labels on muted waves", () => {
    renderCollapsedWave({
      wave: createMockMinimalWave({
        unreadDropsCount: 3,
        isMuted: true,
      }),
    });

    const link = screen.getByRole("link", { name: "Chat Wave" });
    expect(link.querySelector(".tw-bg-primary-500")).toBeNull();
    expect(screen.queryByText("3")).not.toBeInTheDocument();
    const badge = screen.getByTestId("wave-muted-badge");
    expect(badge).toHaveClass("tw-bg-iron-800", "tw-text-iron-300");
    expect(badge.textContent).toBe("");
    expect(badge.querySelector("svg")).toBeInTheDocument();
  });

  it("forwards hover enter and leave to the wave link", () => {
    const onMouseEnter = jest.fn();
    const onMouseLeave = jest.fn();
    renderCollapsedWave({ onMouseEnter, onMouseLeave });

    const link = screen.getByRole("link");
    fireEvent.mouseEnter(link);
    fireEvent.mouseLeave(link);

    expect(onMouseEnter).toHaveBeenCalledTimes(1);
    expect(onMouseLeave).toHaveBeenCalledTimes(1);
  });

  it("exposes unread subwaves in the collapsed link name", () => {
    renderCollapsedWave({
      hasUnreadSubwaves: true,
    });

    const link = screen.getByRole("link", {
      name: "Chat Wave, has unread subwaves",
    });

    expect(link).toHaveAttribute("href", "/waves/1");
    const unreadSubwavesDot = link.querySelector(
      "[aria-hidden='true'].tw-bg-primary-400"
    );
    expect(unreadSubwavesDot).not.toBeNull();
    expect(unreadSubwavesDot).toHaveClass("tw-right-[-3px]");
    expect(unreadSubwavesDot).toHaveClass("tw-top-[-3px]");
  });

  it("keeps direct unread drops in the collapsed link name", () => {
    renderCollapsedWave({
      haveNewDrops: true,
      hasUnreadSubwaves: true,
      wave: createMockMinimalWave({
        id: "1",
        name: "Chat Wave",
        newDropsCount: {
          count: 2,
          latestDropTimestamp: 123,
          firstUnreadSerialNo: null,
        },
      }),
    });

    expect(
      screen.getByRole("link", {
        name: "Chat Wave, 2 unread drops, has unread subwaves",
      })
    ).toBeInTheDocument();
  });

  it("keeps the wave name verbatim in a singular unread announcement", () => {
    renderCollapsedWave({
      formattedWaveName: "Étude {count}",
      wave: createMockMinimalWave({
        unreadDropsCount: 1,
        newDropsCount: {
          count: 1,
          latestDropTimestamp: 123,
          firstUnreadSerialNo: null,
        },
      }),
    });

    expect(screen.getByRole("link")).toHaveAccessibleName(
      "Étude {count}, 1 unread drop"
    );
  });

  it("omits unread subwaves from the collapsed link name when there are none", () => {
    renderCollapsedWave();

    expect(
      screen.getByRole("link", {
        name: "Chat Wave",
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: /has unread subwaves/,
      })
    ).not.toBeInTheDocument();
  });
});
