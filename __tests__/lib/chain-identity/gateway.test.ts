import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import {
  chainGateway,
  chainGatewayGet,
  ChainGatewayError,
  DEFAULT_TIMEOUT_MS,
  WRITE_READINESS_TIMEOUT_MS,
} from "@/lib/chain-identity/gateway";
import {
  getChainGatewayUrl,
  isChainIdentityEnabled,
} from "@/lib/chain-identity/config";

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

const fetchMock = globalThis.fetch as jest.Mock;
const BASE = "https://gateway.example.test";
const WALLET = "0x00000000000000000000000000000000000000AA" as const;

const answer = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

beforeEach(() => {
  fetchMock.mockReset();
  setTestPublicEnv({
    NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: `${BASE}/`,
  });
});

afterEach(() => setTestPublicEnv({}));

describe("the gateway's configuration", () => {
  it("is on with the flag and an https gateway", () => {
    expect(getChainGatewayUrl()).toBe(BASE);
    expect(isChainIdentityEnabled()).toBe(true);
  });

  it("is off without the flag, a gateway, or with plain http", () => {
    setTestPublicEnv({ NEXT_PUBLIC_CHAIN_GATEWAY_URL: BASE });
    expect(isChainIdentityEnabled()).toBe(false);
    setTestPublicEnv({ NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true" });
    expect(isChainIdentityEnabled()).toBe(false);
    setTestPublicEnv({
      NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "http://gateway.example.test",
    });
    expect(isChainIdentityEnabled()).toBe(false);
  });
});

describe("gateway requests", () => {
  it("retains the completed head stamp for a validator state join", async () => {
    const response = {
      read: { at: "head", height: 700, finalizedHeight: 698 },
      data: { key: "0x0c12", value: null, valueFields: null },
    };
    fetchMock.mockResolvedValue(answer(200, response));
    await expect(chainGateway.getStateAtHead("0x0C12")).resolves.toEqual(
      response
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(BASE + "/v1/state/0x0c12?at=head");
    expect(init).toMatchObject({ method: "GET", credentials: "omit" });
  });

  it("reads an identity at the head, without cookies", async () => {
    fetchMock.mockResolvedValue(
      answer(200, { read: {}, data: { principalId: "0x01" } })
    );
    await expect(chainGateway.getIdentityByWallet(WALLET)).resolves.toEqual({
      principalId: "0x01",
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${BASE}/v1/identities/by-wallet/${WALLET.toLowerCase()}?at=head`
    );
    expect(init).toMatchObject({ method: "GET", credentials: "omit" });
  });

  it("uses the head only when requested for a handle lookup", async () => {
    fetchMock.mockResolvedValue(answer(200, { data: null }));
    await chainGateway.getIdentityByHandle("Alice", undefined, "head");
    await chainGateway.getIdentityByHandle("Alice");
    const path = `${BASE}/v1/identities/by-handle/alice`;
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${path}?at=head`,
      path,
    ]);
  });

  it("reads public identity history without credentials and keeps the snapshot and cursor", async () => {
    const principal = `0x${"AB".repeat(32)}` as const;
    const after = `0x${"cd".repeat(32)}` as const;
    const response = {
      read: { height: 700 },
      data: { transactions: [] },
      next: null,
    };
    fetchMock.mockResolvedValue(answer(200, response));
    await expect(
      chainGateway.getIdentityHistory(principal, after, 700)
    ).resolves.toEqual(response);
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/v1/identities/${principal.toLowerCase()}/txs?limit=10&after=${after}&height=700`,
      expect.objectContaining({
        method: "GET",
        credentials: "omit",
        body: null,
        headers: { Accept: "application/json" },
      })
    );
  });

  it("reads public validators, finalized days and a pinned one-key roster page without wallet credentials", async () => {
    const principal = `0x${"AB".repeat(32)}` as const;
    const after = `0x${"00".repeat(31)}01` as const;
    const response = { read: { height: 700 }, data: {} };
    fetchMock.mockResolvedValue(answer(200, response));
    await expect(
      chainGateway.getIdentityValidators(principal)
    ).resolves.toEqual(response);
    await expect(chainGateway.getValidatorDays(principal)).resolves.toEqual(
      response
    );
    await expect(chainGateway.getDayRoster(20803, 700, after)).resolves.toEqual(
      response
    );
    const path = `${BASE}/v1/identities/${principal.toLowerCase()}/validators`;
    const init = expect.objectContaining({
      method: "GET",
      credentials: "omit",
      body: null,
      headers: { Accept: "application/json" },
    });
    expect(fetchMock).toHaveBeenCalledWith(path, init);
    expect(fetchMock).toHaveBeenCalledWith(path + "/days", init);
    await chainGateway.getIdentityValidators(principal, undefined, "head");
    expect(fetchMock).toHaveBeenCalledWith(path + "?at=head", init);
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE}/v1/validators/days/20803?height=700&after=${after}&limit=1`,
      init
    );
  });

  it("reads 404 as no identity", async () => {
    fetchMock.mockResolvedValue(answer(404, { error: { code: "not_found" } }));
    await expect(chainGateway.getIdentityByWallet(WALLET)).resolves.toBeNull();
  });

  it("reads a route's 404 as nothing when asked to, and as a refusal when not", async () => {
    // As the chain answers a wallet with no rules of its own.
    const notFound = answer(404, {
      read: { at: "head", height: 2410 },
      error: { code: "no_rules", message: "this wallet has no rules" },
    });
    fetchMock.mockResolvedValue(notFound);
    await expect(
      chainGatewayGet(`/v1/wallets/${WALLET.toLowerCase()}`, {
        nullOn404: true,
      })
    ).resolves.toBeNull();
    fetchMock.mockResolvedValue(notFound);
    await expect(
      chainGatewayGet(`/v1/wallets/${WALLET.toLowerCase()}`)
    ).rejects.toMatchObject({ status: 404, code: "no_rules" });
  });

  it("reads an identity's control at the head, and 404 as none", async () => {
    const principal = `0x${"AB".repeat(32)}` as const;
    const control = { principalId: principal.toLowerCase(), decides: true };
    fetchMock.mockResolvedValue(
      answer(200, { read: { at: "head", height: 66_150 }, data: control })
    );
    // With the height the node read it at, from the answer's stamp.
    await expect(chainGateway.getIdentityControl(principal)).resolves.toEqual({
      ...control,
      readHeight: 66_150,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${BASE}/v1/identities/${principal.toLowerCase()}/control?at=head`
    );
    expect(init).toMatchObject({ method: "GET", credentials: "omit" });
    fetchMock.mockResolvedValue(answer(200, { read: {}, data: control }));
    await expect(chainGateway.getIdentityControl(principal)).resolves.toEqual({
      ...control,
      readHeight: null,
    });
    fetchMock.mockResolvedValue(answer(404, { error: { code: "not_found" } }));
    await expect(
      chainGateway.getIdentityControl(principal)
    ).resolves.toBeNull();
  });

  it("carries the chain's refusal code and message", async () => {
    fetchMock.mockResolvedValue(
      answer(422, {
        read: {},
        error: {
          code: "inadmissible",
          message: "0x2103 HANDLE_TAKEN, detail 2",
        },
      })
    );
    const failure = chainGateway.submit("0x01", []);
    await expect(failure).rejects.toBeInstanceOf(ChainGatewayError);
    await expect(failure).rejects.toMatchObject({
      status: 422,
      code: "inadmissible",
      message: "0x2103 HANDLE_TAKEN, detail 2",
    });
  });

  it("posts drafts and submits as JSON", async () => {
    fetchMock.mockResolvedValue(answer(200, { data: { txId: "0x02" } }));
    await chainGateway.draft({ opType: "NONCE_SKIP", body: {} });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/v1/draft`);
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ opType: "NONCE_SKIP", body: {} });
  });

  it("uploads a profile document as bytes, checked against its CID", async () => {
    fetchMock.mockResolvedValue(answer(201, { cid: "b", cid_hex: "0x01" }));
    await chainGateway.uploadDoc(new Uint8Array([1, 2]), "0x0155");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/v1/docs?cid=0x0155`);
    expect(init.headers["Content-Type"]).toBe("application/octet-stream");
  });

  it("names an unreachable gateway as status 0", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await expect(chainGateway.getOps()).rejects.toMatchObject({ status: 0 });
  });

  it("still reads a body that isn't JSON as no data", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError("Unexpected token");
      },
    });
    await expect(chainGatewayGet("/v1/ops")).resolves.toBeUndefined();
  });
});

describe("a body that stalls after the headers", () => {
  // fetch resolves at the headers; the body read then fails only when the
  // request's signal aborts, as a real stalled body does.
  const stalledBody =
    (status: number) => (_url: string, init: { signal: AbortSignal }) =>
      Promise.resolve({
        ok: status >= 200 && status < 300,
        status,
        json: () =>
          new Promise((_resolve, reject) => {
            const cut = () => reject(new Error("The body read was aborted."));
            if (init.signal.aborted) {
              cut();
            }
            init.signal.addEventListener("abort", cut, { once: true });
          }),
      });

  afterEach(() => jest.useRealTimers());

  it("is no answer once the deadline passes", async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(stalledBody(200));
    const read = chainGateway.getOps();
    const outcome = expect(read).rejects.toMatchObject({
      status: 0,
      code: "network",
    });
    await jest.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MS);
    await outcome;
  });

  it("is no answer once the caller aborts", async () => {
    fetchMock.mockImplementation(stalledBody(200));
    const caller = new AbortController();
    const read = chainGatewayGet("/v1/ops", { signal: caller.signal });
    await Promise.resolve();
    caller.abort();
    await expect(read).rejects.toMatchObject({ status: 0, code: "network" });
  });

  it("is no answer for a 404 whose body is the answer", async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(stalledBody(404));
    const read = chainGateway.readTx(`0x${"34".repeat(32)}`);
    const outcome = expect(read).rejects.toMatchObject({
      status: 0,
      code: "network",
    });
    await jest.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MS);
    await outcome;
  });

  it("is no answer for a not-ready 503 whose body is the answer", async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(stalledBody(503));
    const read = chainGateway.getReadiness(
      undefined,
      WRITE_READINESS_TIMEOUT_MS
    );
    const outcome = expect(read).rejects.toMatchObject({
      status: 0,
      code: "network",
    });
    await jest.advanceTimersByTimeAsync(WRITE_READINESS_TIMEOUT_MS);
    await outcome;
  });

  describe("a submit the gateway took (200)", () => {
    it("still counts as taken when the caller aborts", async () => {
      fetchMock.mockImplementation(stalledBody(200));
      const caller = new AbortController();
      const sent = chainGateway.submit("0x01", [], caller.signal);
      await Promise.resolve();
      caller.abort();
      await expect(sent).resolves.toBeUndefined();
    });

    it("still counts as taken when the deadline passes", async () => {
      jest.useFakeTimers();
      fetchMock.mockImplementation(stalledBody(200));
      const sent = chainGateway.submit("0x01", []);
      const outcome = expect(sent).resolves.toBeUndefined();
      await jest.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MS);
      await outcome;
    });
  });

  describe("a refusal", () => {
    it("is still that refusal when the caller aborts", async () => {
      fetchMock.mockImplementation(stalledBody(422));
      const caller = new AbortController();
      const sent = chainGateway.submit("0x01", [], caller.signal);
      await Promise.resolve();
      caller.abort();
      await expect(sent).rejects.toMatchObject({
        status: 422,
        code: "http_422",
      });
    });

    it("is still that refusal when the deadline passes", async () => {
      jest.useFakeTimers();
      fetchMock.mockImplementation(stalledBody(503));
      const read = chainGateway.getOps();
      const outcome = expect(read).rejects.toMatchObject({
        status: 503,
        code: "http_503",
      });
      await jest.advanceTimersByTimeAsync(DEFAULT_TIMEOUT_MS);
      await outcome;
    });
  });
});

describe("the node's readiness", () => {
  // As a node behind the chain answers /v1/status: 503 with its status.
  const notReady = {
    read: {},
    data: {
      ready: false,
      notReady:
        "the head is more than 15 slots behind: catching up, or the chain makes no blocks",
      ruleVersion: 16,
    },
  };

  it("reads a not-ready node's 503 as its status", async () => {
    fetchMock.mockResolvedValue(answer(503, notReady));
    await expect(chainGateway.getReadiness()).resolves.toMatchObject({
      ready: false,
      notReady: expect.stringContaining("15 slots behind"),
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/v1/status`);
    expect(init).toMatchObject({ method: "GET", credentials: "omit" });
  });

  it("reads a ready node's status", async () => {
    fetchMock.mockResolvedValue(
      answer(200, { read: {}, data: { ready: true, ruleVersion: 16 } })
    );
    await expect(chainGateway.getReadiness()).resolves.toMatchObject({
      ready: true,
    });
  });

  it("refuses a 503 without the node's status, as from a proxy", async () => {
    fetchMock.mockResolvedValue(answer(503, null));
    await expect(chainGateway.getReadiness()).rejects.toMatchObject({
      status: 503,
    });
  });

  it.each([
    ["the gateway's own nodes_unavailable", { error: "nodes_unavailable" }],
    [
      "a status that doesn't say not ready",
      { read: {}, data: { ready: true } },
    ],
  ])("refuses a 503 with %s", async (_case, body) => {
    fetchMock.mockResolvedValue(answer(503, body));
    await expect(chainGateway.getReadiness()).rejects.toMatchObject({
      status: 503,
    });
  });

  describe("how long a status read waits", () => {
    // Answers only once the read is dropped.
    const silent = () =>
      fetchMock.mockImplementation(
        (_url: string, init: { readonly signal: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError"))
            );
          })
      );
    const settledAfter = async (read: Promise<unknown>, ms: number) => {
      let settled = false;
      read.then(
        () => (settled = true),
        () => (settled = true)
      );
      await jest.advanceTimersByTimeAsync(ms);
      return settled;
    };

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("gives up after 3 s for the notice", async () => {
      silent();
      const read = chainGateway.getReadiness();
      const refused = expect(read).rejects.toMatchObject({ status: 0 });

      expect(await settledAfter(read, 2_999)).toBe(false);
      expect(await settledAfter(read, 1)).toBe(true);
      await refused;
    });

    it("waits 10 s before a write", async () => {
      silent();
      const read = chainGateway.getReadiness(
        undefined,
        WRITE_READINESS_TIMEOUT_MS
      );
      const refused = expect(read).rejects.toMatchObject({ status: 0 });

      expect(await settledAfter(read, 9_999)).toBe(false);
      expect(await settledAfter(read, 1)).toBe(true);
      await refused;
    });
  });

  it("keeps the rule version unknown while the node isn't ready", async () => {
    fetchMock.mockResolvedValue(answer(503, notReady));
    await expect(chainGateway.getStatus()).rejects.toBeInstanceOf(
      ChainGatewayError
    );
  });
});

