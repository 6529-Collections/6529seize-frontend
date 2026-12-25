import { loadLocaleMessages } from "@/i18n/messages";
import UserPageStatsActivityWalletTableRowRoyalties from "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRowRoyalties";
import { render, screen } from "@testing-library/react";
import type { CSSProperties, ReactNode } from "react";

jest.mock("react-tooltip", () => ({
  Tooltip: ({
    children,
    className,
    globalCloseEvents,
    id,
    place,
    style,
  }: {
    children: ReactNode;
    className: string;
    globalCloseEvents: { escape: boolean };
    id: string;
    place: string;
    style: CSSProperties;
  }) => (
    <div
      data-testid={`tooltip-${id}`}
      id={id}
      role="tooltip"
      className={className}
      data-escape={globalCloseEvents.escape}
      data-place={place}
      data-tooltip-background={style.background}
      data-tooltip-padding={style.padding}
    >
      {children}
    </div>
  ),
}));

describe("UserPageStatsActivityWalletTableRowRoyalties", () => {
  it("returns null when no royalties", () => {
    const { container } = render(
      <UserPageStatsActivityWalletTableRowRoyalties
        royalties={0}
        transactionValue={1}
      />
    );

    expect(container.firstChild).toBeNull();
  });

  it("shows the smile icon and shared tooltip below the threshold", () => {
    render(
      <UserPageStatsActivityWalletTableRowRoyalties
        royalties={0.05}
        transactionValue={1}
      />
    );

    const tooltip = screen.getByTestId(/tooltip-.*royalties-information/);

    const button = screen.getByRole("button", {
      name: "Royalties information",
    });
    expect(button).toHaveAttribute("aria-describedby", tooltip.id);
    expect(screen.getByAltText("")).toHaveAttribute("src", "/pepe-smile.png");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(tooltip).toHaveAttribute("data-place", "left");
    expect(tooltip).toHaveAttribute("data-escape", "true");
    expect(tooltip).toHaveTextContent("Royalties:");
    expect(tooltip).toHaveAttribute("data-tooltip-background", "#37373E");
    expect(tooltip).toHaveAttribute("data-tooltip-padding", "6px 10px");
  });

  it("names the Arabic action and keeps the high royalty icon decorative", async () => {
    await loadLocaleMessages("ar");
    render(
      <UserPageStatsActivityWalletTableRowRoyalties
        locale="ar"
        royalties={0.1}
        transactionValue={1}
      />
    );

    const button = screen.getByRole("button", { name: "معلومات الإتاوات" });
    const tooltip = screen.getByRole("tooltip");
    expect(button).toHaveAttribute("aria-describedby", tooltip.id);
    expect(screen.getByAltText("")).toHaveAttribute(
      "src",
      "/pepe-xglasses.png"
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(tooltip).toHaveAttribute("data-place", "right");
    expect(tooltip).toHaveAttribute("data-escape", "true");
    expect(tooltip).toHaveClass("tw-text-start");
  });
});

it("localizes precision-limited royalties and percentages", async () => {
  await loadLocaleMessages("de-DE");
  render(
    <UserPageStatsActivityWalletTableRowRoyalties
      locale="de-DE"
      royalties={0.0123456789}
      transactionValue={1}
    />
  );
  const tooltip = screen.getByTestId(/tooltip-.*royalties-information/);
  expect(tooltip).toHaveTextContent("0,0123457");
  expect(tooltip).toHaveTextContent("1,23");
});
