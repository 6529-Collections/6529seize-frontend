/**
 * @jest-environment node
 */
jest.mock("server-only", () => ({}), { virtual: true });

const STREAM = "0x1111111111111111111111111111111111111111";
const REGISTRY = "0x2222222222222222222222222222222222222222";
const LISTED_TOKEN = "0x3333333333333333333333333333333333333333";
const STRANGER = "0x4444444444444444444444444444444444444444";
// The instance's governing multisig: named in the SDK's description, but not one of its contracts.
const OWNER = "0x5555555555555555555555555555555555555555";
const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";
const START_BLOCK = 1_000_000n;
const HEAD_BLOCK = 1_200_000n;

const mockReadContract = jest.fn();
const mockRequest = jest.fn();
const mockGetBlockNumber = jest.fn();

jest.mock("@/lib/stream-server/client", () => ({
  getStreamServerClient: () => ({
    readContract: mockReadContract,
    request: mockRequest,
    getBlockNumber: mockGetBlockNumber,
  }),
}));

// A fake keyed RPC URL, as STREAM_RPC_URL could hold: the key is a path segment and a query value.
const KEYED_RPC_URL = "https://eth-sepolia.example-rpc.io/v2/SECRETKEY123?apikey=SECRETQUERY99";
jest.mock("@/config/streamRpcEnv", () => ({ getStreamRpcUrl: () => KEYED_RPC_URL }));

jest.mock("@/lib/stream/instances", () => ({
  allStreamInstances: () => [
    {
      startBlock: START_BLOCK,
      sdk: { addresses: { stream: STREAM, independentRegistry: REGISTRY }, network: OWNER },
      addresses: { stream: STREAM, independentRegistry: REGISTRY },
    },
  ],
}));

import { encodeFunctionData, multicall3Abi, zeroAddress } from "viem";

import {
  forwardStreamRpc,
  MAX_LOG_RANGE,
  MAX_REQUEST_BYTES,
  MAX_RESPONSE_BYTES,
  parseStreamRpcRequest,
  readStreamRpcBody,
  refuseStreamRpcRequest,
  STREAM_RPC_METHODS,
  type StreamRpcRequest,
} from "@/lib/stream-server/rpcProxy";

const hex = (value: bigint) => `0x${value.toString(16)}`;

function request(method: string, params: unknown[]): StreamRpcRequest {
  return { id: 1, method, params };
}

