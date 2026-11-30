/**
 * @jest-environment node
 */
import type { Hex } from "viem";
import {
  isAbortError,
  verifyInBrowser,
  type VerifyProgress,
} from "@/app/museum/network/_home/verifyInBrowser";
import type { CidFetcher } from "@/lib/museum/onchain/ipfs";
import type { buildOnchainMuseum } from "@/lib/museum/onchain/museum";
import type {
  readRegistrySnapshot,
  RegistrySnapshot,
} from "@/lib/museum/onchain/registry";

type Build = typeof buildOnchainMuseum;
type Read = typeof readRegistrySnapshot;

function cid(index: number): Hex {
  return `0x01551220${index.toString(16).padStart(64, "0")}` as Hex;
}

function registry(cids: readonly Hex[]): RegistrySnapshot {
  return {
    blockNumber: 9_000_000,
    subjects: cids.map((value) => ({
      version: { cid: value, deleted: value === "0x" },
    })),
  } as unknown as RegistrySnapshot;
}

/** A build that fetches each payload CID once, then reports counts. */
function fakeBuild(verified: number): Build {
  return (async (snapshot: RegistrySnapshot, fetchCid: CidFetcher) => {
    for (const subject of snapshot.subjects) {
      if (subject.version.cid !== "0x") await fetchCid(subject.version.cid);
    }
    return {
      counts: { verified },
      records: snapshot.subjects,
    };
  }) as unknown as Build;
}

const okFetch: typeof fetch = async () =>
  new Response(new Uint8Array([1, 2, 3]), { status: 200 });

describe("verifyInBrowser", () => {
  it("reports registry, record and text progress, then the result", async () => {
    const progress: VerifyProgress[] = [];
    const times = [1000, 9200];
    const result = await verifyInBrowser({
      signal: new AbortController().signal,
      onProgress: (entry) => progress.push(entry),
      readRegistry: (async () => registry([cid(1), "0x", cid(2)])) as Read,
      build: fakeBuild(3),
      fetchImpl: okFetch,
      now: () => times.shift() ?? 0,
    });
    expect(result).toEqual({
      verified: 3,
      total: 3,
      blockNumber: 9_000_000,
      elapsedMs: 8200,
    });
    expect(progress).toEqual([
      { phase: "registry" },
      // The deleted subject has nothing to fetch and counts at once.
      { phase: "records", done: 1, total: 3 },
      { phase: "records", done: 2, total: 3 },
      { phase: "texts", total: 3 },
    ]);
  });

  it("stops with an abort error when the signal aborts mid-run", async () => {
    const controller = new AbortController();
    const fetchImpl: typeof fetch = async (input, init) => {
      controller.abort();
      return okFetch(input, init);
    };
    const run = verifyInBrowser({
      signal: controller.signal,
      onProgress: () => undefined,
      readRegistry: (async () => registry([cid(1), cid(2)])) as Read,
      build: fakeBuild(2),
      fetchImpl,
    });
    expect(isAbortError(await run.catch((error: unknown) => error))).toBe(true);
  });

  it("stops while the registry is still being read", async () => {
    const controller = new AbortController();
    const run = verifyInBrowser({
      signal: controller.signal,
      onProgress: () => undefined,
      readRegistry: (() => new Promise(() => undefined)) as Read,
      build: fakeBuild(0),
      fetchImpl: okFetch,
    });
    controller.abort();
    expect(isAbortError(await run.catch((error: unknown) => error))).toBe(true);
  });

  it("passes a registry failure through", async () => {
    const run = verifyInBrowser({
      signal: new AbortController().signal,
      onProgress: () => undefined,
      readRegistry: (async () => {
        throw new Error("registry_read_failed:subjects");
      }) as Read,
      build: fakeBuild(0),
      fetchImpl: okFetch,
    });
    await expect(run).rejects.toThrow("registry_read_failed");
  });
});
