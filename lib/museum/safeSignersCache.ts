import type { Address } from "viem";
import type { SignersReport } from "./safeSigners";

/*
 * The About page's signers answer, kept in this server process's memory,
 * so visitors' browsers never read Ethereum or the gateway themselves.
 *
 * A read starts at most once every ten minutes in each process, timed from
 * the start of the last read, whether it succeeded or failed; that bounds
 * the load on 6529's RPC and gateway even while they fail. The first
 * request waits for the first read. Once there is an answer, requests get
 * it at once, and a request that comes when a read is due starts one in
 * the background. When a read fails, the last answer stands, marked stale.
 */

const READ_INTERVAL_MS = 10 * 60 * 1000;

interface Slot {
  readonly safe: Address;
  report: SignersReport | null;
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
}

async function readInto(
  current: Slot,
  read: (safe: Address) => Promise<SignersReport>
): Promise<void> {
  try {
    current.report = await read(current.safe);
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
  const running = readInto(current, read).finally(() => {
    current.running = null;
  });
  current.running = running;
  return running;
}

/**
 * The answer for `safe`: the last one this process read, read anew when a
 * read is due. Null when no read has succeeded for this Safe, including
 * while the process waits out the interval after a failed first read.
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
      failed: false,
      startedAt: -Infinity,
      running: null,
    };
  }
  const current = slot;
  const due = now() - current.startedAt >= READ_INTERVAL_MS;
  const running =
    current.running ?? (due ? startRead(current, read, now) : null);
  if (current.report === null && running !== null) await running;
  return current.report === null
    ? null
    : { report: current.report, stale: current.failed };
}
