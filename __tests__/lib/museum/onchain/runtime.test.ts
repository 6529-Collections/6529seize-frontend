/**
 * @jest-environment node
 */
// The server loader serves the last verified snapshot while a refresh runs, and again after a
// read that failed for a passing reason. A read that finds another contract, owner or interface at
// the registry address is read once more; only when the second read fails a pin too does the
// loader drop that snapshot, so the pages show the Museum as unavailable. A refresh that runs past
// its time limit counts as failed, and nothing it answers later is served. So does a load that did
// not verify a part of its media the last snapshot verified (the file index, or a manifest at the
// same path), for up to an hour of counted refusal time, in which each quiet gap between refusals
// counts ten minutes at most; past that hour the load is served. Each failed load, each load
// served past that hour, and each load whose probe of 6529's RPC failed is logged once. Each test
// loads the loader afresh, since it keeps its cache in module state.
import { zeroAddress, type Address } from "viem";
import type {
  OnchainFileIndexState,
  OnchainManifestState,
  OnchainMediaState,
} from "@/lib/museum/onchain/media";
import type { OnchainMuseumSnapshot } from "@/lib/museum/onchain/museum";
import type { RegistrySnapshot } from "@/lib/museum/onchain/registry";
import { ONCHAIN_MUSEUM_NETWORK } from "@/lib/museum/onchain/constants";

jest.mock("@/lib/ethereum/serverPublicClient", () => ({
  createServerPublicClient: jest.fn(),
}));
jest.mock("@/config/env", () => ({ publicEnv: {} }));
jest.mock("@/config/museumPublicationEnv.server", () => ({
  getMuseumOnchainFixtureRoot: () => null,
}));
jest.mock("@/lib/media/decentralized-media", () => ({
  getMediaResolverSource: () => "https://resolver.test",
}));
jest.mock("@/lib/museum/onchain/ipfs", () => ({
  createCidFetcher: () => jest.fn(),
}));
jest.mock("@/lib/museum/onchain/fixture.server", () => ({
  loadFixtureSource: jest.fn(),
}));
jest.mock("@/lib/museum/onchain/museum", () => ({
  buildOnchainMuseum: jest.fn(),
}));
jest.mock("@/lib/museum/onchain/registry", () => ({
  ...jest.requireActual("@/lib/museum/onchain/registry"),
  readRegistrySnapshot: jest.fn(),
}));

const SUCCESSOR: Address = "0x1111111111111111111111111111111111111111";
const INDEX_CID = "bafybeiindexoflatestrelease";
const MANIFEST_PATH =
  "records/accessions/6529NM.2026.001/public/presentation-manifest.json";
const MANIFEST_CID = "bafkreipresentationmanifest";

/** A media layer whose file index, and its one manifest, are in these states. */
function mediaOf(
  index: OnchainFileIndexState["state"],
  manifest: OnchainManifestState["state"] = "verified"
): OnchainMediaState {
  const listed = index === "verified";
  return {
    index: {
      state: index,
      releaseId: 15,
      cidText: INDEX_CID,
      servedBy: null,
      fileCount: listed ? 1 : 0,
      cidMismatches: [],
    },
    fileCids: listed ? { [MANIFEST_PATH]: MANIFEST_CID } : {},
    fileSha256: {},
    manifests: listed
      ? [{ path: MANIFEST_PATH, state: manifest, items: 1 }]
      : [],
    images: {},
  };
}

function snapshotOf(
  frozen: boolean,
  successor: Address = SUCCESSOR,
  media: OnchainMediaState = mediaOf("verified")
): OnchainMuseumSnapshot {
  return {
    registry: {
      checks: { frozen, successor: frozen ? successor : zeroAddress },
    },
    media,
  } as unknown as OnchainMuseumSnapshot;
}

const importLoader = () =>
  Promise.all([
    import("@/lib/museum/onchain/runtime.server"),
    import("@/lib/museum/onchain/registry"),
    import("@/lib/museum/onchain/museum"),
    import("@/lib/ethereum/serverPublicClient"),
  ]);

/** A client for 6529's RPC that gives its finalized block. */
const answeringProbe = () => ({
  getBlock: jest.fn().mockResolvedValue({ number: 1n }),
});

/** The loader with an empty cache, and the mocks it calls. */
async function freshLoader() {
  let loaded: Awaited<ReturnType<typeof importLoader>> | undefined;
  await jest.isolateModulesAsync(async () => {
    loaded = await importLoader();
  });
  if (loaded === undefined) throw new Error("loader_not_loaded");
  const [runtime, registry, museum, server] = loaded;
  // 6529's RPC answers the probe unless a test says otherwise.
  jest
    .mocked(server.createServerPublicClient)
    .mockReturnValue(answeringProbe() as never);
  return {
    ...runtime,
    RegistryTrustError: registry.RegistryTrustError,
    read: jest.mocked(registry.readRegistrySnapshot),
    build: jest.mocked(museum.buildOnchainMuseum),
    createClient: jest.mocked(server.createServerPublicClient),
  };
}

