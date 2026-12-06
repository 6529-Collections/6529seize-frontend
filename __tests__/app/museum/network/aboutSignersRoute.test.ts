/**
 * @jest-environment node
 */
import { toEventSelector } from "viem";
import type { SignersReport } from "@/lib/museum/safeSigners";

jest.mock("next/server", () => ({ connection: jest.fn(async () => {}) }));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));
jest.mock("@/lib/museum/safeSigners", () => ({
  ...jest.requireActual<object>("@/lib/museum/safeSigners"),
  mainnetClient: jest.fn(() => ({})),
  readSignersReport: jest.fn(),
}));

const SAFE = "0xbECfa2bA5a782D11E1a0e821E8F2e30b6684178c";
const OTHER_SAFE = "0x3333333333333333333333333333333333333333";
const SIGNER = "0x1111111111111111111111111111111111111111";
const hash = (digit: string) => `0x${digit.repeat(64)}`;

/** A made-up custody reading of a Safe, as the records keep one. */
function reading(
  localId: string,
  safe: string,
  lastChange: { block: number; time: string; transaction: string }
) {
  return {
    subjectId: hash("0"),
    recordType: "PRV_OBSERVATION",
    profile: {
      recordType: "PRV_OBSERVATION",
      kind: "chain_state",
      localId,
      status: "active",
      body: { result: { safe: { address: safe }, last_change: lastChange } },
    },
  };
}

const readings = [
  reading("6529NM-SAFE-SIGNERS-20261206", SAFE, {
    block: 25_095_608,
    time: "2026-05-14T19:56:35Z",
    transaction: hash("a"),
  }),
  reading("6529NM-SAFE-SIGNERS-20261220", SAFE.toLowerCase(), {
    block: 26_600_000,
    time: "2026-12-19T08:00:00Z",
    transaction: hash("b"),
  }),
  reading("6529NM-SAFE-SIGNERS-20261231", OTHER_SAFE, {
    block: 26_700_000,
    time: "2026-12-30T08:00:00Z",
    transaction: hash("c"),
  }),
];

const report: SignersReport = {
  safe: SAFE,
  threshold: 2,
  block: "10000",
  identitiesRead: true,
  signers: [
    {
      address: "0x1111111111111111111111111111111111111111",
      ens: "signer-one.eth",
      identity: null,
    },
  ],
  change: null,
};

/** A fresh route and cache for each test, with its mocks. */
function load(custody: string | null = SAFE, records: unknown[] = []) {
  jest.resetModules();
  const runtime = jest.requireMock<{ getCatalogue: jest.Mock }>(
    "@/lib/museum/catalogue/runtime.server"
  );
  runtime.getCatalogue.mockResolvedValue({
    status: "ready",
    catalogue: {
      source: { custodyAccount: custody },
      view: { snapshot: { records } },
    },
  });
  const signers = jest.requireMock<{ readSignersReport: jest.Mock }>(
    "@/lib/museum/safeSigners"
  );
  signers.readSignersReport.mockReset();
  const route = jest.requireActual<
    typeof import("@/app/museum/network/about/signers.json/route")
  >("@/app/museum/network/about/signers.json/route");
  return { GET: route.GET, read: signers.readSignersReport };
}

/**
 * The real report reader over a made-up Ethereum: one signer, and the
 * given logs in every window the look-back reads.
 */
function readFromChain(logs: readonly unknown[]) {
  const signers = jest.requireMock<{
    mainnetClient: jest.Mock;
    readSignersReport: jest.Mock;
  }>("@/lib/museum/safeSigners");
  const actual = jest.requireActual<typeof import("@/lib/museum/safeSigners")>(
    "@/lib/museum/safeSigners"
  );
  signers.mainnetClient.mockReturnValue({
    getBlockNumber: async () => 26_800_000n,
    readContract: async ({ functionName }: { functionName: string }) =>
      functionName === "getOwners" ? [SIGNER] : 1n,
    getEnsName: async () => null,
    getLogs: async () => logs,
    getBlock: async () => ({ timestamp: 1_796_500_000n }),
  });
  signers.readSignersReport.mockImplementation(actual.readSignersReport);
}

