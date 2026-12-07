/**
 * @jest-environment node
 */
// The server loader serves the last verified snapshot while a refresh runs, and again after a
// read that failed for a passing reason. A read that finds another contract, owner or interface at
// the registry address is read once more; only when the second read fails a pin too does the
// loader drop that snapshot, so the pages show the Museum as unavailable. Each test loads the
// loader afresh, since it keeps its cache in module state.
import { zeroAddress, type Address } from "viem";
import type { OnchainMuseumSnapshot } from "@/lib/museum/onchain/museum";
import type { RegistrySnapshot } from "@/lib/museum/onchain/registry";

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

function snapshotOf(
  frozen: boolean,
  successor: Address = SUCCESSOR
): OnchainMuseumSnapshot {
  return {
    registry: {
      checks: { frozen, successor: frozen ? successor : zeroAddress },
    },
  } as unknown as OnchainMuseumSnapshot;
}

const importLoader = () =>
  Promise.all([
    import("@/lib/museum/onchain/runtime.server"),
    import("@/lib/museum/onchain/registry"),
    import("@/lib/museum/onchain/museum"),
  ]);

/** The loader with an empty cache, and the mocks it calls. */
async function freshLoader() {
  let loaded: Awaited<ReturnType<typeof importLoader>> | undefined;
  await jest.isolateModulesAsync(async () => {
    loaded = await importLoader();
  });
  if (loaded === undefined) throw new Error("loader_not_loaded");
  const [runtime, registry, museum] = loaded;
  return {
    ...runtime,
    RegistryTrustError: registry.RegistryTrustError,
    read: jest.mocked(registry.readRegistrySnapshot),
    build: jest.mocked(museum.buildOnchainMuseum),
  };
}

const MINUTE = 60 * 1000;
let now = 1_000_000;

/** Lets a refresh started in the background settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  jest.spyOn(Date, "now").mockImplementation(() => now);
});

afterEach(() => {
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
});

describe("getRegistryFreeze", () => {
  it("names a frozen registry with no successor as frozen", async () => {
    const { getRegistryFreeze, read, build } = await freshLoader();
    read.mockResolvedValue({} as RegistrySnapshot);
    build.mockResolvedValue(snapshotOf(true, zeroAddress));
    expect(await getRegistryFreeze()).toEqual({ successor: null });
  });
});
