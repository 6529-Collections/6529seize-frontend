import { createCidFetcher, type CidFetcher } from "@/lib/museum/onchain/ipfs";
import { buildOnchainMuseum } from "@/lib/museum/onchain/museum";
import { readBrowserRegistrySnapshot } from "@/lib/museum/onchain/browserClient";

/**
 * Verification of the whole Museum in the visitor's browser, with the same
 * code the server runs: read every subject from the registry on Sepolia,
 * fetch each payload by the CID its version names, check its bytes against
 * the digest the chain records, then check the texts the documents name.
 */

export type VerifyProgress =
  | { readonly phase: "registry" }
  | { readonly phase: "records"; readonly done: number; readonly total: number }
  | { readonly phase: "texts"; readonly total: number };

export interface VerifyResult {
  readonly verified: number;
  readonly total: number;
  readonly blockNumber: number;
  readonly elapsedMs: number;
}

interface VerifyOptions {
  readonly signal: AbortSignal;
  readonly onProgress: (progress: VerifyProgress) => void;
  /** The media resolver asked first for each CID. */
  readonly resolverEndpoint?: string;
  /** Injected in tests. */
  readonly readRegistry?: typeof readBrowserRegistrySnapshot;
  readonly build?: typeof buildOnchainMuseum;
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => number;
}

function abortError(): DOMException {
  return new DOMException("Verification stopped", "AbortError");
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw abortError();
}

/** Settles with `promise`, or rejects as soon as `signal` aborts. */
async function untilAborted<T>(
  promise: Promise<T>,
  signal: AbortSignal
): Promise<T> {
  // The work may still settle after a stop; nothing waits for it then.
  promise.catch(() => undefined);
  throwIfAborted(signal);
  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(abortError());
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([promise, aborted]);
  } finally {
    if (onAbort !== undefined) signal.removeEventListener("abort", onAbort);
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function withSignal(
  fetchImpl: typeof fetch,
  signal: AbortSignal
): typeof fetch {
  return (input, init) =>
    fetchImpl(input, {
      ...init,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal:
        init?.signal === undefined || init.signal === null
          ? signal
          : AbortSignal.any([init.signal, signal]),
    });
}

export async function verifyInBrowser(
  options: VerifyOptions
): Promise<VerifyResult> {
  const {
    signal,
    onProgress,
    resolverEndpoint,
    readRegistry = readBrowserRegistrySnapshot,
    build = buildOnchainMuseum,
    fetchImpl = (input, init) => fetch(input, init),
    now = () => performance.now(),
  } = options;
  const startedAt = now();
  onProgress({ phase: "registry" });
  const registry = await untilAborted(readRegistry(), signal);

  const total = registry.subjects.length;
  const payloads = new Set(
    registry.subjects
      .filter(
        (subject) => !subject.version.deleted && subject.version.cid !== "0x"
      )
      .map((subject) => subject.version.cid.toLowerCase())
  );
  // Subjects with no payload to fetch are settled by the registry read.
  let done = total - payloads.size;
  const settled = new Set<string>();
  onProgress({ phase: "records", done, total });

  const network = createCidFetcher(
    resolverEndpoint,
    withSignal(fetchImpl, signal)
  );
  const fetchCid: CidFetcher = async (cid, accept) => {
    throwIfAborted(signal);
    const fetched = await network(cid, accept);
    throwIfAborted(signal);
    const key = cid.toLowerCase();
    if (payloads.has(key) && !settled.has(key)) {
      settled.add(key);
      done += 1;
      onProgress(
        done >= total
          ? { phase: "texts", total }
          : { phase: "records", done, total }
      );
    }
    return fetched;
  };

  const snapshot = await untilAborted(
    build(registry, fetchCid, Date.now(), "chain"),
    signal
  );
  return {
    verified: snapshot.counts.verified,
    total: snapshot.records.length,
    blockNumber: registry.blockNumber,
    elapsedMs: now() - startedAt,
  };
}
