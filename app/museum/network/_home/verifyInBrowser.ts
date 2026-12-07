import type { Hex } from "viem";
import { createCidFetcher, type CidFetcher } from "@/lib/museum/onchain/ipfs";
import {
  buildOnchainMuseum,
  type OnchainDeclaration,
  type OnchainMuseumRecord,
} from "@/lib/museum/onchain/museum";
import { readBrowserRegistrySnapshot } from "@/lib/museum/onchain/browserClient";
import {
  RegistryTrustError,
  type RegistryTrustFailure,
} from "@/lib/museum/onchain/registry";

/**
 * Verification of the whole Museum in the visitor's browser, with the same
 * code the server runs: read every subject from the registry on the network
 * `ONCHAIN_MUSEUM_NETWORK` names, refuse a contract whose code, interfaces or
 * owner differ from the registry the Museum names, fetch each payload by the
 * CID its version names, check its bytes against the digest the chain
 * records, then check the texts the documents name. A registry without one
 * declaration that verifies leaves no record verified, and the result gives
 * the declaration's state.
 */

export type VerifyProgress =
  | { readonly phase: "registry" }
  | { readonly phase: "records"; readonly done: number; readonly total: number }
  | { readonly phase: "texts"; readonly total: number };

/** Why a record did not verify, grouped for the visitor. */
export type VerifyFailureReason =
  | "unavailable"
  | "digest"
  | "cidMismatch"
  | "cidUnchecked"
  | "arweave"
  | "unsupported"
  | "record"
  | "declaration"
  | "textMismatch"
  | "textUnchecked";

export interface VerifyFailure {
  readonly subjectId: Hex;
  /** The record's label, as the server's list of unverified records gives it. */
  readonly label: string;
  readonly reason: VerifyFailureReason;
}

export interface VerifyResult {
  /**
   * The registry declaration's state. Any state but `verified` leaves no
   * record verified.
   */
  readonly declaration: OnchainDeclaration["state"];
  readonly verified: number;
  /** Records with a live version: a subject its owner deleted is not counted. */
  readonly total: number;
  /** Every live record that did not verify, in registry order. */
  readonly failed: readonly VerifyFailure[];
  readonly blockNumber: number;
  readonly elapsedMs: number;
}

/** The reason a record did not verify, from the state and check the build gave it. */
export function failureReason(
  record: Pick<OnchainMuseumRecord, "state" | "check">
): VerifyFailureReason {
  const { state, check } = record;
  if (check === "declaration") return "declaration";
  if (check === "text_mismatch") return "textMismatch";
  if (check?.startsWith("text_")) return "textUnchecked";
  if (check === "cid_mismatch") return "cidMismatch";
  if (check === "cid_unchecked") return "cidUnchecked";
  if (check === "arweave_only") return "arweave";
  if (state === "unavailable") return "unavailable";
  if (state === "unsupported") return "unsupported";
  if (state === "nonconforming") return "record";
  return "digest";
}

/** The failed pin when `error` says the contract is not the registry the Museum names. */
export function registryTrustFailureOf(
  error: unknown
): RegistryTrustFailure | null {
  return error instanceof RegistryTrustError ? error.failure : null;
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
  // The signal stops the registry's RPC requests as well as the wait for them.
  const registry = await untilAborted(readRegistry(signal), signal);

  // A subject whose owner deleted every version has nothing left to check.
  const live = registry.subjects.filter((subject) => !subject.version.deleted);
  const total = live.length;
  const payloads = new Set(
    live
      .filter((subject) => subject.version.cid !== "0x")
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
  const checked = snapshot.records.filter(
    (record) => record.state !== "deleted"
  );
  return {
    declaration: snapshot.declaration.state,
    verified: snapshot.counts.verified,
    total: checked.length,
    failed: checked
      .filter((record) => record.state !== "verified")
      .map((record) => ({
        subjectId: record.subjectId,
        label: record.label,
        reason: failureReason(record),
      })),
    blockNumber: registry.blockNumber,
    elapsedMs: now() - startedAt,
  };
}
