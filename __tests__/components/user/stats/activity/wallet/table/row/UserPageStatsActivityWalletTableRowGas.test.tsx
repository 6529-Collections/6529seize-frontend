import UserPageStatsActivityWalletTableRowGas from "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRowGas";
import { loadLocaleMessages } from "@/i18n/messages";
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
      data-testid="react-tooltip"
      data-tooltip-id={id}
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

describe("UserPageStatsActivityWalletTableRowGas", () => {
  it("keeps five gas decimals, full Gwei precision and two price decimals in the selected locale", () => {
    render(
      <UserPageStatsActivityWalletTableRowGas
        locale="de-DE"
        gas={1.234567}
        gasGwei={12345.1234567}
        gasPriceGwei={1234.568}
      />
    );
    expect(screen.getByText("1,23457")).toBeInTheDocument();
    expect(screen.getByText("12.345,1234567")).toBeInTheDocument();
    expect(screen.getByText("1.234,57")).toBeInTheDocument();
  });

  it("mirrors the gas breakdown and names the Arabic trigger", async () => {
    await loadLocaleMessages("ar");
    render(
      <UserPageStatsActivityWalletTableRowGas
        locale="ar"
        gas={1}
        gasGwei={123}
        gasPriceGwei={45}
      />
    );
    const button = screen.getByRole("button", { name: "معلومات الغاز" });
    const tooltip = screen.getByRole("tooltip");
    expect(button).toHaveAttribute("aria-describedby", tooltip.id);
    expect(tooltip).toHaveAttribute("data-place", "right");
    expect(tooltip).toHaveAttribute("data-escape", "true");
    expect(tooltip).toHaveClass("tw-text-start");
    expect(screen.getByText("الغاز").closest("dl")).toHaveAttribute(
      "dir",
      "rtl"
    );
    const values = screen.getAllByRole("definition");
    expect(values).toHaveLength(3);
    for (const value of values) expect(value).toHaveClass("tw-text-end");
  });

  it("keeps a dash for amounts rounded to zero", () => {
    render(
      <UserPageStatsActivityWalletTableRowGas
        locale="fr-FR"
        gas={0.000001}
        gasGwei={0}
        gasPriceGwei={0.001}
      />
    );
    expect(screen.getAllByText("-")).toHaveLength(3);
  });

  it("shows gas information with the shared tooltip style", () => {
    render(
      <UserPageStatsActivityWalletTableRowGas
        gas={1.23456}
        gasGwei={123}
        gasPriceGwei={45.67}
      />
    );

    const trigger = screen.getByRole("button", { name: "Gas Information" });
    const tooltip = screen.getByTestId("react-tooltip");

    expect(trigger).toHaveAttribute(
      "data-tooltip-id",
      tooltip.getAttribute("data-tooltip-id")
    );
    expect(tooltip).toHaveAttribute("data-place", "left");
    expect(tooltip).toHaveAttribute("data-tooltip-background", "#37373E");
    expect(tooltip).toHaveAttribute("data-tooltip-padding", "6px 10px");
    expect(tooltip).toHaveTextContent("Gas");
    expect(tooltip).toHaveTextContent("1.23456");
    expect(tooltip).toHaveTextContent("123");
    expect(tooltip).toHaveTextContent("45.67");
  });
});