function multicallTo(targets: readonly string[]): string {
  return encodeFunctionData({
    abi: multicall3Abi,
    functionName: "aggregate3",
    args: [targets.map((target) => ({ target: target as `0x${string}`, allowFailure: false, callData: "0x" as const }))],
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  // Only LISTED_TOKEN has an Independent template; every other address has none.
  mockReadContract.mockImplementation(({ args }: { args: [string] }) =>
    Promise.resolve(args[0].toLowerCase() === LISTED_TOKEN ? STREAM : zeroAddress)
  );
  mockGetBlockNumber.mockResolvedValue(HEAD_BLOCK);
});

describe("parseStreamRpcRequest", () => {
  it("accepts one read request", () => {
    expect(parseStreamRpcRequest(JSON.stringify({ id: 7, method: "eth_blockNumber", params: [] }))).toEqual({
      ok: true,
      request: { id: 7, method: "eth_blockNumber", params: [] },
    });
  });

  it("refuses a batch array", () => {
    const parsed = parseStreamRpcRequest(JSON.stringify([{ id: 1, method: "eth_blockNumber" }]));
    expect(parsed).toMatchObject({ ok: false, message: "One JSON-RPC request per call." });
  });

  it("refuses methods that send or sign", () => {
    for (const method of ["eth_sendRawTransaction", "eth_sendTransaction", "eth_sign", "debug_traceCall"]) {
      expect(parseStreamRpcRequest(JSON.stringify({ id: 2, method, params: [] }))).toMatchObject({
        ok: false,
        id: 2,
        message: "Method not allowed.",
      });
    }
  });

  it("accepts exactly the methods the Stream pages send", () => {
    expect([...STREAM_RPC_METHODS].sort()).toEqual(
      [
        "eth_blockNumber",
        "eth_call",
        "eth_chainId",
        "eth_gasPrice",
        "eth_getBlockByNumber",
        "eth_getLogs",
        "eth_getTransactionByHash",
        "eth_getTransactionReceipt",
      ].sort()
    );
    for (const method of STREAM_RPC_METHODS) {
      expect(parseStreamRpcRequest(JSON.stringify({ id: 4, method, params: [] }))).toMatchObject({ ok: true });
    }
  });

  it("refuses general reads the Stream pages never make", () => {
    const general = [
      "eth_getBalance",
      "eth_getCode",
      "eth_estimateGas",
      "eth_getBlockByHash",
      "eth_feeHistory",
      "eth_maxPriorityFeePerGas",
    ];
    for (const method of general) {
      expect(parseStreamRpcRequest(JSON.stringify({ id: 3, method, params: [] }))).toMatchObject({
        ok: false,
        id: 3,
        message: "Method not allowed.",
      });
    }
  });

  it("refuses an oversized body and non-JSON", () => {
    expect(parseStreamRpcRequest("x".repeat(MAX_REQUEST_BYTES + 1))).toMatchObject({ ok: false, message: "Request too large." });
    expect(parseStreamRpcRequest("{nope")).toMatchObject({ ok: false, message: "Not JSON." });
  });
});

describe("readStreamRpcBody", () => {
  it("reads a small body", async () => {
    await expect(readStreamRpcBody(new Request("http://x/", { method: "POST", body: "{\"id\":1}" }))).resolves.toBe("{\"id\":1}");
  });

  it("refuses a declared Content-Length over the cap before reading", async () => {
    const request = new Request("http://x/", {
      method: "POST",
      body: "{}",
      headers: { "content-length": String(MAX_REQUEST_BYTES + 1) },
    });
    await expect(readStreamRpcBody(request)).resolves.toBeNull();
  });

  it("stops reading a stream that runs past the cap", async () => {
    const chunk = new Uint8Array(64 * 1024);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += chunk.byteLength;
        controller.enqueue(chunk);
        if (sent > MAX_REQUEST_BYTES * 4) controller.close();
      },
    });
    const request = new Request("http://x/", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    await expect(readStreamRpcBody(request)).resolves.toBeNull();
    expect(sent).toBeLessThan(MAX_REQUEST_BYTES * 2);
  });
});

