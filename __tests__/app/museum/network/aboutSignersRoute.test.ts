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

/** Lets a read that finished in the background settle. */
const flush = () => new Promise((resolve) => setImmediate(resolve));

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

  it("serves the last answer at once while a new read runs", async () => {
    const { GET, read } = load();
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    read.mockResolvedValueOnce(report);
    await GET();
    now.mockReturnValue(1_000_000 + 10 * 60 * 1000);
    let finish: (value: SignersReport) => void = () => undefined;
    read.mockReturnValueOnce(
      new Promise<SignersReport>((resolve) => {
        finish = resolve;
      })
    );
    const during = await GET();
    await expect(during.json()).resolves.toMatchObject({
      stale: false,
      report: { block: "10000" },
    });
    expect(read).toHaveBeenCalledTimes(2);
    finish({ ...report, block: "10050" });
    await flush();
    const after = await GET();
    await expect(after.json()).resolves.toMatchObject({
      report: { block: "10050" },
    });
    expect(read).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it("keeps the last good answer when a later read fails, and waits ten minutes to read again", async () => {
    const { GET, read } = load();
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    read.mockResolvedValueOnce(report);
    await GET();
    now.mockReturnValue(1_000_000 + 11 * 60 * 1000);
    read.mockRejectedValueOnce(new Error("rpc down"));
    await GET();
    await flush();
    const later = await GET();
    expect(later.status).toBe(200);
    await expect(later.json()).resolves.toMatchObject({
      status: "ready",
      stale: true,
      report,
    });
    expect(read).toHaveBeenCalledTimes(2);
    now.mockReturnValue(1_000_000 + 21 * 60 * 1000);
    read.mockResolvedValueOnce(report);
    await GET();
    expect(read).toHaveBeenCalledTimes(3);
    now.mockRestore();
  });

  it("says the signers are unavailable when no read has worked, and reads again only after ten minutes", async () => {
    const { GET, read } = load();
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    read.mockRejectedValue(new Error("rpc down"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ status: "unavailable" });
    now.mockReturnValue(1_000_000 + 9 * 60 * 1000);
    expect((await GET()).status).toBe(503);
    expect(read).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_000_000 + 10 * 60 * 1000);
    read.mockResolvedValueOnce(report);
    expect((await GET()).status).toBe(200);
    expect(read).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it("reads nothing when the records name no Safe", async () => {
    const { GET, read } = load(null);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(read).not.toHaveBeenCalled();
  });
});
