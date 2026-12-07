import type { PublicClient } from "viem";
import {
  clearForwardedSend,
  forwardedSendWasQuiet,
  marketWalletRequest,
  readForwardedSend,
  recordForwardedSend,
} from "@/components/collect/market-forwarded-send";

const ACCOUNT = "0x1111111111111111111111111111111111111111";
const ATTEMPT = "5d3c2f0e-7a4b-4c1d-9e2f-0a1b2c3d4e5f";

type CountClient = Pick<PublicClient, "getTransactionCount">;

function client(latest: number, pending: number): CountClient {
  return {
    getTransactionCount: jest.fn(async ({ blockTag }: { blockTag?: string }) =>
      blockTag === "pending" ? pending : latest
    ),
  } as unknown as CountClient;
}

describe("forwarded market sends", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("sends no gas or fee fields through forwarding, and the reviewed ones otherwise", () => {
    const request = { to: "0x01", value: 1n, data: "0x" };
    const fees = { gas: 21_000n, maxFeePerGas: 2n, maxPriorityFeePerGas: 1n };
    expect(marketWalletRequest(request, fees, true)).toEqual(request);
    expect(marketWalletRequest(request, fees, false)).toEqual({
      ...request,
      ...fees,
    });
  });

  it("keeps the record per send attempt", () => {
    expect(readForwardedSend(ATTEMPT)).toBeNull();
    recordForwardedSend(ATTEMPT, { nonce: 7, startedAt: 1000 });
    expect(readForwardedSend(ATTEMPT)).toEqual({ nonce: 7, startedAt: 1000 });
    clearForwardedSend(ATTEMPT);
    expect(readForwardedSend(ATTEMPT)).toBeNull();
  });

  it("calls a send quiet only once the browser can no longer answer and nothing new was sent", async () => {
    const record = { nonce: 7, startedAt: 0 };
    const twentyMinutes = 20 * 60 * 1000;
    await expect(
      forwardedSendWasQuiet(client(7, 7), ACCOUNT, record, twentyMinutes - 1)
    ).resolves.toBe("tooEarly");
    await expect(
      forwardedSendWasQuiet(client(7, 7), ACCOUNT, record, twentyMinutes)
    ).resolves.toBe("quiet");
    await expect(
      forwardedSendWasQuiet(client(7, 8), ACCOUNT, record, twentyMinutes)
    ).resolves.toBe("sent");
    await expect(
      forwardedSendWasQuiet(client(8, 8), ACCOUNT, record, twentyMinutes)
    ).resolves.toBe("sent");
    const failing = {
      getTransactionCount: jest.fn(async () => {
        throw new Error("rpc");
      }),
    } as unknown as CountClient;
    await expect(
      forwardedSendWasQuiet(failing, ACCOUNT, record, twentyMinutes)
    ).resolves.toBe("unavailable");
  });
});