describe("a transaction as one node answers it", () => {
  const TX: `0x${string}` = `0x${"34".repeat(32)}`;
  const ROOT = `0x${"91".repeat(32)}`;
  // The shape of real gateway answers to GET /v1/tx/{id}, ids replaced.
  const stamp = {
    at: "finalized",
    finalizedHeight: 57672,
    headHeight: 57697,
    height: 57672,
    network: `0x${"f2".repeat(32)}`,
    root: `0x${"80".repeat(32)}`,
    slot: 61816,
    time: 1796425680000,
  };
  const inBlock = {
    block: ROOT,
    height: 57629,
    opType: 769,
    position: 0,
    result: {
      code: "0x0000",
      detail: 0,
      feePaid: "4571200000000000",
      name: "OK",
      ruUsed: 234100,
    },
    status: "final",
    txId: TX,
  };

  it("reads a found transaction with the node's heights", async () => {
    fetchMock.mockResolvedValue(answer(200, { data: inBlock, read: stamp }));
    await expect(chainGateway.readTx(TX)).resolves.toEqual({
      tx: inBlock,
      heights: {
        headHeight: 57697,
        finalizedHeight: 57672,
        finalizedTime: 1796425680000,
      },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${BASE}/v1/tx/${TX}`);
    expect(init.method).toBe("GET");
  });

  it("keeps a block's final flag when the node gives one", async () => {
    const flagged = { ...inBlock, status: "in_block", final: false };
    fetchMock.mockResolvedValue(answer(200, { data: flagged, read: stamp }));
    expect((await chainGateway.readTx(TX)).tx).toEqual(flagged);
  });

  it("reads a transaction no block or pool holds as none, with the heights", async () => {
    fetchMock.mockResolvedValue(
      answer(404, {
        error: {
          code: "not_found",
          message:
            "neither a block on this node's chain nor its pool holds that transaction",
        },
        read: stamp,
      })
    );
    await expect(chainGateway.readTx(TX)).resolves.toEqual({
      tx: null,
      heights: {
        headHeight: 57697,
        finalizedHeight: 57672,
        finalizedTime: 1796425680000,
      },
    });
  });

  it("gives no heights for an answer without a usable stamp", async () => {
    // The gateway's own 404 carries no stamp.
    fetchMock.mockResolvedValueOnce(
      answer(404, {
        error: "not_found",
        message: "no such route on this gateway",
      })
    );
    const none = {
      headHeight: null,
      finalizedHeight: null,
      finalizedTime: null,
    };
    await expect(chainGateway.readTx(TX)).resolves.toEqual({
      tx: null,
      heights: none,
    });
    // A head-side stamp's time is the head's, not the finalized block's.
    fetchMock.mockResolvedValueOnce(
      answer(404, { read: { ...stamp, at: "head" } })
    );
    expect((await chainGateway.readTx(TX)).heights).toEqual({
      headHeight: 57697,
      finalizedHeight: 57672,
      finalizedTime: null,
    });
    fetchMock.mockResolvedValueOnce(
      answer(404, { read: { ...stamp, headHeight: -1, time: "soon" } })
    );
    expect((await chainGateway.readTx(TX)).heights).toEqual({
      headHeight: null,
      finalizedHeight: 57672,
      finalizedTime: null,
    });
  });

  it("refuses a busy gateway rather than reading it as none", async () => {
    fetchMock.mockResolvedValue(
      answer(503, { error: { code: "unavailable", message: "busy" } })
    );
    await expect(chainGateway.readTx(TX)).rejects.toBeInstanceOf(
      ChainGatewayError
    );
  });
});
