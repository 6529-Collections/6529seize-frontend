import { getDesktopWallet } from "@/helpers/desktop-shell";
import {
  readTabDurable,
  writeTabDurable,
} from "@/lib/storage/tab-durable-storage";

/**
 * Where transactions 6529 Desktop reports as sent after their request ended
 * are kept for a day (at most 16), for the market; mirrored in the tab
 * (`tab-durable-storage`), so "Clear Storage & Reload" keeps them.
 */
export const DESKTOP_LATE_TRANSACTIONS_KEY = "6529-desktop-late-transactions";

/**
 * The window event sent once a late report is kept (`detail`:
 * `{ hash, chainId }`), for open trade sheets.
 */
export const DESKTOP_LATE_TRANSACTION_EVENT = "desktop-late-transaction";

const KEEP_FOR_MS = 24 * 60 * 60 * 1000;
const KEEP_AT_MOST = 16;
const TRANSACTION_HASH = /^0x[0-9a-fA-F]{64}$/;
/** Chains transactions are forwarded on (Ethereum, Sepolia). */
const TRANSACTION_CHAINS = new Set([1, 11_155_111]);

interface LateReport {
  readonly hash: string;
  readonly chainId: number;
}

/**
 * The kept list (empty when missing or unreadable, so it starts again).
 * Entries leave only by age or size, so the read adopts the newest copy.
 */
function readKept(): unknown[] {
  try {
    const kept: unknown = JSON.parse(
      readTabDurable(DESKTOP_LATE_TRANSACTIONS_KEY, { adopt: true }) ?? "[]"
    );
    return Array.isArray(kept) ? (kept as unknown[]) : [];
  } catch {
    return [];
  }
}

/** Keeps a late transaction so a trade sheet opened later still sees it. */
export function keepLateTransaction(
  sent: LateReport,
  now: number = Date.now()
): void {
  const recent = readKept()
    .filter((item) => {
      if (typeof item !== "object" || item === null) return false;
      const { at, hash } = item as Record<string, unknown>;
      // One entry per hash: the host may report the same one twice.
      return typeof at === "number" && now - at < KEEP_FOR_MS && hash !== sent.hash;
    })
    .slice(-(KEEP_AT_MOST - 1));
  // Without storage the window event still reaches an open trade.
  writeTabDurable(
    DESKTOP_LATE_TRANSACTIONS_KEY,
    JSON.stringify([...recent, { ...sent, at: now }])
  );
}

/** A late report from the shell: the hash it reports and its chain, or null. */
function readLateReport(value: unknown): LateReport | null {
  if (typeof value !== "object" || value === null) return null;
  const report = value as Record<string, unknown>;
  const { chainId } = report;
  const hash = report["ok"] === true ? report["value"] : report["transactionHash"];
  if (typeof hash !== "string" || !TRANSACTION_HASH.test(hash)) return null;
  if (typeof chainId !== "number" || !TRANSACTION_CHAINS.has(chainId)) {
    return null;
  }
  return { hash: hash.toLowerCase(), chainId };
}

let stopWatching: (() => void) | null = null;

/**
 * Keeps every late report 6529 Desktop sends from now on, and passes it to
 * open trade sheets. The shell's late channel takes several listeners; the
 * desktop wallet module keeps its own, which shows the app's notice. Runs
 * once; loaded only inside 6529 Desktop (with the forwarding precheck when
 * the connector installs, and with a trade sheet).
 */
export function watchLateReports(): void {
  if (stopWatching) return;
  const bridge = getDesktopWallet();
  if (!bridge?.onLateTransaction) return;
  stopWatching = bridge.onLateTransaction((value) => {
    const sent = readLateReport(value);
    if (!sent) return;
    keepLateTransaction(sent);
    globalThis.dispatchEvent(
      new CustomEvent(DESKTOP_LATE_TRANSACTION_EVENT, { detail: sent })
    );
  });
}

/** @api Stops watching between tests. */
export function __resetLateReportsForTests(): void {
  stopWatching?.();
  stopWatching = null;
}