const MINUTE = 60 * 1000;
let now = 1_000_000;

/** The loader's limit on one refresh. */
const REFRESH_TIMEOUT = 3 * MINUTE;

/** Lets a refresh started in the background settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Fake timers for the refresh time limit. `Date.now` stays the spy below, so
 * each test moves `now` and the timers together.
 */
function useFakeTimers() {
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "queueMicrotask"] });
}

/** Moves the clock and the fake timers on together, then lets promises settle. */
async function advance(ms: number) {
  now += ms;
  await jest.advanceTimersByTimeAsync(ms);
}

let errors: jest.SpyInstance;

beforeEach(() => {
  jest.spyOn(Date, "now").mockImplementation(() => now);
  errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("getOnchainMuseum", () => {
  it("drops the last snapshot once both reads fail a pin, and keeps it after a passing failure", async () => {
    const {
      getOnchainMuseum,
      getRegistryFreeze,
      RegistryTrustError,
      read,
      build,
    } = await freshLoader();
    const good = snapshotOf(false);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(good);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(await getRegistryFreeze()).toBeNull();

    // A read that fails for a passing reason: the last snapshot is served again.
    now += 11 * MINUTE;
    read.mockRejectedValue(new Error("registry_read_failed:subjects"));
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });
    await settle();
    now += 31 * 1000;
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });
    await settle();

    // Another owner at the address, on both reads: no snapshot from it, and
    // none from before.
    now += 31 * 1000;
    read.mockClear();
    read.mockRejectedValue(new RegistryTrustError("owner"));
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });
    await settle();
    expect(read).toHaveBeenCalledTimes(2);
    expect(await getOnchainMuseum()).toEqual({
      status: "unavailable",
      errorCode: "registry_wrong_owner",
    });
    now += 31 * 1000;
    expect(await getOnchainMuseum()).toEqual({
      status: "unavailable",
      errorCode: "registry_wrong_owner",
    });
    expect(await getRegistryFreeze()).toBeNull();

    // Once the pins hold again, a frozen registry's successor reaches the footer.
    now += 31 * 1000;
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(true));
    expect(await getRegistryFreeze()).toEqual({ successor: SUCCESSOR });
  });

  const clientOptions = {
    chain: ONCHAIN_MUSEUM_NETWORK.chain,
    rpcUrl: ONCHAIN_MUSEUM_NETWORK.rpcUrl,
    retryCount: 2,
    retryDelay: 250,
    timeoutMs: 1_000,
    onFetchRequest: jest.fn(),
  };

  /** The probe's client: 6529's RPC alone, five seconds, no retries. */
  const probeOptions = {
    chain: expect.objectContaining({ id: ONCHAIN_MUSEUM_NETWORK.chain.id }),
    rpcUrl: ONCHAIN_MUSEUM_NETWORK.serverRpcUrl,
    timeoutMs: 5_000,
    retryCount: 0,
  };

  it("reads the registry through 6529's RPC first and the browser's endpoint when it fails", async () => {
    const { getOnchainMuseum, read, build, createClient } = await freshLoader();
    read.mockResolvedValueOnce({ blockNumber: 1 } as unknown as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    // The probe: 6529's RPC alone, five seconds, no retries, for the
    // finalized block. The loader runs in its own module registry, so its
    // chain object is a copy: match its ID.
    expect(createClient).toHaveBeenNthCalledWith(1, probeOptions);
    const probe = createClient.mock.results[0]?.value as ReturnType<
      typeof answeringProbe
    >;
    expect(probe.getBlock).toHaveBeenCalledWith({ blockTag: "finalized" });
    const factory = read.mock.calls[0]?.[0];
    if (typeof factory !== "function") throw new Error("factory_not_passed");
    factory(clientOptions);
    expect(createClient).toHaveBeenLastCalledWith({
      ...clientOptions,
      rpcUrl: ONCHAIN_MUSEUM_NETWORK.serverRpcUrl,
      fallbackRpcUrls: [ONCHAIN_MUSEUM_NETWORK.rpcUrl],
      firstRpcUrlState: { failed: false },
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("shares one switch for 6529's RPC across a load's reads, and gives the next load a fresh one", async () => {
    const { getOnchainMuseum, RegistryTrustError, read, build, createClient } =
      await freshLoader();
    read
      .mockRejectedValueOnce(new RegistryTrustError("code"))
      .mockResolvedValue({ blockNumber: 1 } as unknown as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    expect(read).toHaveBeenCalledTimes(2);
    const switchOf = (call: number) => {
      const factory = read.mock.calls[call]?.[0];
      if (typeof factory !== "function") throw new Error("factory_not_passed");
      factory(clientOptions);
      const options = createClient.mock.lastCall?.[0] as {
        firstRpcUrlState?: { failed: boolean };
      };
      return options.firstRpcUrlState;
    };
    const first = switchOf(0);
    expect(first).toEqual({ failed: false });
    // The second read after a trust error sees what the first read set.
    expect(switchOf(1)).toBe(first);

    // The next load asks 6529's RPC again, whatever the last load found.
    first!.failed = true;
    now += 11 * MINUTE;
    await getOnchainMuseum();
    await settle();
    expect(read).toHaveBeenCalledTimes(3);
    const next = switchOf(2);
    expect(next).toEqual({ failed: false });
    expect(next).not.toBe(first);
  });

  it("reads the whole load through the public endpoint when 6529's RPC does not give its finalized block", async () => {
    const { getOnchainMuseum, read, build, createClient } = await freshLoader();
    const getBlock = jest
      .fn()
      .mockRejectedValue(
        new Error(`timeout ${ONCHAIN_MUSEUM_NETWORK.serverRpcUrl}`)
      );
    createClient.mockReturnValueOnce({ getBlock } as never);
    read.mockResolvedValueOnce({ blockNumber: 1 } as unknown as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    expect(getBlock).toHaveBeenCalledWith({ blockTag: "finalized" });
    const factory = read.mock.calls[0]?.[0];
    if (typeof factory !== "function") throw new Error("factory_not_passed");
    factory(clientOptions);
    // The browser's endpoint alone: no request of this load waits on 6529's RPC.
    expect(createClient).toHaveBeenLastCalledWith(clientOptions);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenCalledWith(
      "[museum] 6529 RPC did not give its finalized block; reading through the public endpoint"
    );
  });

  it("stops waiting for 6529's RPC after five seconds, though its answer has begun", async () => {
    const { getOnchainMuseum, read, build, createClient } = await freshLoader();
    useFakeTimers();
    // The headers came and the body never does, so viem's own timeout has
    // stopped running: only the probe's timer ends the wait.
    createClient.mockReturnValueOnce({
      getBlock: jest.fn().mockReturnValue(new Promise(() => undefined)),
    } as never);
    const fresh = snapshotOf(false);
    read.mockResolvedValueOnce({ blockNumber: 1 } as unknown as RegistrySnapshot);
    build.mockResolvedValue(fresh);
    const load = getOnchainMuseum();
    await advance(4_999);
    expect(read).not.toHaveBeenCalled();
    await advance(1);
    await advance(0);
    expect(read).toHaveBeenCalledTimes(1);
    expect(await load).toEqual({ status: "ready", snapshot: fresh });
    const factory = read.mock.calls[0]?.[0];
    if (typeof factory !== "function") throw new Error("factory_not_passed");
    factory(clientOptions);
    expect(createClient).toHaveBeenLastCalledWith(clientOptions);
    expect(errors).toHaveBeenCalledTimes(1);
  });

  it("probes once per load and reads both reads through the reader it picked", async () => {
    const { getOnchainMuseum, RegistryTrustError, read, build, createClient } =
      await freshLoader();
    createClient.mockReturnValueOnce({
      getBlock: jest.fn().mockRejectedValue(new Error("timeout")),
    } as never);
    const fresh = snapshotOf(false);
    read
      .mockRejectedValueOnce(new RegistryTrustError("code"))
      .mockResolvedValueOnce({ blockNumber: 1 } as unknown as RegistrySnapshot);
    build.mockResolvedValue(fresh);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith(probeOptions);
    const factory = read.mock.calls[0]?.[0];
    expect(read.mock.calls[1]?.[0]).toBe(factory);
    if (typeof factory !== "function") throw new Error("factory_not_passed");
    factory(clientOptions);
    expect(createClient).toHaveBeenLastCalledWith(clientOptions);
    expect(errors).toHaveBeenCalledTimes(1);
  });

  it("reads once more after one pin failure and serves what the second read finds", async () => {
    const { getOnchainMuseum, RegistryTrustError, read, build } =
      await freshLoader();
    const fresh = snapshotOf(false);
    const registry = { blockNumber: 1 } as unknown as RegistrySnapshot;
    read
      .mockRejectedValueOnce(new RegistryTrustError("code"))
      .mockResolvedValueOnce(registry);
    build.mockResolvedValue(fresh);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(build).toHaveBeenCalledWith(registry, expect.anything(), now);
  });

  it("keeps the last snapshot when the second read fails for a passing reason", async () => {
    const { getOnchainMuseum, RegistryTrustError, read, build } =
      await freshLoader();
    const good = snapshotOf(false);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(good);
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });

    now += 11 * MINUTE;
    read.mockClear();
    read
      .mockRejectedValueOnce(new RegistryTrustError("code"))
      .mockRejectedValueOnce(new Error("registry_read_failed:subjects"));
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });
    await settle();
    expect(read).toHaveBeenCalledTimes(2);
    // Until the failed refresh is retried, the failure is served, as before.
    expect(await getOnchainMuseum()).toMatchObject({ status: "unavailable" });
    expect(read).toHaveBeenCalledTimes(2);
    now += 31 * 1000;
    read.mockResolvedValue({} as RegistrySnapshot);
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });
    await settle();
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("reads no second time after a failure that is not a pin", async () => {
    const { getOnchainMuseum, read } = await freshLoader();
    read.mockRejectedValue(new Error("registry_wrong_chain"));
    expect(await getOnchainMuseum()).toEqual({
      status: "unavailable",
      errorCode: "registry_wrong_chain",
    });
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("serves the last snapshot past a refresh that never answers, and starts a new one after the failure TTL", async () => {
    const { getOnchainMuseum, read, build } = await freshLoader();
    useFakeTimers();
    const good = snapshotOf(false);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(good);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });

    // The refresh after the TTL never answers. Until its time limit, every
    // request gets the last snapshot and shares that one refresh.
    now += 11 * MINUTE;
    read.mockClear();
    read.mockReturnValue(new Promise<RegistrySnapshot>(() => undefined));
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    await advance(REFRESH_TIMEOUT - 1);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(read).toHaveBeenCalledTimes(1);
    expect(errors).not.toHaveBeenCalled();

    // At the limit the refresh counts as failed and is logged. The last
    // snapshot is still served, and no refresh starts within the failure TTL.
    await advance(1);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenCalledWith(
      `[museum] registry snapshot refresh failed: registry_refresh_timeout after ${REFRESH_TIMEOUT} ms`
    );
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    await advance(30 * 1000);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(read).toHaveBeenCalledTimes(1);

    // After the failure TTL a new refresh starts, and its snapshot replaces
    // the old one.
    await advance(1000);
    const fresh = snapshotOf(true);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(fresh);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    await advance(0);
    expect(read).toHaveBeenCalledTimes(2);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });
  });

  it("serves nothing a timed-out load answers after a newer refresh", async () => {
    const { getOnchainMuseum, read, build } = await freshLoader();
    useFakeTimers();
    const first = snapshotOf(false);
    const newer = snapshotOf(true);
    const late = snapshotOf(true, "0x2222222222222222222222222222222222222222");
    const lateRegistry = { blockNumber: 1 } as unknown as RegistrySnapshot;
    let answerLate: (registry: RegistrySnapshot) => void = () => undefined;
    read
      .mockResolvedValueOnce({ blockNumber: 0 } as unknown as RegistrySnapshot)
      .mockReturnValueOnce(
        new Promise<RegistrySnapshot>((resolve) => {
          answerLate = resolve;
        })
      )
      .mockResolvedValueOnce({ blockNumber: 2 } as unknown as RegistrySnapshot);
    build
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(newer)
      .mockResolvedValueOnce(late);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: first,
    });

    // The refresh after the TTL runs past its time limit; the next one, after
    // the failure TTL, stores a newer snapshot.
    now += 11 * MINUTE;
    await getOnchainMuseum();
    await advance(REFRESH_TIMEOUT);
    await advance(31 * 1000);
    await getOnchainMuseum();
    await advance(0);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: newer,
    });

    // The timed-out load answers now and builds its snapshot. It is not served.
    answerLate(lateRegistry);
    await advance(0);
    expect(build).toHaveBeenCalledTimes(3);
    expect(build).toHaveBeenLastCalledWith(
      lateRegistry,
      expect.anything(),
      expect.any(Number)
    );
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: newer,
    });

    // Nor is it the last snapshot, served once the newer one expires.
    now += 11 * MINUTE;
    read.mockReturnValue(new Promise<RegistrySnapshot>(() => undefined));
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: newer,
    });
  });

  it("logs each failed load once, by its error code and duration only", async () => {
    const { getOnchainMuseum, RegistryTrustError, read } = await freshLoader();
    // The message names a URL, which the log line must not carry.
    read.mockImplementation(() => {
      now += 1234;
      return Promise.reject(
        new Error("HTTP request failed. URL: https://rpc.test/secret-key")
      );
    });
    expect(await getOnchainMuseum()).toEqual({
      status: "unavailable",
      errorCode: "registry_unavailable",
    });
    // Served from the cache until the retry: no second load, no second line.
    expect(await getOnchainMuseum()).toMatchObject({ status: "unavailable" });
    expect(errors).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenCalledWith(
      "[museum] registry snapshot refresh failed: registry_unavailable after 1234 ms"
    );

    // Two reads that fail a pin make one load, and one line.
    now += 31 * 1000;
    read.mockClear();
    read.mockRejectedValue(new RegistryTrustError("owner"));
    expect(await getOnchainMuseum()).toEqual({
      status: "unavailable",
      errorCode: "registry_wrong_owner",
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(errors).toHaveBeenCalledTimes(2);
    expect(errors).toHaveBeenLastCalledWith(
      "[museum] registry snapshot refresh failed: registry_wrong_owner after 0 ms"
    );
  });
});

