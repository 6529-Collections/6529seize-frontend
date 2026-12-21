import CompoundCard from "@/components/waves/compound/CompoundCard";
import type { CompoundMarketV3Response } from "@/components/waves/compound/types";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber, formatPercent } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
}));

jest.mock("@/components/waves/OpenGraphPreview", () => ({
  LinkPreviewCardLayout: ({ children }: { readonly children: ReactNode }) =>
    children,
}));

const marketUrl = "https://app.compound.finance/markets?market=ETH";
const etherscan = "https://etherscan.io/address/0x1234";
const symbol = "USDC-{symbol}";

const market: CompoundMarketV3Response = {
  type: "compound.market",
  version: "v3",
  chainId: 1,
  market: {
    comet: "0x1234",
    base: { address: "0x5678", symbol, decimals: 6 },
    collaterals: [
      {
        address: "0x9012",
        symbol: "LST",
        decimals: 18,
        collateralFactor: "0.805",
      },
    ],
  },
  metrics: {
    supplyApy: "0.0475",
    borrowApy: "0.05",
    utilization: "0.7",
    totalSupplyBase: "12345.125",
    totalBorrowBase: "12.5",
  },
  links: { marketUrl, etherscan },
};

it("keeps symbols and links when the locale changes", async () => {
  const user = userEvent.setup();
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  const card = <CompoundCard href={marketUrl} response={market} />;
  const { rerender } = render(card);
  expect(screen.getByText("Total Supply (" + symbol + ")")).toBeInTheDocument();
  expect(screen.getByText("4.75%")).toBeInTheDocument();

  const locale = "de-DE";
  jest.mocked(useBrowserLocale).mockReturnValue(locale);
  rerender(<CompoundCard href={marketUrl} response={market} />);
  const total = t(locale, "compoundActions.totalSupply", { symbol });
  expect(total).not.toBe(t("en-US", "compoundActions.totalSupply", { symbol }));
  expect(screen.getByText(total)).toBeInTheDocument();
  expect(screen.getByText("12.345,125")).toBeInTheDocument();
  const rate = screen.getByText(t(locale, "compoundActions.supplyApy"));
  expect(rate.tagName).toBe("DT");
  expect(rate.nextElementSibling?.textContent).toBe(
    formatPercent(locale, 0.0475, 2)
  );

  for (const [action, href] of [
    [t(locale, "compoundActions.viewOnCompound"), marketUrl],
    [t(locale, "desktopWalletRequest.explorer"), etherscan],
  ] as const) {
    const link = screen.getByRole("link", {
      name: t(locale, "waves.linkPreview.google.newTab", { action }),
    });
    expect(link).toHaveTextContent(action);
    expect(link).toHaveAttribute("href", href);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await user.tab();
    expect(link).toHaveFocus();
  }
});

it("preserves V2 tokens and missing or nonnumeric metrics", () => {
  const locale = "es-ES";
  jest.mocked(useBrowserLocale).mockReturnValue(locale);
  render(
    <CompoundCard
      href={marketUrl}
      response={{
        type: "compound.market",
        version: "v2",
        chainId: 1,
        market: {
          cToken: "0x1234",
          symbol: "cUSDC",
          underlying: market.market.base,
        },
        metrics: {
          supplyApy: "not available",
          borrowApy: "0.036",
          utilization: "0.7",
          tvlUnderlying: "123",
          collateralFactor: "0.8",
          reserveFactor: "0.1",
          exchangeRate: "0.056789",
        },
        links: { marketUrl },
      }}
    />
  );
  expect(
    screen.getByText(t(locale, "compoundActions.tvl", { symbol }))
  ).toBeInTheDocument();
  expect(screen.getByText("not available")).toBeInTheDocument();
  expect(screen.getByText("-")).toBeInTheDocument();
  expect(screen.getAllByRole("link")).toHaveLength(1);
});

it("keeps the account data and localizes position and reward labels", () => {
  const locale = "es-ES";
  jest.mocked(useBrowserLocale).mockReturnValue(locale);
  render(
    <CompoundCard
      href={etherscan}
      response={{
        type: "compound.account",
        chainId: 1,
        address: "0x1234",
        positions: {
          v2: [
            {
              cToken: "0x5678",
              symbol,
              supplyUnderlying: "1.25",
              borrowUnderlying: "0",
              supplyApy: "0.05",
              borrowApy: "0.02",
              collateralFactor: "0.8",
            },
          ],
          v3: [],
        },
        risk: { healthLabel: "risk-42" },
        rewards: { v2CompAccrued: "2.125" },
      }}
    />
  );
  expect(screen.getByText("risk-42")).toBeInTheDocument();
  expect(
    screen.getByText(t(locale, "compoundActions.supplied"))
  ).toBeInTheDocument();
  expect(screen.getByText("1,25 " + symbol)).toBeInTheDocument();
  expect(
    screen.getByText(
      t(locale, "compoundActions.accrued", {
        amount: formatNumber(locale, 2.125),
      })
    )
  ).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

it.each(["pending", "success", "reverted"] as const)(
  "translates the %s status and keeps the original transaction fields",
  (status) => {
    const locale = "es-ES";
    jest.mocked(useBrowserLocale).mockReturnValue(locale);
    render(
      <CompoundCard
        href={etherscan}
        response={{
          type: "compound.tx",
          chainId: 1,
          hash: "0xabcd",
          status,
          blockNumber: 123456,
          summary: { action: "supplyTo", token: symbol },
        }}
      />
    );
    expect(
      screen.getByText(t(locale, `compoundActions.${status}`))
    ).toBeInTheDocument();
    expect(screen.getByText("123456")).toBeInTheDocument();
    expect(screen.getByText("supplyTo")).toBeInTheDocument();
    expect(screen.getByText(symbol)).toBeInTheDocument();
  }
);