describe("refuseStreamRpcRequest: contract calls", () => {
  it("relays a call to an instance contract", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x" }, "latest"]))).resolves.toBeNull();
  });

  it("relays a call to a token the Independent registry lists", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: LISTED_TOKEN, data: "0x" }]))).resolves.toBeNull();
  });

  it("refuses a call to any other contract", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STRANGER, data: "0x" }]))).resolves.toBe(
      "The call does not target a 6529 Stream contract."
    );
  });

  it("refuses a state override or any parameter after the block tag", async () => {
    const override = { [STREAM]: { code: "0x6000" } };
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x" }, "latest", override]))).resolves.toBe(
      "A call takes only { to, data } and a block tag; state overrides are refused."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x" }, override]))).resolves.toBe(
      "A call's block must be a tag or a block number."
    );
  });

  it("refuses a call to the governing multisig, which is not one of the instance's contracts", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: OWNER, data: "0x" }]))).resolves.toBe(
      "The call does not target a 6529 Stream contract."
    );
  });

  it("refuses an input that differs from data, so unchecked calldata never runs", async () => {
    const checked = multicallTo([STREAM]);
    const unchecked = multicallTo([STRANGER]);
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: checked, input: unchecked }]))
    ).resolves.toBe("A call's input must be the same as its data.");
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x", input: 7 }]))
    ).resolves.toBe("A call's input must be the same as its data.");
  });

  it("checks input when it is sent alone, or as the same bytes as data", async () => {
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, input: multicallTo([STRANGER]) }]))
    ).resolves.toBe("A call inside the multicall does not target a 6529 Stream contract.");
    const same = multicallTo([STREAM]);
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: same, input: same.toUpperCase().replace("0X", "0x") }]))
    ).resolves.toBeNull();
  });

  it("refuses call fields that are not well-formed", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x1" }]))).resolves.toBe(
      "A call's data must be hex bytes."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x", from: "me" }]))).resolves.toBe(
      "A call's from must be an address."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x", value: 5 }]))).resolves.toBe(
      "A call's value and gas must be hex quantities."
    );
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: STREAM, data: "0x", gas: "lots" }]))).resolves.toBe(
      "A call's value and gas must be hex quantities."
    );
  });

  it("refuses a call without a target", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", []))).resolves.toBe("A call needs { to, data }.");
    await expect(refuseStreamRpcRequest(request("eth_call", [{ data: "0x" }]))).resolves.toBe(
      "The call does not target a 6529 Stream contract."
    );
  });

  it("relays a multicall whose every call targets a Stream contract", async () => {
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: multicallTo([STREAM, LISTED_TOKEN]) }]))
    ).resolves.toBeNull();
  });

  it("refuses a multicall that reaches any other contract", async () => {
    await expect(
      refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: multicallTo([STREAM, STRANGER]) }]))
    ).resolves.toBe("A call inside the multicall does not target a 6529 Stream contract.");
  });

  it("refuses a multicall that calls Multicall3 again, in either nesting form", async () => {
    // aggregate3 inside aggregate3: the inner call would reach any contract.
    const inner = encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [[{ target: STRANGER as `0x${string}`, allowFailure: false, callData: "0x" }]],
    });
    const nestedAggregate = encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [[{ target: MULTICALL3 as `0x${string}`, allowFailure: false, callData: inner }]],
    });
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: nestedAggregate }]))).resolves.toBe(
      "A multicall may not call Multicall3 again."
    );
    // getEthBalance inside aggregate3: any address's balance.
    const balance = encodeFunctionData({ abi: multicall3Abi, functionName: "getEthBalance", args: [STRANGER as `0x${string}`] });
    const nestedBalance = encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [[{ target: MULTICALL3.toLowerCase() as `0x${string}`, allowFailure: false, callData: balance }]],
    });
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: nestedBalance }]))).resolves.toBe(
      "A multicall may not call Multicall3 again."
    );
  });

  it("refuses Multicall3 functions other than aggregate3", async () => {
    const balance = encodeFunctionData({ abi: multicall3Abi, functionName: "getEthBalance", args: [STRANGER as `0x${string}`] });
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: balance }]))).resolves.toBe(
      "Multicall3 is relayed only for aggregate3 reads."
    );
    const timestamp = encodeFunctionData({ abi: multicall3Abi, functionName: "getCurrentBlockTimestamp" });
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: timestamp }]))).resolves.toBe(
      "Multicall3 is relayed only for aggregate3 reads."
    );
  });

  it("refuses a Multicall3 call it cannot decode", async () => {
    await expect(refuseStreamRpcRequest(request("eth_call", [{ to: MULTICALL3, data: "0xdeadbeef" }]))).resolves.toBe(
      "Multicall3 is relayed only for aggregate3 reads."
    );
  });
});

describe("refuseStreamRpcRequest: block reads", () => {
  it("relays the latest block, and a block near the head with its transactions", async () => {
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", ["latest", false]))).resolves.toBeNull();
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK), true]))).resolves.toBeNull();
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK - 64n), true]))).resolves.toBeNull();
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK + 16n), false]))).resolves.toBeNull();
  });

  it("refuses an old or far-future block, other tags and extra parameters", async () => {
    const window = "A block read must be within 64 blocks of the head.";
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK - 65n), true]))).resolves.toBe(window);
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [hex(HEAD_BLOCK + 17n), false]))).resolves.toBe(window);
    for (const tag of ["earliest", "pending", "safe", 5, undefined]) {
      await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", [tag, false]))).resolves.toBe(
        'A block read must ask for "latest" or a block number.'
      );
    }
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", ["latest", "yes"]))).resolves.toBe(
      "A block read's second parameter must be true or false."
    );
    await expect(refuseStreamRpcRequest(request("eth_getBlockByNumber", ["latest", false, 1]))).resolves.toBe(
      "A block read takes a block and a transactions flag only."
    );
  });
});

