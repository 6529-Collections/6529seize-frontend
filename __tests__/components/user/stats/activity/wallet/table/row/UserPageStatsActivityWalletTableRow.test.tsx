jest.mock("next/navigation", () => ({
  usePathname: () => "/other",
  useSearchParams: () => new URLSearchParams(),
}));

import { render, screen } from "@testing-library/react";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { loadLocaleMessages } from "@/i18n/messages";
import { NULL_ADDRESS } from "@/constants/constants";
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
    ["en-US", "x1234"],
    ["de-DE", "x1.234"],
  ] as const)("formats wallet token quantities in %s", (locale, expected) => {
    render(
      <table>
        <tbody>
          <UserPageStatsActivityWalletTableRow
            transaction={{ ...baseTx, token_count: 1234 }}
            profile={profile}
            memes={memes}
            memeLab={memeLab}
            nextgenCollections={nextgens}
            locale={locale}
          />
        </tbody>
      </table>
    );
    expect(screen.getByText(expected)).toBeInTheDocument();
  });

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

  it.each([
    ["0xabc", "0xabc", "0xdef", 2, "a vendu", true, true],
    ["0xdef", "0xabc", "0xdef", 2, "a acheté", true, true],
    ["0xabc", "0xabc", "0xdef", 0, "a transféré", true, false],
    ["0xdef", "0xabc", "0xdef", 0, "a reçu", true, false],
    ["0xdef", NULL_ADDRESS, "0xdef", 0, "par airdrop", false, false],
    [NULL_ADDRESS, NULL_ADDRESS, "0xdef", 0, "a envoyé", true, false],
    ["0xdef", NULL_ADDRESS, "0xdef", 2, "a minté", false, true],
    [NULL_ADDRESS, NULL_ADDRESS, "0xdef", 2, "a minté", true, true],
    ["0xabc", "0xabc", NULL_ADDRESS, 2, "a brûlé", false, false],
    [NULL_ADDRESS, "0xabc", NULL_ADDRESS, 2, "pour destruction", true, false],
  ] as const)(
    "preserves the wallet event for %s, %s to %s, value %i",
    (wallet, from, to, value, action, hasCounterparty, hasPrice) => {
      const transaction = Object.freeze({
        ...baseTx,
        from_address: from,
        to_address: to,
        value,
      });
      render(
        <table>
          <tbody>
            <UserPageStatsActivityWalletTableRow
              transaction={transaction}
              profile={{ ...profile, wallets: [{ wallet }] }}
              memes={memes}
              memeLab={memeLab}
              nextgenCollections={nextgens}
              locale="fr-FR"
            />
          </tbody>
        </table>
      );
      expect(screen.getByRole("row")).toHaveTextContent(action);
      expect(screen.getAllByTestId("main")).toHaveLength(1);
      expect(screen.queryAllByTestId("second")).toHaveLength(
        hasCounterparty ? 1 : 0
      );
      expect(screen.queryAllByText("2")).toHaveLength(hasPrice ? 1 : 0);
      expect(
        screen.getByRole("link", { name: "meme (The Memes #1)" })
      ).toHaveAttribute("href", "/the-memes/1");
      expect(
        screen.getByRole("link", { name: "Aller sur Etherscan" })
      ).toHaveAttribute("href", "https://etherscan.io/tx/0xhash");
    }
  );

  it("mirrors the controls and keeps the price unit and local time accessible", async () => {
    await loadLocaleMessages("ar");
    render(
      <RouteLanguageContext.Provider value="ar">
        <table>
          <tbody>
            <UserPageStatsActivityWalletTableRow
              transaction={baseTx}
              profile={profile}
              memes={memes}
              memeLab={memeLab}
              nextgenCollections={nextgens}
              locale="ar"
            />
          </tbody>
        </table>
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByRole("row")).toHaveAttribute("dir", "rtl");
    const cells = screen.getAllByRole("cell");
    expect(cells[1]).toHaveClass("tw-text-end");
    expect(cells[2]).toHaveClass("tw-text-end");
    expect(screen.getByRole("img", { name: "ETH" })).toBeInTheDocument();
    expect(screen.getByRole("time")).toHaveAttribute(
      "title",
      new Date(baseTx.transaction_date).toLocaleString("ar")
    );
    expect(
      screen.getByRole("link", { name: "الانتقال إلى Etherscan" })
    ).toHaveAttribute("href", "https://etherscan.io/tx/0xhash");
  });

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
