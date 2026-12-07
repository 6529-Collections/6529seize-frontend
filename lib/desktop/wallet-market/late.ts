/**
 * Where transactions 6529 Desktop reports as sent after their request ended
 * are kept for a day (at most 16), for the market.
 */
export const DESKTOP_LATE_TRANSACTIONS_KEY = "6529-desktop-late-transactions";

const KEEP_FOR_MS = 24 * 60 * 60 * 1000;
const KEEP_AT_MOST = 16;

/** The kept list (empty when missing or unreadable, so it starts again). */
function readKept(): unknown[] {
  try {
    const kept: unknown = JSON.parse(
      localStorage.getItem(DESKTOP_LATE_TRANSACTIONS_KEY) ?? "[]"
    );
    return Array.isArray(kept) ? (kept as unknown[]) : [];
  } catch {
    return [];
  }
}

/**
 * Keeps a late transaction so a trade sheet opened later still sees it.
 * The desktop wallet module reaches it through `capability.ts`, which it
 * loads only inside 6529 Desktop, so it stays out of the first page load.
 */
export function keepLateTransaction(
  sent: { readonly hash: string; readonly chainId: number },
  now: number = Date.now()
): void {
  try {
    const recent = readKept()
      .filter((item) => {
        const at =
          typeof item === "object" && item !== null
            ? (item as Record<string, unknown>)["at"]
            : undefined;
        return typeof at === "number" && now - at < KEEP_FOR_MS;
      })
      .slice(-(KEEP_AT_MOST - 1));
    localStorage.setItem(
      DESKTOP_LATE_TRANSACTIONS_KEY,
      JSON.stringify([...recent, { ...sent, at: now }])
    );
  } catch {
    // Storage unavailable: the window event still reaches an open trade.
  }
}
