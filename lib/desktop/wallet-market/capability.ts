import { MARKET_ACTIONS, type MarketAction, walletMarketHash } from "./table";

// Loaded with the table check, so late reports cost the first load nothing.
export { keepLateTransaction } from "./late";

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
