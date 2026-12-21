import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import UserSettingsPrimaryWallet from "@/components/user/settings/UserSettingsPrimaryWallet";

jest.unmock("react-use");

jest.mock("framer-motion", () => ({
  motion: {
    div: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  },
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  useAnimate: () => [{ current: null }, jest.fn()],
}));

describe("UserSettingsPrimaryWallet", () => {
  const wallets = [
    { wallet: "0xa", display: "One", tdh: 10 },
    { wallet: "0xb", display: "Two", tdh: 20 },
  ];

  function setup() {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    render(
      <>
        <UserSettingsPrimaryWallet
          wallets={wallets}
          selected="0xA"
          onSelect={onSelect}
        />
        <button type="button">Outside</button>
      </>
    );
    const trigger = screen.getByRole("button", { name: "Primary wallet One" });
    return { trigger, user, onSelect };
  }

  it("shows the current wallet and restores focus after a click", async () => {
    const { user, trigger, onSelect } = setup();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    const list = screen.getByRole("list", { name: "Primary wallet" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", list.id);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: "One - 10 TDH", pressed: true })
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Two - 20 TDH", pressed: false })
    );
    expect(onSelect).toHaveBeenCalledWith("0xb");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("lets a keyboard user select a wallet or escape without changing it", async () => {
    const { user, trigger, onSelect } = setup();
    await user.tab();
    await user.keyboard("{Enter}");
    await user.tab();
    expect(screen.getByRole("button", { pressed: true })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    await user.tab();
    await user.tab();
    await user.keyboard(" ");
    expect(onSelect).toHaveBeenCalledWith("0xb");
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on click away without taking focus", async () => {
    const { user, trigger, onSelect } = setup();
    await user.click(trigger);
    const outside = screen.getByRole("button", { name: "Outside" });
    await user.click(outside);
    expect(outside).toHaveFocus();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(onSelect).not.toHaveBeenCalled();
  });
});