describe("refuseStreamRpcRequest: log scans", () => {
  const scan = (filter: Record<string, unknown>) => refuseStreamRpcRequest(request("eth_getLogs", [filter]));

  it("relays a bounded scan of a Stream contract", async () => {
    await expect(scan({ address: STREAM, fromBlock: hex(START_BLOCK), toBlock: hex(START_BLOCK + 45_000n) })).resolves.toBeNull();
    await expect(scan({ address: [STREAM], fromBlock: hex(HEAD_BLOCK - 10n), toBlock: "latest" })).resolves.toBeNull();
  });

  it("refuses a scan that names no contract, or another contract", async () => {
    await expect(scan({ fromBlock: hex(START_BLOCK) })).resolves.toBe("A log scan must name its contract address.");
    await expect(scan({ address: [], fromBlock: hex(START_BLOCK) })).resolves.toBe("A log scan must name its contract address.");
    await expect(scan({ address: [STREAM, STRANGER], fromBlock: hex(START_BLOCK) })).resolves.toBe(
      "The log scan does not target a 6529 Stream contract."
    );
  });

  it("refuses a scan wider than the limit", async () => {
    await expect(
      scan({ address: STREAM, fromBlock: hex(START_BLOCK), toBlock: hex(START_BLOCK + MAX_LOG_RANGE + 1n) })
    ).resolves.toBe(`A log scan may cover at most ${MAX_LOG_RANGE.toString()} blocks.`);
    // From the start block to the head (200,000 blocks) is too wide too.
    await expect(scan({ address: STREAM, fromBlock: hex(START_BLOCK), toBlock: "latest" })).resolves.toBe(
      `A log scan may cover at most ${MAX_LOG_RANGE.toString()} blocks.`
    );
  });

  it("refuses scans before the first block, by hash, backwards, or without a numeric start", async () => {
    await expect(scan({ address: STREAM, fromBlock: hex(START_BLOCK - 1n), toBlock: hex(START_BLOCK) })).resolves.toBe(
      "A log scan cannot start before the instances' first block."
    );
    await expect(scan({ address: STREAM, blockHash: `0x${"ab".repeat(32)}` })).resolves.toBe("A log scan must use a block range.");
    await expect(scan({ address: STREAM, fromBlock: hex(START_BLOCK + 10n), toBlock: hex(START_BLOCK) })).resolves.toBe(
      "A log scan's toBlock is before its fromBlock."
    );
    await expect(scan({ address: STREAM, fromBlock: "earliest" })).resolves.toBe("A log scan needs a numeric fromBlock.");
    await expect(scan({ address: STREAM })).resolves.toBe("A log scan needs a numeric fromBlock.");
  });
});

