/**
 * @jest-environment node
 */
import type { SignersReport } from "@/lib/museum/safeSigners";

jest.mock("next/server", () => ({ connection: jest.fn(async () => {}) }));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));
jest.mock("@/lib/museum/safeSigners", () => ({
  mainnetClient: jest.fn(() => ({})),
  readSignersReport: jest.fn(),
}));

const SAFE = "0xbECfa2bA5a782D11E1a0e821E8F2e30b6684178c";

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
function load(custody: string | null = SAFE) {
  jest.resetModules();
  const runtime = jest.requireMock<{ getCatalogue: jest.Mock }>(
    "@/lib/museum/catalogue/runtime.server"
  );
  runtime.getCatalogue.mockResolvedValue({
    status: "ready",
    catalogue: { source: { custodyAccount: custody } },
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
