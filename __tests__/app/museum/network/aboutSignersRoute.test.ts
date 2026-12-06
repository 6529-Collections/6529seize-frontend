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
  it("reads once and serves the same answer for ten minutes", async () => {
    const { GET, read } = load();
    read.mockResolvedValue(report);
    const first = await GET();
    expect(first.status).toBe(200);
    expect(first.headers.get("Cache-Control")).toBe(
      "public, max-age=60, s-maxage=600"
    );
    await expect(first.json()).resolves.toEqual({
      status: "ready",
      stale: false,
      report,
    });
    await GET();
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0]?.[1]).toBe(SAFE);
  });

  it("keeps the last good answer when a later read fails", async () => {
    const { GET, read } = load();
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    read.mockResolvedValueOnce(report);
    await GET();
    now.mockReturnValue(1_000_000 + 11 * 60 * 1000);
    read.mockRejectedValueOnce(new Error("rpc down"));
    const later = await GET();
    expect(later.status).toBe(200);
    await expect(later.json()).resolves.toMatchObject({
      status: "ready",
      stale: true,
      report,
    });
    now.mockRestore();
  });

  it("says the signers are unavailable when no read has worked", async () => {
    const { GET, read } = load();
    read.mockRejectedValue(new Error("rpc down"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "unavailable" });
  });

  it("reads nothing when the records name no Safe", async () => {
    const { GET, read } = load(null);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(read).not.toHaveBeenCalled();
  });
});
