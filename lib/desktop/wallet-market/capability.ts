import { getDesktopWallet } from "@/helpers/desktop-shell";
import { watchLateReports } from "./late";
import { MARKET_ACTIONS, type MarketAction, walletMarketHash } from "./table";
import { setDesktopTradeActions } from "./trades";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The trades the shell forwards with exactly this website's market table:
 * `capabilities()` (version 1) lists `eth_sendTransaction` and reports
 * `marketOrders` equal to the SHA-256 of this website's canonical table.
 * Otherwise none, and trades continue in the browser. Loaded on demand, so
 * the table stays out of every page's first load.
 */
export function walletBridgeMarketActions(
  value: unknown
): readonly MarketAction[] {
  if (
    !isRecord(value) ||
    value["version"] !== 1 ||
    !Array.isArray(value["methods"]) ||
    !(value["methods"] as readonly unknown[]).includes("eth_sendTransaction") ||
    value["marketOrders"] !== walletMarketHash()
  ) {
    return [];
  }
  return MARKET_ACTIONS;
}

let loading: Promise<void> | null = null;

/**
 * Reads this 6529 Desktop's capabilities once and sets the trades it
 * forwards (`trades.ts`), and starts keeping its late transaction reports.
 * Loaded only inside 6529 Desktop: by the forwarding precheck when the
 * connector installs, and by a trade sheet for a browser-wallet identity.
 * A read that fails is tried again on the next call.
 */
export function loadDesktopTrades(): Promise<void> {
  loading ??= (async () => {
    watchLateReports();
    const capabilities = await getDesktopWallet()?.capabilities();
    setDesktopTradeActions(walletBridgeMarketActions(capabilities));
  })().catch(() => {
    loading = null;
  });
  return loading;
}

/** @api Forgets the read between tests. */
export function __resetDesktopTradesForTests(): void {
  loading = null;
  setDesktopTradeActions([]);
}
