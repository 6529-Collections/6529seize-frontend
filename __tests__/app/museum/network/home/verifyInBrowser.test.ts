/**
 * @jest-environment node
 */
import type { Hex } from "viem";
import {
  failureReason,
  isAbortError,
  registryTrustFailureOf,
  verifyInBrowser,
  type VerifyProgress,
} from "@/app/museum/network/_home/verifyInBrowser";
import type { CidFetcher } from "@/lib/museum/onchain/ipfs";
import type {
  buildOnchainMuseum,
  OnchainDeclaration,
  OnchainMuseumRecord,
} from "@/lib/museum/onchain/museum";
import {
  RegistryTrustError,
  type RegistrySnapshot,
} from "@/lib/museum/onchain/registry";

type Build = typeof buildOnchainMuseum;
type Read = (signal?: AbortSignal) => Promise<RegistrySnapshot>;
type Outcome = Pick<OnchainMuseumRecord, "state" | "check">;

const DELETED = "deleted";

function cid(index: number): Hex {
  return `0x01551220${index.toString(16).padStart(64, "0")}` as Hex;
}

function subjectId(index: number): Hex {
  return `0x${index.toString(16).padStart(64, "0")}` as Hex;
}

/** Subjects by CID; `deleted` marks a subject whose versions are all deleted. */
function registry(cids: readonly (Hex | typeof DELETED)[]): RegistrySnapshot {
  return {
    blockNumber: 9_000_000,
    subjects: cids.map((value, index) => ({
      subjectId: subjectId(index),
      version: {
        cid: value === DELETED ? "0x" : value,
        deleted: value === DELETED,
      },
    })),
  } as unknown as RegistrySnapshot;
}

/**
 * A build that fetches each payload CID once, then gives each subject the
 * outcome listed for it: verified unless `outcomes` says otherwise. The
 * registry declaration verifies unless `declaration` says otherwise.
 */
function fakeBuild(
  outcomes: Readonly<Record<number, Outcome>> = {},
  declaration: OnchainDeclaration["state"] = "verified"
): Build {
  return (async (snapshot: RegistrySnapshot, fetchCid: CidFetcher) => {
    for (const subject of snapshot.subjects) {
      if (subject.version.cid !== "0x") await fetchCid(subject.version.cid);
    }
    const records = snapshot.subjects.map((subject, index) => ({
      subjectId: subject.subjectId,
      label: `Record ${index}`,
      ...(subject.version.deleted
        ? { state: "deleted", check: null }
        : (outcomes[index] ?? { state: "verified", check: null })),
    }));
    return {
      declaration: { state: declaration },
      counts: {
        verified: records.filter((record) => record.state === "verified")
          .length,
      },
      records,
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
      readRegistry: (async () =>
        registry([cid(1), DELETED, cid(2), "0x"])) as Read,
      build: fakeBuild({ 3: { state: "unsupported", check: "arweave_only" } }),
      fetchImpl: okFetch,
      now: () => times.shift() ?? 0,
    });
    // The deleted subject is not counted; the live version with no CID is, and fails.
    expect(result).toEqual({
      declaration: "verified",
      verified: 2,
      total: 3,
      failed: [
        { subjectId: subjectId(3), label: "Record 3", reason: "arweave" },
      ],
      blockNumber: 9_000_000,
      elapsedMs: 8200,
    });
    expect(progress).toEqual([
      { phase: "registry" },
      // The live version with no CID has nothing to fetch and counts at once.
      { phase: "records", done: 1, total: 3 },
      { phase: "records", done: 2, total: 3 },
      { phase: "texts", total: 3 },
    ]);
  });

  it("lists every record that did not verify, with its reason", async () => {
    const result = await verifyInBrowser({
      signal: new AbortController().signal,
      onProgress: () => undefined,
      readRegistry: (async () => registry([cid(1), cid(2), cid(3)])) as Read,
      build: fakeBuild({
        0: { state: "mismatch", check: "digest_mismatch" },
        2: { state: "unsupported", check: "cid_unchecked" },
      }),
      fetchImpl: okFetch,
    });
    expect(result.verified).toBe(1);
    expect(result.total).toBe(3);
    expect(result.failed.map((failure) => failure.reason)).toEqual([
      "digest",
      "cidUnchecked",
    ]);
  });

  it("gives the declaration's state and the records it leaves unverified", async () => {
    const withheld: Outcome = { state: "nonconforming", check: "declaration" };
    const result = await verifyInBrowser({
      signal: new AbortController().signal,
      onProgress: () => undefined,
      readRegistry: (async () => registry([cid(1), cid(2)])) as Read,
      build: fakeBuild({ 0: withheld, 1: withheld }, "missing"),
      fetchImpl: okFetch,
    });
    expect(result).toMatchObject({
      declaration: "missing",
      verified: 0,
      total: 2,
    });
    expect(result.failed.map((failure) => failure.reason)).toEqual([
      "declaration",
      "declaration",
    ]);
  });

  it("reads the registry with the run's signal, so Stop ends its requests", async () => {
    const controller = new AbortController();
    const signals: (AbortSignal | undefined)[] = [];
    await verifyInBrowser({
      signal: controller.signal,
      onProgress: () => undefined,
      readRegistry: (async (signal) => {
        signals.push(signal);
        return registry([cid(1)]);
      }) as Read,
      build: fakeBuild(),
      fetchImpl: okFetch,
    });
    expect(signals).toEqual([controller.signal]);
  });

  it("passes a registry the Museum does not name through as a trust failure", async () => {
    const run = verifyInBrowser({
      signal: new AbortController().signal,
      onProgress: () => undefined,
      readRegistry: (async () => {
        throw new RegistryTrustError("code");
      }) as Read,
      build: fakeBuild(),
      fetchImpl: okFetch,
    });
    const error: unknown = await run.catch((caught: unknown) => caught);
    expect(registryTrustFailureOf(error)).toBe("code");
    expect(registryTrustFailureOf(new Error("registry_wrong_chain"))).toBe(
      null
    );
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
      build: fakeBuild(),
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
      build: fakeBuild(),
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
      build: fakeBuild(),
      fetchImpl: okFetch,
    });
    await expect(run).rejects.toThrow("registry_read_failed");
  });
});

describe("failureReason", () => {
  it.each<[Outcome, string]>([
    [{ state: "unavailable", check: null }, "unavailable"],
    [{ state: "mismatch", check: "digest_mismatch" }, "digest"],
    [{ state: "mismatch", check: "not_canonical" }, "digest"],
    [{ state: "mismatch", check: "cid_mismatch" }, "cidMismatch"],
    [{ state: "unsupported", check: "cid_unchecked" }, "cidUnchecked"],
    [{ state: "unsupported", check: "arweave_only" }, "arweave"],
    [{ state: "unsupported", check: null }, "unsupported"],
    [{ state: "nonconforming", check: "subject_id" }, "record"],
    [{ state: "nonconforming", check: "namespace" }, "record"],
    [{ state: "nonconforming", check: "declaration" }, "declaration"],
    [{ state: "mismatch", check: "text_mismatch" }, "textMismatch"],
    [{ state: "unavailable", check: "text_unavailable" }, "textUnchecked"],
    [{ state: "unsupported", check: "text_reference" }, "textUnchecked"],
  ])("reads %j as %s", (outcome, reason) => {
    expect(failureReason(outcome)).toBe(reason);
  });
});
