import { TransactionType } from "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRow";
import UserPageStatsActivityWalletTableRowSecondAddress from "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRowSecondAddress";
import { USER_PAGE_TAB_IDS } from "@/components/user/layout/userTabs.config";
import { render, screen } from "@testing-library/react";

const getProfileTargetRoute = jest.fn(
  ({ handleOrWallet }: { handleOrWallet: string }) => `/p/${handleOrWallet}`
);

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: any) => <a href={href}>{children}</a>,
}));

jest.mock("@/helpers/Helpers", () => ({
  formatAddress: (a: string) => `fmt-${a}`,
  getProfileTargetRoute: (input: any) => getProfileTargetRoute(input),
}));

describe("UserPageStatsActivityWalletTableRowSecondAddress", () => {
  const baseTx = {
    from_display: "Alice",
    from_address: "0xabc",
    to_display: "Bob",
    to_address: "0xdef",
  } as any;

  it("shows from address for purchase", () => {
    render(
      <UserPageStatsActivityWalletTableRowSecondAddress
        transaction={baseTx}
        type={TransactionType.PURCHASE}
      />
    );
    expect(screen.getByText("from")).toBeInTheDocument();
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/p/0xabc");
    expect(getProfileTargetRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: USER_PAGE_TAB_IDS.COLLECTED,
      })
    );
    expect(link).toHaveTextContent("Alice");
  });

  it.each([
    [TransactionType.PURCHASE, "Alice", "から", "/p/0xabc"],
    [TransactionType.SALE, "Bob", "に", "/p/0xdef"],
  ] as const)(
    "keeps the link and Japanese direction for %s",
    (type, display, suffix, href) => {
      render(
        <UserPageStatsActivityWalletTableRowSecondAddress
          transaction={baseTx}
          type={type}
          locale="ja-JP"
        />
      );
      const link = screen.getByRole("link", { name: display });
      expect(link).toHaveAttribute("href", href);
      expect(link.parentElement).toHaveTextContent(display + " " + suffix);
    }
  );

  it("shows to address for sale", () => {
    render(
      <UserPageStatsActivityWalletTableRowSecondAddress
        transaction={baseTx}
        type={TransactionType.SALE}
      />
    );
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/p/0xdef");
    expect(link).toHaveTextContent("Bob");
  });
});