describe("forwardStreamRpc", () => {
  it("relays the answer", async () => {
    mockRequest.mockResolvedValueOnce("0x10");
    await expect(forwardStreamRpc(request("eth_blockNumber", []))).resolves.toEqual({ jsonrpc: "2.0", id: 1, result: "0x10" });
  });

  it("sends an eth_call upstream as a call object rebuilt from its checked fields only", async () => {
    mockRequest.mockResolvedValueOnce("0x");
    const from = "0x6666666666666666666666666666666666666666";
    await forwardStreamRpc(
      request("eth_call", [
        { to: STREAM, data: "0xabcd", input: "0xabcd", from, value: "0x1", gas: "0x5208", nonce: "0x9", accessList: [] },
        "latest",
      ])
    );
    expect(mockRequest).toHaveBeenCalledWith({
      method: "eth_call",
      params: [{ to: STREAM, data: "0xabcd", from, value: "0x1", gas: "0x5208" }, "latest"],
    });
  });

  it("sends a call given only input upstream as data", async () => {
    mockRequest.mockResolvedValueOnce("0x");
    await forwardStreamRpc(request("eth_call", [{ to: STREAM, input: "0xabcd" }]));
    expect(mockRequest).toHaveBeenCalledWith({ method: "eth_call", params: [{ to: STREAM, data: "0xabcd" }] });
  });

  it("passes the RPC's own reason and revert data back", async () => {
    mockRequest.mockRejectedValueOnce(Object.assign(new Error("x"), { code: 3, details: "execution reverted", data: "0x08c379a0" }));
    await expect(forwardStreamRpc(request("eth_call", [{ to: STREAM }]))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      error: { code: 3, message: "execution reverted", data: "0x08c379a0" },
    });
  });

  const leakCheck = (answer: Record<string, unknown>) => {
    const text = JSON.stringify(answer);
    for (const secret of ["SECRETKEY123", "SECRETQUERY99", "example-rpc.io"]) expect(text).not.toContain(secret);
  };

  it("never relays an upstream URL, such as a keyed RPC URL, in an error", async () => {
    mockRequest.mockRejectedValueOnce(
      Object.assign(new Error(`HTTP request failed. URL: ${KEYED_RPC_URL}`), {
        code: -32603,
        details: `rate limited at ${KEYED_RPC_URL}`,
        data: `see ${KEYED_RPC_URL}`,
      })
    );
    const answer = await forwardStreamRpc(request("eth_blockNumber", []));
    leakCheck(answer);
    // Text data is dropped: only hex revert data is relayed.
    expect(answer).toEqual({ jsonrpc: "2.0", id: 1, error: { code: -32603, message: "rate limited at [rpc]" } });
  });

  it("removes the configured URL's key and host when they appear on their own", async () => {
    mockRequest.mockRejectedValueOnce(
      Object.assign(new Error("x"), { code: -32000, details: "invalid api key SECRETKEY123 for eth-sepolia.example-rpc.io (SECRETQUERY99)" })
    );
    const answer = await forwardStreamRpc(request("eth_blockNumber", []));
    leakCheck(answer);
    expect(answer).toEqual({ jsonrpc: "2.0", id: 1, error: { code: -32000, message: "invalid api key [rpc] for [rpc] ([rpc])" } });
  });

  it("removes ws:// and wss:// URLs too", async () => {
    mockRequest.mockRejectedValueOnce(
      Object.assign(new Error("x"), { code: -32603, details: "socket closed: wss://other.example/ws/abc and ws://plain.example/x" })
    );
    await expect(forwardStreamRpc(request("eth_blockNumber", []))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32603, message: "socket closed: [rpc] and [rpc]" },
    });
  });

  it("drops error data that is not hex, such as objects carrying the URL", async () => {
    mockRequest.mockRejectedValueOnce(
      Object.assign(new Error("x"), { code: -32603, details: "failed", data: { url: KEYED_RPC_URL, list: [KEYED_RPC_URL] } })
    );
    const answer = await forwardStreamRpc(request("eth_blockNumber", []));
    leakCheck(answer);
    expect(answer).toEqual({ jsonrpc: "2.0", id: 1, error: { code: -32603, message: "failed" } });
  });

  it("keeps hex revert data as it is", async () => {
    mockRequest.mockRejectedValueOnce(Object.assign(new Error("x"), { code: 3, details: "execution reverted", data: "0xdeadbeef" }));
    await expect(forwardStreamRpc(request("eth_call", [{ to: STREAM }]))).resolves.toMatchObject({ error: { data: "0xdeadbeef" } });
  });

  it("does not relay an answer over the size cap", async () => {
    mockRequest.mockResolvedValueOnce("x".repeat(MAX_RESPONSE_BYTES + 1));
    await expect(forwardStreamRpc(request("eth_getLogs", [{}]))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      error: { code: -32603, message: "The answer is too large to relay." },
    });
  });

  it("asks for a mined receipt once", async () => {
    const hash = `0x${"cd".repeat(32)}`;
    mockRequest.mockResolvedValueOnce({ status: "0x1" });
    await forwardStreamRpc(request("eth_getTransactionReceipt", [hash]));
    await expect(forwardStreamRpc(request("eth_getTransactionReceipt", [hash.toUpperCase().replace("0X", "0x")]))).resolves.toEqual({
      jsonrpc: "2.0",
      id: 1,
      result: { status: "0x1" },
    });
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });
});
