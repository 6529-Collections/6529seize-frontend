import MarketDepthAboutPrices from "@/components/nft-market-depth/MarketDepthAboutPrices";
import {
  ApiMarketDepthStatusEnum,
  type ApiMarketDepth,
} from "@/generated/models/ApiMarketDepth";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { render, screen } from "@testing-library/react";

function depth(count: number): ApiMarketDepth {
  return {
    contract: "0x1",
    token_id: "7",
    status: ApiMarketDepthStatusEnum.Fresh,
    as_of: null,
    snapshots: [],
    books: [],
    orders: [],
    order_count: count,
    next: null,
    criteria_order_count: count,
    notes: [],
  };
}

it.each([
  ["en-US", "12345"],
  ["de-DE", "12.345"],
] as const)(
  "formats the criteria order count in %s while keeping the single and empty states",
  async (locale, count) => {
    await loadLocaleMessages(locale);
    const summary = t(locale, "marketDepth.criteriaSummary", { count });
    const single = t(locale, "marketDepth.criteriaSummary.single");
    const { rerender } = render(
      <MarketDepthAboutPrices locale={locale} data={depth(12345)} />
    );
    expect(screen.getByText(summary)).toBeInTheDocument();
    rerender(<MarketDepthAboutPrices locale={locale} data={depth(1)} />);
    expect(screen.getByText(single)).toBeInTheDocument();
    rerender(<MarketDepthAboutPrices locale={locale} data={depth(0)} />);
    expect(screen.queryByText(single)).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        t(locale, "marketDepth.criteriaSummary", { count: "0" })
      )
    ).not.toBeInTheDocument();
  }
);
