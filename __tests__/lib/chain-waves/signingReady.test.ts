import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import {
  ChainOperationError,
  runOperation,
} from "@/lib/chain-identity/operation";
import {
  assertGatewayReady,
  runChainWrite,
  type ChainSigning,
} from "@/lib/chain-waves/signing";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  runOperation: jest.fn(),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(),
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  followRefusedNotFinal: jest.fn(async () => false),
}));

const fetchMock = globalThis.fetch as jest.Mock;
const run = runOperation as jest.Mock;
const BASE = "https://gateway.example.test";

/** The gateway's answer, as fetch gives it. */
const answer = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});
// As a node behind the chain answers /v1/status.
const NOT_READY = answer(503, {
  read: {},
  data: {
    ready: false,
    notReady:
      "the head is more than 15 slots behind: catching up, or the chain makes no blocks",
  },
});

/** A fetch that answers after `ms`, or fails when its read is dropped. */
const answerAfter = (ms: number, body: unknown) =>
  fetchMock.mockImplementation(
    (_url: string, init: { readonly signal: AbortSignal }) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(body), ms);
        init.signal.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new DOMException("aborted", "AbortError"));
        });
      })
  );

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  setTestPublicEnv({
    NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: `${BASE}/`,
  });
});

afterEach(() => setTestPublicEnv({}));