describe("getOnchainMuseum when a load's media did not verify", () => {
  it("keeps the last snapshot whose index verified, and logs each part by state and CID", async () => {
    const { getOnchainMuseum, read, build } = await freshLoader();
    const good = snapshotOf(false);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(good);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });

    // The refresh's file index did not verify, so it would show no image.
    now += 11 * MINUTE;
    build.mockResolvedValue(
      snapshotOf(false, SUCCESSOR, mediaOf("unavailable"))
    );
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(errors).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh failed: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})`
    );

    // After the retry, a manifest the index lists did not verify: the same.
    now += 31 * 1000;
    build.mockResolvedValue(
      snapshotOf(false, SUCCESSOR, mediaOf("verified", "mismatch"))
    );
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(errors).toHaveBeenCalledTimes(2);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh failed: registry_media_unverified after 0 ms: manifest mismatch (${MANIFEST_CID})`
    );
  });

  it("serves a first load whose media did not verify, and holds no later load to it", async () => {
    const { getOnchainMuseum, read, build } = await freshLoader();
    // No snapshot yet: the load is served, its works without images.
    const bare = snapshotOf(false, SUCCESSOR, mediaOf("unavailable"));
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(bare);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });

    // The last snapshot's index did not verify, so a later load whose index
    // did not verify either replaces it.
    now += 11 * MINUTE;
    const bareToo = snapshotOf(true, SUCCESSOR, mediaOf("absent"));
    build.mockResolvedValue(bareToo);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bareToo,
    });

    // So does a load whose index verified and whose manifest did not.
    now += 11 * MINUTE;
    const next = snapshotOf(
      false,
      SUCCESSOR,
      mediaOf("verified", "unavailable")
    );
    build.mockResolvedValue(next);
    await getOnchainMuseum();
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: next,
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("loads again thirty seconds later, and serves that load once its media verifies", async () => {
    const { getOnchainMuseum, read, build } = await freshLoader();
    const good = snapshotOf(false);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(good);
    await getOnchainMuseum();
    now += 11 * MINUTE;
    build.mockResolvedValue(
      snapshotOf(false, SUCCESSOR, mediaOf("unavailable"))
    );
    await getOnchainMuseum();
    await settle();
    expect(build).toHaveBeenCalledTimes(2);

    // Within the failure TTL no load starts.
    now += 30 * 1000;
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    await settle();
    expect(build).toHaveBeenCalledTimes(2);

    // Past it, the next request starts one, and its snapshot replaces the
    // last once it has come.
    now += 1;
    const fresh = snapshotOf(true);
    build.mockResolvedValue(fresh);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    await settle();
    expect(build).toHaveBeenCalledTimes(3);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });
  });

  it("serves a load whose only failed manifest is one the last snapshot did not list", async () => {
    // A new release lists a second manifest, which no gateway served. Its
    // works had no image before, so the load loses none and is served.
    const { getOnchainMuseum, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    const addedPath =
      "records/accessions/6529NM.2026.002/public/presentation-manifest.json";
    const listed = mediaOf("verified");
    const grown = snapshotOf(true, SUCCESSOR, {
      ...listed,
      fileCids: { ...listed.fileCids, [addedPath]: "bafkreiaddedmanifest" },
      manifests: [
        ...listed.manifests,
        { path: addedPath, state: "unavailable", items: 0 },
      ],
    });
    build.mockResolvedValue(grown);
    now += 11 * MINUTE;
    await getOnchainMuseum();
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: grown,
    });
    expect(errors).not.toHaveBeenCalled();
  });

  it("serves a load whose index did not verify once two reads that fail a pin have dropped the last snapshot", async () => {
    const { getOnchainMuseum, RegistryTrustError, read, build } =
      await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    now += 11 * MINUTE;
    read.mockRejectedValue(new RegistryTrustError("owner"));
    await getOnchainMuseum();
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "unavailable",
      errorCode: "registry_wrong_owner",
    });

    // With no snapshot to keep, the next load is served without images, not
    // refused.
    now += 31 * 1000;
    read.mockResolvedValue({} as RegistrySnapshot);
    const bare = snapshotOf(true, SUCCESSOR, mediaOf("unavailable"));
    build.mockResolvedValue(bare);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });
    expect(errors).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenLastCalledWith(
      "[museum] registry snapshot refresh failed: registry_wrong_owner after 0 ms"
    );
  });

  it("refuses a load whose manifest at the same path has a new CID that did not verify", async () => {
    // A release replaces a work's manifest; no gateway serves the new one yet.
    const { getOnchainMuseum, read, build } = await freshLoader();
    const good = snapshotOf(false);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(good);
    await getOnchainMuseum();
    const newCid = "bafkreireplacedmanifest";
    build.mockResolvedValue(
      snapshotOf(true, SUCCESSOR, {
        ...mediaOf("verified", "unavailable"),
        fileCids: { [MANIFEST_PATH]: newCid },
      })
    );
    now += 11 * MINUTE;
    await getOnchainMuseum();
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(errors).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh failed: registry_media_unverified after 0 ms: manifest unavailable (${newCid})`
    );
  });

  it("refuses a load whose index did not verify after a first load whose manifest did not", async () => {
    // The first load is served without that manifest's images; its index
    // verified, so a later load that loses the index is refused.
    const { getOnchainMuseum, read, build } = await freshLoader();
    const part = snapshotOf(
      false,
      SUCCESSOR,
      mediaOf("verified", "unavailable")
    );
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(part);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: part,
    });
    build.mockResolvedValue(
      snapshotOf(true, SUCCESSOR, mediaOf("unavailable"))
    );
    now += 11 * MINUTE;
    await getOnchainMuseum();
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: part,
    });
    expect(errors).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh failed: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})`
    );
  });

  it("serves a load whose index no longer lists a manifest the last snapshot verified", async () => {
    // The records removed the manifest; nothing failed to verify.
    const { getOnchainMuseum, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    const unlisted = snapshotOf(true, SUCCESSOR, {
      ...mediaOf("verified"),
      fileCids: {},
      manifests: [],
    });
    build.mockResolvedValue(unlisted);
    now += 11 * MINUTE;
    await getOnchainMuseum();
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: unlisted,
    });
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("getOnchainMuseum when loads have been refused for an hour", () => {
  const HOUR = 60 * MINUTE;
  const indexRefused = `[museum] registry snapshot refresh failed: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})`;
  const pastTheHour =
    "; loads were refused for over an hour of counted refusal time";

  /**
   * Moves the clock on, makes one request, which starts a load once the
   * cached state has expired, and lets that load settle.
   */
  async function requestAfter(
    getOnchainMuseum: () => Promise<unknown>,
    ms: number
  ) {
    now += ms;
    await getOnchainMuseum();
    await settle();
  }

  it("keeps the last snapshot at exactly an hour of counted refusal time, and serves a load just past it", async () => {
    // Refusals ten minutes apart each add ten minutes: after the first, six
    // more make exactly an hour, and the last of them is still refused.
    const kept = await freshLoader();
    const good = snapshotOf(false);
    kept.read.mockResolvedValue({} as RegistrySnapshot);
    kept.build.mockResolvedValue(good);
    await kept.getOnchainMuseum();
    kept.build.mockResolvedValue(
      snapshotOf(true, SUCCESSOR, mediaOf("unavailable"))
    );
    await requestAfter(kept.getOnchainMuseum, 11 * MINUTE);
    for (let step = 0; step < 6; step += 1) {
      await requestAfter(kept.getOnchainMuseum, 10 * MINUTE);
    }
    expect(await kept.getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(errors).toHaveBeenCalledTimes(7);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);

    // Loaded afresh; five gaps of ten minutes, one of 9 min 30 s, and one of
    // 30 s and 1 ms bring counted time to an hour and 1 ms. That load is
    // served.
    const served = await freshLoader();
    const bare = snapshotOf(true, SUCCESSOR, mediaOf("unavailable"));
    served.read.mockResolvedValue({} as RegistrySnapshot);
    served.build.mockResolvedValue(snapshotOf(false));
    await served.getOnchainMuseum();
    served.build.mockResolvedValue(bare);
    await requestAfter(served.getOnchainMuseum, 11 * MINUTE);
    for (let step = 0; step < 5; step += 1) {
      await requestAfter(served.getOnchainMuseum, 10 * MINUTE);
    }
    await requestAfter(served.getOnchainMuseum, 9 * MINUTE + 30 * 1000);
    await requestAfter(served.getOnchainMuseum, 30 * 1000 + 1);
    expect(await served.getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });
    expect(errors).toHaveBeenCalledTimes(15);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh served without verified media: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})${pastTheHour}`
    );
  });

  it("serves a load whose manifest did not verify past the hour, and the next load with the same failure too", async () => {
    // Past an hour of counted refusal time, a load whose manifest did not
    // verify is served. The next load lacks the same manifest, and so loses
    // nothing the last snapshot has: it is served with no refusal.
    const { getOnchainMuseum, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    const part = snapshotOf(
      true,
      SUCCESSOR,
      mediaOf("verified", "unavailable")
    );
    build.mockResolvedValue(part);
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    for (let step = 0; step < 7; step += 1) {
      await requestAfter(getOnchainMuseum, 10 * MINUTE);
    }
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: part,
    });

    const partToo = snapshotOf(
      false,
      SUCCESSOR,
      mediaOf("verified", "unavailable")
    );
    build.mockResolvedValue(partToo);
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: partToo,
    });
    expect(errors).toHaveBeenCalledTimes(8);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh served without verified media: registry_media_unverified after 0 ms: manifest unavailable (${MANIFEST_CID})${pastTheHour}`
    );

    // Serving ended the run, so a later load that loses the index starts a
    // new one and is refused.
    build.mockResolvedValue(
      snapshotOf(true, SUCCESSOR, mediaOf("unavailable"))
    );
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: partToo,
    });
    expect(errors).toHaveBeenCalledTimes(9);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);
  });

  it("refuses a load whose index did not verify after two hours with no load", async () => {
    // One load is refused, and the next verifies: the refusals have ended.
    const { getOnchainMuseum, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    build.mockResolvedValue(
      snapshotOf(true, SUCCESSOR, mediaOf("unavailable"))
    );
    now += 11 * MINUTE;
    await getOnchainMuseum();
    await settle();
    const fresh = snapshotOf(true);
    build.mockResolvedValue(fresh);
    now += 31 * 1000;
    await getOnchainMuseum();
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });

    // No request for two hours; then a release has just been sealed, and the
    // next load cannot fetch its index. A new run starts, and that load is
    // refused.
    now += 2 * HOUR;
    build.mockResolvedValue(
      snapshotOf(false, SUCCESSOR, mediaOf("unavailable"))
    );
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });
    expect(errors).toHaveBeenCalledTimes(2);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);
  });

  it("keeps refusing after two quiet hours inside a run", async () => {
    // One load is refused; no request comes for two hours; the next load
    // fails the same way. The quiet gap counts ten minutes, so it is refused.
    const { getOnchainMuseum, read, build } = await freshLoader();
    const good = snapshotOf(false);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(good);
    await getOnchainMuseum();
    build.mockResolvedValue(
      snapshotOf(true, SUCCESSOR, mediaOf("unavailable"))
    );
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    await requestAfter(getOnchainMuseum, 2 * HOUR);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(errors).toHaveBeenCalledTimes(2);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);
  });

  it("serves a load once refusals fifteen minutes apart pass an hour of counted time", async () => {
    // Each gap counts ten minutes and the first refusal adds nothing, so the
    // seventh refusal brings counted time to an hour and is still refused.
    // The eighth load, 1 h 45 min after the first refusal, is served.
    const { getOnchainMuseum, read, build } = await freshLoader();
    const good = snapshotOf(false);
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(good);
    await getOnchainMuseum();
    const bare = snapshotOf(true, SUCCESSOR, mediaOf("unavailable"));
    build.mockResolvedValue(bare);
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    for (let step = 0; step < 6; step += 1) {
      await requestAfter(getOnchainMuseum, 15 * MINUTE);
    }
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(errors).toHaveBeenCalledTimes(7);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);

    await requestAfter(getOnchainMuseum, 15 * MINUTE);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });
    expect(errors).toHaveBeenCalledTimes(8);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh served without verified media: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})${pastTheHour}`
    );
  });

  it("keeps a run's counted time across a load that failed at the RPC", async () => {
    // Six refusals ten minutes apart count fifty minutes. The next read
    // fails at the RPC, which neither starts nor ends a run.
    const { getOnchainMuseum, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    const bare = snapshotOf(true, SUCCESSOR, mediaOf("unavailable"));
    build.mockResolvedValue(bare);
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    for (let step = 0; step < 5; step += 1) {
      await requestAfter(getOnchainMuseum, 10 * MINUTE);
    }
    read.mockRejectedValueOnce(new Error("HTTP request failed"));
    await requestAfter(getOnchainMuseum, 10 * MINUTE);
    expect(errors).toHaveBeenLastCalledWith(
      "[museum] registry snapshot refresh failed: registry_unavailable after 0 ms"
    );

    // Ten minutes on, a refusal: the twenty minutes since the last refusal
    // count ten, so counted time is exactly an hour. The load 30 s and 1 ms
    // after it is served.
    await requestAfter(getOnchainMuseum, 10 * MINUTE);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);
    await requestAfter(getOnchainMuseum, 30 * 1000 + 1);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });
    expect(errors).toHaveBeenCalledTimes(9);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh served without verified media: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})${pastTheHour}`
    );
  });

  it("counts a gap from the last refusal, not from a later load that failed at the RPC", async () => {
    // Six refusals ten minutes apart count fifty minutes. Ten minutes on, a
    // read fails at the RPC. Five minutes after that, a refusal: its gap is
    // fifteen minutes from the last refusal and counts ten, so counted time
    // is exactly an hour. The load a minute later is served.
    const { getOnchainMuseum, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    const bare = snapshotOf(true, SUCCESSOR, mediaOf("unavailable"));
    build.mockResolvedValue(bare);
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    for (let step = 0; step < 5; step += 1) {
      await requestAfter(getOnchainMuseum, 10 * MINUTE);
    }
    read.mockRejectedValueOnce(new Error("HTTP request failed"));
    await requestAfter(getOnchainMuseum, 10 * MINUTE);
    await requestAfter(getOnchainMuseum, 5 * MINUTE);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);

    await requestAfter(getOnchainMuseum, MINUTE);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });
    expect(errors).toHaveBeenCalledTimes(9);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh served without verified media: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})${pastTheHour}`
    );
  });

  it("starts a new run's counted time at nothing after a served load", async () => {
    // One refusal, then a load whose media verified ends the run. Eleven
    // minutes on, a new run starts, and its first refusal adds nothing. So
    // its seventh refusal, sixty minutes of counted time in, is still
    // refused, and the load after it is served.
    const { getOnchainMuseum, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    const bare = snapshotOf(true, SUCCESSOR, mediaOf("unavailable"));
    build.mockResolvedValue(bare);
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    const fresh = snapshotOf(true);
    build.mockResolvedValue(fresh);
    await requestAfter(getOnchainMuseum, 31 * 1000);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });

    build.mockResolvedValue(bare);
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    for (let step = 0; step < 6; step += 1) {
      await requestAfter(getOnchainMuseum, 10 * MINUTE);
    }
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: fresh,
    });
    expect(errors).toHaveBeenCalledTimes(8);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);

    await requestAfter(getOnchainMuseum, 10 * MINUTE);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });
    expect(errors).toHaveBeenCalledTimes(9);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh served without verified media: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})${pastTheHour}`
    );
  });

  it("counts nothing for a refusal whose clock stepped back during its load", async () => {
    // Six refusals ten minutes apart count fifty minutes. While the next load
    // runs, the clock steps back an hour, so its gap is negative and counts
    // nothing: counted time stays at fifty minutes. Ten minutes later a
    // refusal brings it to an hour, and the load ten minutes after that is
    // served.
    const { getOnchainMuseum, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(false));
    await getOnchainMuseum();
    const bare = snapshotOf(true, SUCCESSOR, mediaOf("unavailable"));
    build.mockResolvedValue(bare);
    await requestAfter(getOnchainMuseum, 11 * MINUTE);
    for (let step = 0; step < 5; step += 1) {
      await requestAfter(getOnchainMuseum, 10 * MINUTE);
    }
    build.mockImplementationOnce(() => {
      now -= HOUR;
      return Promise.resolve(bare);
    });
    await requestAfter(getOnchainMuseum, 10 * MINUTE);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh failed: registry_media_unverified after ${-HOUR} ms: index unavailable (release 15, ${INDEX_CID})`
    );

    await requestAfter(getOnchainMuseum, 10 * MINUTE);
    expect(errors).toHaveBeenLastCalledWith(indexRefused);
    await requestAfter(getOnchainMuseum, 10 * MINUTE);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: bare,
    });
    expect(errors).toHaveBeenCalledTimes(9);
    expect(errors).toHaveBeenLastCalledWith(
      `[museum] registry snapshot refresh served without verified media: registry_media_unverified after 0 ms: index unavailable (release 15, ${INDEX_CID})${pastTheHour}`
    );
  });
});

describe("getRegistryFreeze", () => {
  it("names a frozen registry with no successor as frozen", async () => {
    const { getRegistryFreeze, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(true, zeroAddress));
    expect(await getRegistryFreeze()).toEqual({ successor: null });
  });
});
