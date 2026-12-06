/**
 * @jest-environment node
 */
import {
  bytesToHex,
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  keccak256,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { rawCidV1 } from "@/lib/provenance-core/cid";
import { fetchContent } from "@/lib/provenance-core/fetchContent";
import { jcsOfValue } from "@/lib/provenance-core/jcs";
import {
  ChainMismatchError,
  checkRegistry,
  iterateReleases,
  readOverview,
  readRegistrations,
  readSubjectSummaries,
  type Overview,
  type Registrations,
  type Version,
} from "@/lib/provenance-core/registry";
import { PROFILE_CANONICALIZATIONS } from "@/lib/provenance-core/verify";
import {
  checkVersion,
  classifyReadError,
  MAX_CHECK_BYTES,
  pageCount,
  parseSubjectId,
  MAX_HISTORY,
  MAX_REGISTRATIONS,
  MAX_RELEASES,
  readExplorerBlock,
  readHistory,
  readRecordPage,
  readRegistryView,
  RECORDS_PER_PAGE,
} from "@/lib/provenance-site/explorer";

jest.mock("@/lib/provenance-core/fetchContent", () => ({
  ...jest.requireActual("@/lib/provenance-core/fetchContent"),
  fetchContent: jest.fn(),
}));
jest.mock("@/lib/provenance-core/registry", () => ({
  ...jest.requireActual("@/lib/provenance-core/registry"),
  checkRegistry: jest.fn(),
  readOverview: jest.fn(),
  readRegistrations: jest.fn(),
  iterateReleases: jest.fn(),
  readSubjectSummaries: jest.fn(),
}));

const mockedFetch = fetchContent as jest.MockedFunction<typeof fetchContent>;
const REGISTRY: Address = "0xD21b24aE64D82685B0752db11Fe6af473999A55C";
const GATEWAY = "https://ipfs.6529.io/ipfs/example";
const JCS_ID: Hex = keccak256(new TextEncoder().encode("RFC8785_JCS"));
const ZERO32: Hex = `0x${"0".repeat(64)}`;

const registrations = (specCid: Hex): Registrations => ({
  canonicalizations: [
    { id: JCS_ID, literal: "RFC8785_JCS", specCid, registeredAt: 1 },
  ],
  recordTypes: [],
  schemas: [],
});
const PROFILE = registrations(
  PROFILE_CANONICALIZATIONS["RFC8785_JCS"]!.specCid
);

function version(bytes: Uint8Array, overrides: Partial<Version> = {}): Version {
  return {
    version: 1,
    sequence: 1,
    releaseId: 1,
    schemaId: ZERO32,
    contentHash: {
      algorithm: 1,
      digest: keccak256(bytes),
      canonicalizationId: JCS_ID,
    },
    effectiveAt: 1_700_000_000n,
    publishedAt: 1_700_000_000,
    publisher: REGISTRY,
    deleted: false,
    deletionId: 0,
    cid: bytesToHex(rawCidV1(bytes)),
    arweaveId: ZERO32,
    label: "A record",
    ...overrides,
  } as Version;
}

/** A gateway that serves `served`, through the same accept callback the real fetch runs. */
function serve(served: Uint8Array) {
  mockedFetch.mockImplementation(async (_source, options) => {
    const problem = options?.accept?.(served, GATEWAY);
    if (problem !== undefined) {
      throw Object.assign(new Error("No location returned the content."), {
        attempts: [{ url: GATEWAY, ok: false, status: 200, error: problem }],
      });
    }
    return {
      bytes: served,
      url: GATEWAY,
      attempts: [{ url: GATEWAY, ok: true, status: 200 }],
      cidChecked: true,
    };
  });
}

function fails(error: string) {
  mockedFetch.mockRejectedValue(
    Object.assign(new Error("No location returned the content."), {
      attempts: [{ url: GATEWAY, ok: false, error }],
    })
  );
}

const canonical = jcsOfValue({ title: "Gift", year: 2026 });

beforeEach(() => mockedFetch.mockReset());

describe("checkVersion", () => {
  it("matches canonical JSON that hashes to the digest and its raw CID", async () => {
    serve(canonical);
    const outcome = await checkVersion(
      version(canonical),
      PROFILE,
      11155111,
      REGISTRY
    );
    expect(outcome).toMatchObject({
      status: "matches",
      reason: "match",
      url: GATEWAY,
      size: canonical.length,
    });
    expect(outcome.preview).toBe('{"title":"Gift","year":2026}');
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.objectContaining({ cid: expect.any(String) }),
      expect.objectContaining({ maxBytes: MAX_CHECK_BYTES })
    );
  });

  it("reports a mismatch when the content at the CID misses the digest", async () => {
    serve(canonical);
    const other = new TextEncoder().encode('{"title":"Other"}');
    const outcome = await checkVersion(
      version(other, { cid: bytesToHex(rawCidV1(canonical)) }),
      PROFILE,
      11155111,
      REGISTRY
    );
    expect(outcome).toEqual({ status: "mismatch", reason: "digest-mismatch" });
  });

  it("reports bytes that hash to the digest but are not canonical", async () => {
    const pretty = new TextEncoder().encode('{ "title": "Gift" }');
    serve(pretty);
    const outcome = await checkVersion(
      version(pretty),
      PROFILE,
      11155111,
      REGISTRY
    );
    expect(outcome).toMatchObject({
      status: "mismatch",
      reason: "not-canonical",
    });
  });

  it("leaves the form unchecked for a canonicalization registered with another spec", async () => {
    serve(canonical);
    const outcome = await checkVersion(
      version(canonical),
      registrations("0x"),
      11155111,
      REGISTRY
    );
    expect(outcome).toMatchObject({
      status: "uncheckable",
      reason: "unknown-form",
    });
  });

  it("fetches nothing for a deleted version or one without a location", async () => {
    await expect(
      checkVersion(version(canonical, { deleted: true }), PROFILE, 1, REGISTRY)
    ).resolves.toEqual({ status: "uncheckable", reason: "deleted" });
    await expect(
      checkVersion(version(canonical, { cid: "0x" }), PROFILE, 1, REGISTRY)
    ).resolves.toEqual({ status: "uncheckable", reason: "no-location" });
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("refuses an unknown hash algorithm before fetching", async () => {
    const v = version(canonical);
    await expect(
      checkVersion(
        { ...v, contentHash: { ...v.contentHash, algorithm: 3 } } as Version,
        PROFILE,
        1,
        REGISTRY
      )
    ).resolves.toEqual({ status: "uncheckable", reason: "unknown-algorithm" });
  });

  it("says when content is too large or when no gateway answered", async () => {
    fails(`over the ${MAX_CHECK_BYTES}-byte limit`);
    await expect(
      checkVersion(version(canonical), PROFILE, 1, REGISTRY)
    ).resolves.toEqual({ status: "uncheckable", reason: "too-large" });
    fails("HTTP 504");
    await expect(
      checkVersion(version(canonical), PROFILE, 1, REGISTRY)
    ).resolves.toEqual({ status: "unfetchable", reason: "no-copy" });
  });
});

const OWNER: Address = "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68";

function fakeClient(options: {
  chainId?: number;
  finalized?: boolean;
  ownerCode?: Hex;
  safe?: boolean;
}): PublicClient {
  return {
    getChainId: async () => options.chainId ?? 11155111,
    getBlock: async () => {
      if (options.finalized === false) throw new Error("no finalized tag");
      return { number: 500n };
    },
    getBlockNumber: async () => 510n,
    getCode: async () => options.ownerCode ?? "0x",
    readContract: async ({ functionName }: { functionName: string }) => {
      if (!options.safe) {
        throw new ContractFunctionExecutionError(
          new ContractFunctionRevertedError({
            abi: [],
            functionName,
            message: "reverted",
          }),
          { abi: [], functionName }
        );
      }
      return functionName === "getOwners"
        ? [OWNER, REGISTRY, "0x0000000000000000000000000000000000000001"]
        : 2n;
    },
  } as unknown as PublicClient;
}

const overview = { owner: OWNER, releaseCount: 2 } as unknown as Overview;

describe("readRegistryView", () => {
  beforeEach(() => {
    jest.mocked(checkRegistry).mockReset();
    jest.mocked(readOverview).mockResolvedValue(overview);
    jest.mocked(readRegistrations).mockResolvedValue(PROFILE);
    jest.mocked(iterateReleases).mockReset();
    jest.mocked(iterateReleases).mockImplementation(async function* () {
      yield [];
    });
  });

  it("stops at an address with no code", async () => {
    jest
      .mocked(checkRegistry)
      .mockResolvedValue({ hasCode: false, codeBytes: 0, interfaces: [] });
    await expect(
      readRegistryView(fakeClient({}), 11155111, REGISTRY)
    ).resolves.toEqual({
      status: "no-code",
      block: { number: 500n, finalized: true },
    });
    expect(readOverview).not.toHaveBeenCalled();
  });

  it("stops at code that is no known build and answers no known interface", async () => {
    jest.mocked(checkRegistry).mockResolvedValue({
      hasCode: true,
      codeBytes: 10,
      interfaces: [],
    });
    const read = await readRegistryView(fakeClient({}), 11155111, REGISTRY);
    expect(read.status).toBe("not-registry");
  });

  it("reads a registry owned by a Safe at the finalized block", async () => {
    jest.mocked(checkRegistry).mockResolvedValue({
      hasCode: true,
      codeBytes: 23573,
      interfaces: [],
      build: { name: "v1.0.0-beta.3" } as never,
    });
    const read = await readRegistryView(
      fakeClient({ ownerCode: "0x6001", safe: true }),
      11155111,
      REGISTRY
    );
    expect(read.status).toBe("ok");
    if (read.status !== "ok") return;
    expect(read.view.owner).toEqual({
      kind: "safe",
      owners: [OWNER, REGISTRY, "0x0000000000000000000000000000000000000001"],
      threshold: 2,
    });
    expect(read.view.block).toEqual({ number: 500n, finalized: true });
    expect(iterateReleases).toHaveBeenCalledWith(
      expect.anything(),
      REGISTRY,
      2,
      {
        from: 1,
        blockNumber: 500n,
      }
    );
  });

  it("reads at most the newest releases and the first registrations an endpoint counts", async () => {
    jest.mocked(checkRegistry).mockResolvedValue({
      hasCode: true,
      codeBytes: 1,
      interfaces: [],
      build: { name: "v1.0.0-beta.3" } as never,
    });
    jest.mocked(readOverview).mockResolvedValue({
      owner: OWNER,
      releaseCount: 4_294_967_295,
      canonicalizationCount: 2 ** 40,
      recordTypeCount: 3,
      schemaCount: Number.MAX_SAFE_INTEGER + 2,
    } as unknown as Overview);
    await readRegistryView(fakeClient({}), 11155111, REGISTRY);
    expect(iterateReleases).toHaveBeenCalledWith(
      expect.anything(),
      REGISTRY,
      MAX_RELEASES,
      { from: 4_294_967_295 - MAX_RELEASES + 1, blockNumber: 500n }
    );
    expect(readRegistrations).toHaveBeenCalledWith(
      expect.anything(),
      REGISTRY,
      expect.objectContaining({
        canonicalizationCount: MAX_REGISTRATIONS,
        recordTypeCount: 3,
        // A count past 2^53 is not a number the page can trust, so nothing of it is read.
        schemaCount: 0,
      }),
      500n
    );
  });

  it("names a plain account and a contract without Safe functions", async () => {
    jest.mocked(checkRegistry).mockResolvedValue({
      hasCode: true,
      codeBytes: 1,
      interfaces: [],
      build: { name: "v1.0.0-beta.3" } as never,
    });
    const wallet = await readRegistryView(fakeClient({}), 11155111, REGISTRY);
    expect(wallet.status === "ok" && wallet.view.owner).toEqual({
      kind: "wallet",
    });
    const contract = await readRegistryView(
      fakeClient({ ownerCode: "0x6001", safe: false }),
      11155111,
      REGISTRY
    );
    expect(contract.status === "ok" && contract.view.owner).toEqual({
      kind: "contract",
    });
  });

  it("refuses an endpoint on another chain before reading", async () => {
    const error = await readRegistryView(
      fakeClient({ chainId: 1 }),
      11155111,
      REGISTRY
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChainMismatchError);
    expect(classifyReadError(error)).toEqual({
      kind: "wrong-chain",
      actual: 1,
    });
    expect(checkRegistry).not.toHaveBeenCalled();
  });
});

describe("bounded list reads", () => {
  const SUBJECT: Hex = `0x${"33".repeat(32)}`;

  it("reads the newest versions of a long history, a page at a time", async () => {
    const calls: [number, number][] = [];
    const client = {
      readContract: async ({ args }: { args: [Hex, number, number] }) => {
        const [, from, limit] = args;
        calls.push([from, limit]);
        // An endpoint that answers with more than it was asked for.
        return Array.from({ length: limit + 5 }, (_, i) => ({
          version: from + i,
        }));
      },
    } as unknown as PublicClient;
    const versions = await readHistory(client, REGISTRY, SUBJECT, 1_200, 9n);
    expect(versions).toHaveLength(MAX_HISTORY);
    expect(versions[0]?.version).toBe(1_200 - MAX_HISTORY + 1);
    expect(versions.at(-1)?.version).toBe(1_200);
    expect(calls).toHaveLength(MAX_HISTORY / 50);
    expect(calls[0]).toEqual([701, 50]);
  });

  it("stops a history read when the endpoint returns nothing", async () => {
    const client = {
      readContract: async () => [],
    } as unknown as PublicClient;
    await expect(
      readHistory(client, REGISTRY, SUBJECT, 2 ** 31, 9n)
    ).resolves.toEqual([]);
  });

  it("reads no more records than a page asks for", async () => {
    const ids = Array.from(
      { length: 40 },
      (_, i) => `0x${i.toString(16).padStart(64, "0")}` as Hex
    );
    const client = {
      readContract: async () => ids,
    } as unknown as PublicClient;
    jest.mocked(readSubjectSummaries).mockResolvedValue([]);
    await readRecordPage(client, REGISTRY, 0, 3_476, 9n);
    expect(readSubjectSummaries).toHaveBeenCalledWith(
      client,
      REGISTRY,
      ids.slice(0, RECORDS_PER_PAGE),
      9n
    );
  });
});

describe("explorer helpers", () => {
  it("falls back to the latest block when the endpoint has no finalized tag", async () => {
    await expect(
      readExplorerBlock(fakeClient({ finalized: false }))
    ).resolves.toEqual({ number: 510n, finalized: false });
  });

  it("parses a subject ID and counts pages", () => {
    expect(parseSubjectId(`  0x${"AB".repeat(32)} `)).toBe(
      `0x${"ab".repeat(32)}`
    );
    expect(parseSubjectId("0x1234")).toBeNull();
    expect(pageCount(0)).toBe(1);
    expect(pageCount(RECORDS_PER_PAGE)).toBe(1);
    expect(pageCount(RECORDS_PER_PAGE + 1)).toBe(2);
    expect(pageCount(3476)).toBe(140);
  });

  it("keeps a failed read's short message", () => {
    expect(classifyReadError(new Error("HTTP request failed."))).toEqual({
      kind: "failed",
      message: "HTTP request failed.",
    });
  });
});