describe("assertGatewayReady", () => {
  it("holds while the node answers 503 that it isn't ready", async () => {
    fetchMock.mockResolvedValue(NOT_READY);

    const held = assertGatewayReady();
    await expect(held).rejects.toBeInstanceOf(ChainOperationError);
    await expect(held).rejects.toMatchObject({
      reason: "not_ready",
      message:
        "The 6529 Network connection is catching up, so nothing was signed.",
    });
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/v1/status`);
  });

  it("goes on once the node is ready", async () => {
    fetchMock.mockResolvedValue(
      answer(200, { read: {}, data: { ready: true, ruleVersion: 16 } })
    );
    await expect(assertGatewayReady()).resolves.toBeUndefined();
  });

  it("goes on when the status doesn't say, as an older node's doesn't", async () => {
    fetchMock.mockResolvedValue(
      answer(200, { read: {}, data: { ruleVersion: 16 } })
    );
    await expect(assertGatewayReady()).resolves.toBeUndefined();
  });

  it.each([
    [
      "the gateway's own 503 when no node answers it",
      () =>
        fetchMock.mockResolvedValue(
          answer(503, {
            error: "nodes_unavailable",
            message: "No 6529 Network node answered.",
          })
        ),
    ],
    [
      "a 503 without the node's status",
      () => fetchMock.mockResolvedValue(answer(503, null)),
    ],
    [
      "a 503 whose status doesn't say not ready",
      () => fetchMock.mockResolvedValue(answer(503, { read: {}, data: {} })),
    ],
    [
      "the gateway's 502 for a node's failed answer",
      () =>
        fetchMock.mockResolvedValue(answer(502, { error: "upstream_error" })),
    ],
    [
      "the gateway's 502 for a node's answer too large",
      () => fetchMock.mockResolvedValue(answer(502, { error: "oversize" })),
    ],
    ["another error", () => fetchMock.mockResolvedValue(answer(500, null))],
    [
      "a network or CORS failure, or a timeout",
      () => fetchMock.mockRejectedValue(new TypeError("Failed to fetch")),
    ],
  ])(
    "holds after %s, and says the 6529 Network can't be reached",
    async (_case, answerWith) => {
      answerWith();

      const held = assertGatewayReady();
      await expect(held).rejects.toBeInstanceOf(ChainOperationError);
      await expect(held).rejects.toMatchObject({
        reason: "not_ready",
        message:
          "The 6529 Network can't be reached right now, so nothing was signed.",
        values: { cause: "unreachable" },
      });
    }
  );

  it("holds after the gateway's 429, and says the 6529 Network is busy", async () => {
    fetchMock.mockResolvedValue(answer(429, { error: "rate_limited" }));

    await expect(assertGatewayReady()).rejects.toMatchObject({
      reason: "not_ready",
      message: "The 6529 Network is busy right now, so nothing was signed.",
      values: { cause: "busy" },
    });
  });

  describe("on a slow connection", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("goes on when the status answers after 4 s", async () => {
      answerAfter(4_000, answer(200, { read: {}, data: { ready: true } }));

      const check = assertGatewayReady();
      const settled = expect(check).resolves.toBeUndefined();
      await jest.advanceTimersByTimeAsync(4_000);
      await settled;
    });

    it("holds when the status hasn't answered after 10 s", async () => {
      answerAfter(60_000, answer(200, { read: {}, data: { ready: true } }));

      const check = assertGatewayReady();
      const settled = expect(check).rejects.toMatchObject({
        reason: "not_ready",
        values: { cause: "unreachable" },
      });
      await jest.advanceTimersByTimeAsync(10_000);
      await settled;
    });

    it("holds when a 503 arrives at once but its body stalls past 10 s", async () => {
      // The headers come at once; the body fails only when the read's
      // deadline aborts it, so the hold rests on that deadline covering
      // the body too.
      fetchMock.mockImplementation(
        (_url: string, init: { readonly signal: AbortSignal }) =>
          Promise.resolve({
            ok: false,
            status: 503,
            json: () =>
              new Promise((_resolve, reject) => {
                init.signal.addEventListener("abort", () =>
                  reject(new DOMException("aborted", "AbortError"))
                );
              }),
          })
      );

      const check = assertGatewayReady();
      const settled = expect(check).rejects.toMatchObject({
        reason: "not_ready",
        values: { cause: "unreachable" },
      });
      await jest.advanceTimersByTimeAsync(10_000);
      await settled;
    });
  });

  it("stops when the page cancels the write during the read", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      throw new DOMException("aborted", "AbortError");
    });

    // The gateway names a fetch that didn't finish as status 0.
    await expect(assertGatewayReady(controller.signal)).rejects.toMatchObject({
      status: 0,
    });
  });
});

describe("runChainWrite's backstop", () => {
  const draft = { txId: `0x${"77".repeat(32)}` };
  const sign = jest.fn();
  const signing: ChainSigning = {
    actor: {
      kind: "wallet",
      address: "0x1111111111111111111111111111111111111111",
    },
    signer: { keyType: 1, sign },
  };
  const write = () =>
    runChainWrite(
      (() => ({ request: {}, primaryType: "VoteSet" })) as never,
      signing,
      "included"
    );
  const READY = answer(200, { read: {}, data: { ready: true } });
  // Past any check an earlier test made, which stands for 10 s on the
  // page's steady clock.
  const later = () =>
    jest.spyOn(performance, "now").mockReturnValue(performance.now() + 60_000);

  beforeEach(() => {
    run.mockResolvedValue({ draft, status: { status: "in_block" } });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("doesn't read again right after its writer's check passed", async () => {
    fetchMock.mockResolvedValue(
      answer(200, { read: {}, data: { ready: true } })
    );
    await assertGatewayReady();
    fetchMock.mockClear();

    await expect(write()).resolves.toBe(draft);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("holds a write no check came just before, and says nothing was sent", async () => {
    later();
    fetchMock.mockResolvedValue(NOT_READY);

    const held = write();
    await expect(held).rejects.toMatchObject({
      reason: "not_ready",
      message:
        "The 6529 Network connection is catching up, so nothing was sent.",
      values: { held: "before_send" },
    });
    expect(run).not.toHaveBeenCalled();
    expect(sign).not.toHaveBeenCalled();
  });

  it("runs after reading again when the node is still ready", async () => {
    later();
    fetchMock.mockResolvedValue(
      answer(200, { read: {}, data: { ready: true } })
    );

    await expect(write()).resolves.toBe(draft);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("reads again once a check is 10 s old, even with the computer's clock set back", async () => {
    fetchMock.mockResolvedValue(READY);
    await assertGatewayReady();
    jest.spyOn(Date, "now").mockReturnValue(Date.now() - 3_600_000);
    later();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(NOT_READY);

    await expect(write()).rejects.toMatchObject({ reason: "not_ready" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
  });

  it("holds a write when the gateway can't be reached, and says nothing was sent", async () => {
    later();
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(write()).rejects.toMatchObject({
      reason: "not_ready",
      message:
        "The 6529 Network can't be reached right now, so nothing was sent.",
      values: { held: "before_send", cause: "unreachable" },
    });
    expect(run).not.toHaveBeenCalled();
    expect(sign).not.toHaveBeenCalled();
  });

  it("reads again after a check that couldn't reach the gateway", async () => {
    fetchMock.mockResolvedValue(READY);
    await assertGatewayReady();
    fetchMock.mockResolvedValueOnce(answer(502, { error: "upstream_error" }));
    await expect(assertGatewayReady()).rejects.toMatchObject({
      values: { cause: "unreachable" },
    });
    fetchMock.mockClear();
    fetchMock.mockResolvedValue(NOT_READY);

    await expect(write()).rejects.toMatchObject({ reason: "not_ready" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
  });

  it("doesn't let an older ready answer that comes last open the window", async () => {
    let answerOlder!: (value: unknown) => void;
    let answerNewer!: (value: unknown) => void;
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => (answerOlder = resolve)))
      .mockReturnValueOnce(new Promise((resolve) => (answerNewer = resolve)));
    const older = assertGatewayReady();
    const newer = assertGatewayReady();
    answerNewer(NOT_READY);
    await expect(newer).rejects.toMatchObject({ reason: "not_ready" });
    answerOlder(READY);
    await expect(older).resolves.toBeUndefined();
    fetchMock.mockResolvedValue(NOT_READY);

    await expect(write()).rejects.toMatchObject({ reason: "not_ready" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(run).not.toHaveBeenCalled();
  });
});

describe("assertGatewayReady for a write the author already signed", () => {
  it("says nothing was sent, since the author's signature exists", async () => {
    fetchMock.mockResolvedValue(NOT_READY);

    await expect(
      assertGatewayReady(undefined, { signed: true })
    ).rejects.toMatchObject({
      reason: "not_ready",
      message:
        "The 6529 Network connection is catching up, so nothing was sent.",
      values: { held: "before_send" },
    });
  });

  it("says nothing was signed when the author has signed nothing yet", async () => {
    fetchMock.mockResolvedValue(NOT_READY);

    const held = assertGatewayReady(undefined, { signed: false });
    await expect(held).rejects.toBeInstanceOf(ChainOperationError);
    await expect(held).rejects.toMatchObject({
      message:
        "The 6529 Network connection is catching up, so nothing was signed.",
      values: {},
    });
  });
});