describe("the About page's signers answer", () => {
  const T0 = 1_000_000;
  const MINUTE = 60 * 1000;
  let now: jest.SpyInstance<number, []>;
  beforeEach(() => {
    now = jest.spyOn(Date, "now").mockReturnValue(T0);
  });
  afterEach(() => {
    now.mockRestore();
  });

  it("reads once for requests that come together, and serves that answer until it is ten minutes old", async () => {
    const { GET, read } = load();
    read.mockResolvedValue(report);
    const [first, second] = await Promise.all([GET(), GET()]);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0]?.[1]).toBe(SAFE);
    expect(first.status).toBe(200);
    expect(first.headers.get("Cache-Control")).toBe(
      "public, max-age=60, s-maxage=600"
    );
    await expect(first.json()).resolves.toEqual({
      status: "ready",
      stale: false,
      report,
    });
    expect(second.status).toBe(200);
    now.mockReturnValue(T0 + 4 * MINUTE);
    expect((await GET()).headers.get("Cache-Control")).toBe(
      "public, max-age=60, s-maxage=360"
    );
    now.mockReturnValue(T0 + 10 * MINUTE - 5_000);
    expect((await GET()).headers.get("Cache-Control")).toBe(
      "public, max-age=5, s-maxage=5"
    );
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("waits for a due read and serves its answer", async () => {
    const { GET, read } = load();
    read.mockResolvedValueOnce(report);
    await GET();
    now.mockReturnValue(T0 + 60 * MINUTE);
    read.mockResolvedValueOnce({ ...report, block: "10300" });
    const later = await GET();
    expect(read).toHaveBeenCalledTimes(2);
    await expect(later.json()).resolves.toMatchObject({
      stale: false,
      report: { block: "10300" },
    });
    expect(later.headers.get("Cache-Control")).toBe(
      "public, max-age=60, s-maxage=600"
    );
  });

  it("keeps the last good answer, uncached, when a later read fails, and waits ten minutes to read again", async () => {
    const { GET, read } = load();
    read.mockResolvedValueOnce(report);
    await GET();
    now.mockReturnValue(T0 + 11 * MINUTE);
    read.mockRejectedValueOnce(new Error("rpc down"));
    const failed = await GET();
    expect(failed.status).toBe(200);
    expect(failed.headers.get("Cache-Control")).toBe("no-store");
    await expect(failed.json()).resolves.toMatchObject({
      status: "ready",
      stale: true,
      report,
    });
    now.mockReturnValue(T0 + 15 * MINUTE);
    await expect((await GET()).json()).resolves.toMatchObject({
      stale: true,
    });
    expect(read).toHaveBeenCalledTimes(2);
    now.mockReturnValue(T0 + 21 * MINUTE);
    read.mockResolvedValueOnce(report);
    await expect((await GET()).json()).resolves.toMatchObject({
      stale: false,
    });
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("says the signers are unavailable when no read has worked, and reads again only after ten minutes", async () => {
    const { GET, read } = load();
    read.mockRejectedValue(new Error("rpc down"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "unavailable" });
    now.mockReturnValue(T0 + 9 * MINUTE);
    expect((await GET()).status).toBe(503);
    expect(read).toHaveBeenCalledTimes(1);
    now.mockReturnValue(T0 + 10 * MINUTE);
    read.mockResolvedValueOnce(report);
    expect((await GET()).status).toBe(200);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("reads nothing when the records name no Safe", async () => {
    const { GET, read } = load(null);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(read).not.toHaveBeenCalled();
  });
});

describe("the last change from the Museum's custody record", () => {
  let gateway: jest.SpyInstance;
  beforeEach(() => {
    // No signer has a 6529 identity.
    gateway = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("{}", { status: 404 }));
  });
  afterEach(() => {
    gateway.mockRestore();
  });

  it("gives the change the newest reading of this Safe records when the look-back finds none", async () => {
    const { GET } = load(SAFE, readings);
    readFromChain([]);
    const body = (await (await GET()).json()) as { report: SignersReport };
    // The reading of another Safe is newer, and is not this Safe's.
    expect(body.report.change).toEqual({
      block: "26600000",
      transactionHash: hash("b"),
      timestamp: "1797667200",
    });
    expect(body.report.threshold).toBe(1);
  });

  it("prefers the change the look-back finds", async () => {
    const { GET } = load(SAFE, readings);
    readFromChain([
      {
        blockNumber: 26_799_000n,
        transactionHash: hash("d"),
        topics: [toEventSelector("AddedOwner(address)")],
      },
    ]);
    const body = (await (await GET()).json()) as { report: SignersReport };
    expect(body.report.change).toEqual({
      block: "26799000",
      transactionHash: hash("d"),
      timestamp: "1796500000",
    });
  });

  it("leaves the change out when no reading names this Safe", async () => {
    const { GET } = load(SAFE, [readings[2]]);
    readFromChain([]);
    const body = (await (await GET()).json()) as { report: SignersReport };
    expect(body.report.change).toBeNull();
  });
});
