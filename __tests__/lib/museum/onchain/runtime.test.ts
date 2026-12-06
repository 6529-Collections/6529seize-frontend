/**
 * @jest-environment node
 */
// The server loader serves the last verified snapshot while a refresh runs, and again after a
// read that failed for a passing reason. A read that finds another contract, owner or interface at
// the registry address drops that snapshot, so the pages show the Museum as unavailable.
import { zeroAddress, type Address } from "viem";
import type { OnchainMuseumSnapshot } from "@/lib/museum/onchain/museum";
import { buildOnchainMuseum } from "@/lib/museum/onchain/museum";
import {
  readRegistrySnapshot,
  RegistryTrustError,
  type RegistrySnapshot,
} from "@/lib/museum/onchain/registry";
import {
  getOnchainMuseum,
  getRegistrySuccessor,
} from "@/lib/museum/onchain/runtime.server";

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

function snapshotOf(frozen: boolean): OnchainMuseumSnapshot {
  return {
    registry: {
      checks: { frozen, successor: frozen ? SUCCESSOR : zeroAddress },
    },
  } as unknown as OnchainMuseumSnapshot;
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
  it("drops the last snapshot once the address fails a pin, and keeps it after a passing failure", async () => {
    const good = snapshotOf(false);
    jest
      .mocked(readRegistrySnapshot)
      .mockResolvedValue({} as RegistrySnapshot);
    jest.mocked(buildOnchainMuseum).mockResolvedValue(good);
    expect(await getOnchainMuseum()).toEqual({
      status: "ready",
      snapshot: good,
    });
    expect(await getRegistrySuccessor()).toBeNull();

    // A read that fails for a passing reason: the last snapshot is served again.
    now += 11 * MINUTE;
    jest
      .mocked(readRegistrySnapshot)
      .mockRejectedValue(new Error("registry_read_failed:subjects"));
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });
    await settle();
    now += 31 * 1000;
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });
    await settle();

    // Another owner at the address: no snapshot from it, and none from before.
    now += 31 * 1000;
    jest
      .mocked(readRegistrySnapshot)
      .mockRejectedValue(new RegistryTrustError("owner"));
    expect(await getOnchainMuseum()).toMatchObject({ snapshot: good });
    await settle();
    expect(await getOnchainMuseum()).toEqual({
      status: "unavailable",
      errorCode: "registry_wrong_owner",
    });
    now += 31 * 1000;
    expect(await getOnchainMuseum()).toEqual({
      status: "unavailable",
      errorCode: "registry_wrong_owner",
    });
    expect(await getRegistrySuccessor()).toBeNull();

    // Once the pins hold again, a frozen registry's successor reaches the footer.
    now += 31 * 1000;
    jest
      .mocked(readRegistrySnapshot)
      .mockResolvedValue({} as RegistrySnapshot);
    jest.mocked(buildOnchainMuseum).mockResolvedValue(snapshotOf(true));
    expect(await getRegistrySuccessor()).toBe(SUCCESSOR);
  });
});
