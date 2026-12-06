import type { Address } from "viem";
import type { SignersReport } from "./safeSigners";

/*
 * The About page's signers answer, read on the server at most once every
 * ten minutes, so visitors' browsers never read Ethereum or the gateway
 * themselves. When a read fails, the last good answer stands.
 */

const TTL_MS = 10 * 60 * 1000;

interface Entry {
  readonly safe: Address;
  readonly report: SignersReport;
  readonly readAt: number;
}

interface Inflight {
  readonly safe: Address;
  readonly promise: Promise<SignersReport>;
}

let entry: Entry | null = null;
let inflight: Inflight | null = null;

export interface CachedSigners {
  readonly report: SignersReport;
  /** True when the latest read failed and this is the last good answer. */
  readonly stale: boolean;
}

function startRead(
  safe: Address,
  read: (safe: Address) => Promise<SignersReport>,
  now: () => number
): Promise<SignersReport> {
  const promise = read(safe).then((report) => {
    entry = { safe, report, readAt: now() };
    return report;
  });
  const current: Inflight = { safe, promise };
  inflight = current;
  promise
    .catch(() => undefined)
    .finally(() => {
      if (inflight === current) inflight = null;
    });
  return promise;
}

/**
 * The cached answer for `safe`, read anew when it is older than ten
 * minutes. One read runs at a time; callers meanwhile share it. Null when
 * no read has ever succeeded for this Safe.
 */
export async function cachedSignersReport(
  safe: Address,
  read: (safe: Address) => Promise<SignersReport>,
  now: () => number = Date.now
): Promise<CachedSigners | null> {
  const known = entry?.safe === safe ? entry : null;
  if (known !== null && now() - known.readAt < TTL_MS) {
    return { report: known.report, stale: false };
  }
  const running =
    inflight?.safe === safe ? inflight.promise : startRead(safe, read, now);
  try {
    return { report: await running, stale: false };
  } catch {
    return known === null ? null : { report: known.report, stale: true };
  }
}
