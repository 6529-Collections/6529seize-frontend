jest.mock("next/navigation", () => ({
  usePathname: () => "/other",
  useSearchParams: () => new URLSearchParams(),
}));

import { render, screen } from "@testing-library/react";
import UserPageStatsActivityWalletTableRow from "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRow";
jest.mock(
  "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRowIcon",
  () => () => <div data-testid="icon" />
);
jest.mock(
  "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRowMainAddress",
  () => () => <div data-testid="main" />
);
jest.mock(
  "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRowSecondAddress",
  () => () => <div data-testid="second" />
);
jest.mock(
  "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRowGas",
  () => () => <div data-testid="gas" />
);
jest.mock(
  "@/components/user/stats/activity/wallet/table/row/UserPageStatsActivityWalletTableRowRoyalties",
  () => () => <div data-testid="roy" />
);

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: any) => <a href={href}>{children}</a>,
}));

describe("UserPageStatsActivityWalletTableRow", () => {
  const profile: any = { wallets: [{ wallet: "0xabc" }] };
  const memes: any[] = [{ id: "1", name: "meme", icon: "m.png" }];
  const memeLab: any[] = [];
  const nextgens: any[] = [];

  const baseTx: any = {
    transaction_date: 1,
    from_address: "0xabc",
    to_address: "0xdef",
    contract: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
    token_id: "1",
    transaction: "0xhash",
    value: 2,
    token_count: 1,
  };

  it.each([
    ["fr-FR", "pour 0,125"],
    ["ja-JP", "0.125で"],
  ] as const)(
    "orders the price for %s without changing the value",
    (locale, price) => {
      render(
        <table>
          <tbody>
            <UserPageStatsActivityWalletTableRow
              transaction={{ ...baseTx, value: 0.125 }}
              profile={profile}
              memes={memes}
              memeLab={memeLab}
              nextgenCollections={nextgens}
              locale={locale}
            />
          </tbody>
        </table>
      );
      expect(screen.getByRole("row")).toHaveTextContent(price);
    }
  );

  it("renders sale info with value and link", () => {
    render(
      <table>
        <tbody>
          <UserPageStatsActivityWalletTableRow
            transaction={baseTx}
            profile={profile}
            memes={memes}
            memeLab={memeLab}
            nextgenCollections={nextgens}
          />
        </tbody>
      </table>
    );
    expect(screen.getByText("sold")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "meme (The Memes #1)" })
    ).toHaveAttribute("href", "/the-memes/1");
    expect(screen.getByText("2")).toBeInTheDocument();
    const etherscanLink = screen.getByRole("link", {
      name: "Go to Etherscan",
    });
    expect(etherscanLink).toHaveAttribute(
      "data-tooltip-content",
      "Go to Etherscan"
    );
    expect(etherscanLink).toHaveAttribute(
      "data-tooltip-id",
      expect.stringContaining(baseTx.token_id)
    );
  });
});
