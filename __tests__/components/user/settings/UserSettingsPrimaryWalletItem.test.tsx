import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UserSettingsPrimaryWalletItem from "@/components/user/settings/UserSettingsPrimaryWalletItem";
import type { ApiWallet } from "@/generated/models/ApiWallet";

const wallet: ApiWallet = {
  wallet: "0xabc",
  display: "0xabc",
  tdh: 10,
};

describe("UserSettingsPrimaryWalletItem", () => {
  it.each(["en-US", "en-GB", "fr-FR", "es-ES", "de-DE"] as const)(
    "names the wallet with its localized TDH in %s",
    (locale) => {
      render(
        <UserSettingsPrimaryWalletItem
          locale={locale}
          wallet={{ ...wallet, tdh: 12345.9 }}
          selected={wallet.wallet}
          onSelect={jest.fn()}
        />
      );
      const count = new Intl.NumberFormat(locale).format(12345);
      expect(screen.getByRole("button", { pressed: true })).toHaveTextContent(
        `0xabc - ${count.replace(/\s/g, " ")} TDH`
      );
    }
  );

  it("displays check icon when selected and handles click", async () => {
    const onSelect = jest.fn();
    const { rerender } = render(
      <UserSettingsPrimaryWalletItem
        locale="en-US"
        wallet={wallet}
        selected="0xabc"
        onSelect={onSelect}
      />
    );
    const item = screen.getByRole("button", {
      name: "0xabc - 10 TDH",
      pressed: true,
    });
    expect(item.querySelector("svg")).toBeInTheDocument();

    await userEvent.click(item);
    expect(onSelect).toHaveBeenCalledWith("0xabc");

    rerender(
      <UserSettingsPrimaryWalletItem
        locale="en-US"
        wallet={wallet}
        selected="0xdef"
        onSelect={onSelect}
      />
    );
    expect(
      screen.getByRole("button", { pressed: false }).querySelector("svg")
    ).toBeNull();
  });
});
