import type { Address } from "viem";
import type { SignersReport } from "./safeSigners";

/*
 * The About page's signers answer, kept in this server process's memory,
 * so visitors' browsers never read Ethereum or the gateway themselves.
 *
 * A read starts only when a request comes and ten minutes have passed
 * since the last read started, whether it succeeded or failed; that bounds
 * the load on 6529's RPC and gateway even while they fail. One read runs
 * at a time, and requests that come while it runs wait for it, so a good
 * answer is never served more than ten minutes after its read started.
 * When a read fails, the last good answer stands, marked stale.
 */

const READ_INTERVAL_MS = 10 * 60 * 1000;

interface Slot {
  readonly safe: Address;
  report: SignersReport | null;
  /** When the read that gave `report` started. */
  reportStartedAt: number;
  /** True when the latest finished read failed. */
  failed: boolean;
  /** When the latest read started. */
  startedAt: number;
  running: Promise<void> | null;
}

let slot: Slot | null = null;

interface CachedSigners {
  readonly report: SignersReport;
  /** True when the latest read failed and this is the last good answer. */
  readonly stale: boolean;
  /** Seconds until a good answer is ten minutes old; 0 when stale. */
  readonly freshForSeconds: number;
}

async function readInto(
  current: Slot,
  read: (safe: Address) => Promise<SignersReport>,
  startedAt: number
): Promise<void> {
  try {
    current.report = await read(current.safe);
    current.reportStartedAt = startedAt;
    current.failed = false;
  } catch {
    current.failed = true;
  }
}

function startRead(
  current: Slot,
  read: (safe: Address) => Promise<SignersReport>,
  now: () => number
): Promise<void> {
  current.startedAt = now();
  // `finally` runs a turn later, after `running` is stored, even when
  // `read` throws at once.
  const running = readInto(current, read, current.startedAt).finally(() => {
    current.running = null;
  });
  current.running = running;
  return running;
}

/**
 * The answer for `safe`: the last good one this process read, after
 * waiting for a read that is running or due. Null when no read has
 * succeeded for this Safe, including while the process waits out the ten
 * minutes after a failed first read.
 */
export async function cachedSignersReport(
  safe: Address,
  read: (safe: Address) => Promise<SignersReport>,
  now: () => number = Date.now
): Promise<CachedSigners | null> {
  if (slot?.safe !== safe) {
    slot = {
      safe,
      report: null,
      reportStartedAt: -Infinity,
      failed: false,
      startedAt: -Infinity,
      running: null,
    };
  }
  const current = slot;
  const due = now() - current.startedAt >= READ_INTERVAL_MS;
  const running =
    current.running ?? (due ? startRead(current, read, now) : null);
  if (running !== null) await running;
  if (current.report === null) return null;
  const freshForSeconds = current.failed
    ? 0
    : Math.max(
        0,
        Math.floor((current.reportStartedAt + READ_INTERVAL_MS - now()) / 1000)
      );
  return { report: current.report, stale: current.failed, freshForSeconds };
}
