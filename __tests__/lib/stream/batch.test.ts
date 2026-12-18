/**
 * @jest-environment node
 */
import {
  BaseError,
  ContractFunctionRevertedError,
  decodeFunctionData,
  encodeFunctionData,
  multicall3Abi,
  zeroAddress,
  type Hex,
} from "viem";

import { StreamTxError } from "@/components/stream-sepolia/sendStreamTx";
import { contentStoreAbi } from "@/lib/stream/abis";
import {
  batchRequest,
  manifestGas,
  MAX_SIMULATED_GAS,
  MAX_TX_GAS,
  MULTICALL3,
  packInOrder,
  pieceGas,
  planTransactions,
  sendInRounds,
  STAND_IN,
  storageCalls,
  totalGas,
  type PlannedCall,
} from "@/lib/stream/batch";
import { toStoredFile } from "@/lib/stream/content";
import { streamTx, type StreamTxRequest } from "@/lib/stream/streamTx";

const mockClient = { readContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const STORE = "0xe6Ab1Afe8D1409b17C27F0dD307EA426b7F22155" as const;
const FULL_PIECE = 24_575;

/** A call that stores a piece of `bytes` bytes (its data is a marker, not the bytes). */
function piece(bytes: number, marker = bytes): PlannedCall {
  return {
    gas: pieceGas(bytes),
    request: streamTx({ address: STORE, abi: contentStoreAbi, functionName: "writeChunk", args: [`0x${marker.toString(16).padStart(8, "0")}`] }),
  };
}

/** Any other call of a run, told apart by its marker. */
function other(gas: bigint, marker: number): PlannedCall {
  return {
    gas,
    request: streamTx({
      address: STORE,
      abi: contentStoreAbi,
      functionName: "attestComplete",
      args: [`0x${marker.toString(16).padStart(64, "0")}`, 1n],
    }),
  };
}

function callDataOf(call: PlannedCall): Hex {
  return encodeFunctionData({ abi: call.request.abi, functionName: call.request.functionName, args: call.request.args ?? [] });
}

/** The planned calls a sent transaction carries. */
function callsIn(request: StreamTxRequest, all: readonly PlannedCall[]): PlannedCall[] {
  if (request.address !== MULTICALL3) return all.filter((call) => call.request.args === request.args);
  const [inner] = request.args as [readonly { callData: Hex }[]];
  return inner.map((entry) => all.find((call) => callDataOf(call) === entry.callData)!);
}

beforeEach(() => {
  mockClient.readContract.mockReset();
});

describe("the gas a run is planned at", () => {
  it("is above what Sepolia r12 used for a piece", () => {
    // Receipts of 11 December 2026: a full piece used 38,355,322 gas, one of 8,435 bytes 13,379,598.
    expect(pieceGas(FULL_PIECE)).toBeGreaterThan(38_355_322n);
    expect(pieceGas(8_435)).toBeGreaterThan(13_379_598n);
    expect(pieceGas(FULL_PIECE)).toBeLessThan(40_000_000n);
  });

  it("lets one full piece into a transaction, and never two", () => {
    expect(pieceGas(FULL_PIECE)).toBeLessThanOrEqual(MAX_TX_GAS);
    expect(2n * pieceGas(FULL_PIECE)).toBeGreaterThan(MAX_TX_GAS);
    // A public node that stops estimating at 50 million gas can still estimate every transaction of a run.
    expect(MAX_TX_GAS).toBeLessThan(45_000_000n);
    expect(MAX_SIMULATED_GAS).toBeLessThan(MAX_TX_GAS);
  });
});

describe("packInOrder", () => {
  it("keeps the order and starts a new group when the next call does not fit", () => {
    const calls = [other(10n, 1), other(10n, 2), other(15n, 3), other(30n, 4), other(1n, 5)];
    expect(packInOrder(calls, 25n).map((group) => group.map((call) => call.gas))).toEqual([[10n, 10n], [15n], [30n], [1n]]);
  });
});

describe("planTransactions", () => {
  it("sends a small work in one transaction", () => {
    const pieces = [piece(9_000), piece(600), piece(900)];
    const rest = [other(manifestGas(1), 1), other(320_000n, 2), other(900_000n, 3), other(3_300_000n, 4)];
    const plan = planTransactions({ pieces, rest });
    expect(plan.pieces).toEqual([]);
    expect(plan.rest).toHaveLength(1);
    // The pieces come before the calls that read them.
    expect(plan.rest[0]!.slice(-4)).toEqual(rest);
    expect(totalGas(plan.rest[0]!)).toBeLessThanOrEqual(MAX_SIMULATED_GAS);
  });

  it("lets smaller pieces share a transaction up to the limit", () => {
    // Four pieces of 10,000 bytes, with no other call to ride with: two fit under one full piece's gas, a third does not.
    const pieces = [piece(10_000, 1), piece(10_000, 2), piece(10_000, 3), piece(10_000, 4)];
    const plan = planTransactions({ pieces, rest: [] });
    expect(plan.rest).toEqual([]);
    expect(plan.pieces).toEqual([
      [pieces[0], pieces[1]],
      [pieces[2], pieces[3]],
    ]);
    for (const group of plan.pieces) expect(totalGas(group)).toBeLessThanOrEqual(MAX_TX_GAS);
  });

  it("plans the first tester's 82,160-byte art as three art transactions and one last transaction", () => {
    const art = [piece(FULL_PIECE, 1), piece(FULL_PIECE, 2), piece(FULL_PIECE, 3), piece(8_435, 4)];
    const small = [piece(400, 5), piece(2_000, 6)];
    const rest = [other(manifestGas(4), 1), other(manifestGas(1), 2), other(manifestGas(1), 3), other(320_000n, 4), other(900_000n, 5), other(3_300_000n, 6), other(250_000n, 7)];
    const plan = planTransactions({ pieces: [...art, ...small], rest });
    // One full piece a transaction: no transaction is planned above the limit shown on Sepolia.
    expect(plan.pieces.map((group) => group.length)).toEqual([1, 1, 1]);
    for (const group of plan.pieces) expect(totalGas(group)).toBeLessThanOrEqual(MAX_TX_GAS);
    // The last piece and the small files ride with the last transaction.
    expect(plan.rest).toHaveLength(1);
    expect(plan.rest[0]).toEqual([art[3], ...small, ...rest]);
    expect(totalGas(plan.rest[0]!)).toBeLessThanOrEqual(MAX_SIMULATED_GAS);
  });

  it("sends pieces on their own when no other call is left", () => {
    const plan = planTransactions({ pieces: [piece(100)], rest: [] });
    expect(plan.pieces).toHaveLength(1);
    expect(plan.rest).toEqual([]);
  });
});

describe("batchRequest", () => {
  it("sends one call as itself", () => {
    const only = piece(10);
    expect(batchRequest([only])).toEqual(only.request);
    expect(batchRequest([only], { simulate: false })).toEqual({ ...only.request, simulate: false });
  });

  it("sends several calls through Multicall3, every one required", () => {
    const calls = [piece(10, 1), piece(20, 2)];
    const request = batchRequest(calls);
    expect(request.address).toBe(MULTICALL3);
    expect(request.functionName).toBe("aggregate3");
    const [inner] = request.args as [readonly { target: string; allowFailure: boolean; callData: Hex }[]];
    expect(inner.map((call) => call.target)).toEqual([STORE, STORE]);
    expect(inner.every((call) => !call.allowFailure)).toBe(true);
    expect(inner.map((call) => decodeFunctionData({ abi: contentStoreAbi, data: call.callData }).args)).toEqual([["0x00000001"], ["0x00000002"]]);
    expect(request.abi).toBe(multicall3Abi);
  });

  it("refuses an empty transaction and a batched call that carries ETH", () => {
    expect(() => batchRequest([])).toThrow();
    const paid = { gas: 1n, request: { ...piece(1).request, value: 1n } };
    expect(() => batchRequest([piece(2), paid])).toThrow("a batched call cannot carry ETH");
  });
});

describe("storageCalls", () => {
  const pointer = "0x00000000000000000000000000000000000000aa";

  function chain(stored: (hash: Hex) => boolean, registered: (fileId: Hex) => boolean | Error) {
    mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly [Hex] }) => {
      if (functionName === "chunkPointer") return Promise.resolve(stored(args[0]) ? pointer : zeroAddress);
      if (functionName === "fileInfo") {
        const answer = registered(args[0]);
        if (answer instanceof Error) return Promise.reject(answer);
        if (answer) return Promise.resolve({});
        const cause = new ContractFunctionRevertedError({ abi: contentStoreAbi, data: "0x", functionName: "fileInfo" });
        return Promise.reject(new BaseError("reverted", { cause }));
      }
      return Promise.reject(new Error(`unexpected read ${functionName}`));
    });
  }

  it("asks for every piece and the registration of a new file", async () => {
    const file = await toStoredFile(new Uint8Array(FULL_PIECE + 10).fill(7), "image/png");
    chain(() => false, () => false);
    const { pieces, manifests } = await storageCalls([{ file, onChain: true }]);
    expect(pieces).toHaveLength(2);
    expect(pieces.map((call) => call.gas)).toEqual([pieceGas(FULL_PIECE), pieceGas(10)]);
    expect(manifests).toHaveLength(1);
    expect(manifests[0]!.request.functionName).toBe("registerManifest");
    expect(manifests[0]!.gas).toBe(manifestGas(2));
  });

  it("asks only for the piece the chain does not hold, even when the file is registered", async () => {
    // The first tester's work: the file is registered, three pieces are stored, one never was.
    const bytes = new Uint8Array(FULL_PIECE * 2 + 5);
    bytes.fill(1, 0, FULL_PIECE);
    bytes.fill(2, FULL_PIECE, FULL_PIECE * 2);
    bytes.fill(3, FULL_PIECE * 2);
    const file = await toStoredFile(bytes, "image/png");
    const missing = file.chunkHashes[1]!;
    chain((hash) => hash !== missing, () => true);
    const { pieces, manifests } = await storageCalls([{ file, onChain: true }]);
    expect(manifests).toEqual([]);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]!.request.functionName).toBe("writeChunk");
    expect(pieces[0]!.gas).toBe(pieceGas(FULL_PIECE));
  });

  it("only registers a file kept off chain: none of its bytes is stored", async () => {
    const art = await toStoredFile(new Uint8Array(FULL_PIECE * 3).fill(9), "image/png");
    const record = await toStoredFile(new Uint8Array([1, 2, 3]), "application/json");
    chain(() => false, () => false);
    const { pieces, manifests } = await storageCalls([
      { file: art, onChain: false },
      { file: record, onChain: true },
    ]);
    expect(pieces).toHaveLength(1);
    expect(manifests).toHaveLength(2);
    // With the art off chain, everything fits one transaction whatever the art's size.
    const plan = planTransactions({ pieces, rest: [...manifests, other(3_300_000n, 1)] });
    expect(plan.pieces).toEqual([]);
    expect(plan.rest).toHaveLength(1);
  });

  it("stores a piece two files share once, and does not take a failed read for a missing file", async () => {
    const one = await toStoredFile(new Uint8Array([4, 4, 4]), "image/png");
    const two = await toStoredFile(new Uint8Array([4, 4, 4]), "text/plain");
    chain(() => false, () => false);
    await expect(storageCalls([{ file: one, onChain: true }, { file: two, onChain: true }])).resolves.toMatchObject({
      pieces: [expect.anything()],
      manifests: [expect.anything(), expect.anything()],
    });
    chain(() => false, () => new Error("rate limited"));
    await expect(storageCalls([{ file: one, onChain: true }])).rejects.toThrow("rate limited");
  });
});

describe("sendInRounds", () => {
  /** A chain that holds whatever was sent: each round plans what is still missing. */
  function run(pieces: PlannedCall[], rest: PlannedCall[]) {
    const done = new Set<PlannedCall>();
    const sent: PlannedCall[][] = [];
    const send = jest.fn((request: StreamTxRequest) => {
      const group = callsIn(request, [...pieces, ...rest]);
      sent.push(group);
      for (const call of group) done.add(call);
      return Promise.resolve({});
    });
    const build = jest.fn(() => Promise.resolve(rest.filter((call) => !done.has(call))));
    const plan = () =>
      Promise.resolve({
        pieces: pieces.filter((call) => !done.has(call)),
        outline: rest.filter((call) => !done.has(call)),
        build,
      });
    return { send, sent, build, plan, done };
  }

  it("stores the art first and stops there in pieces mode", async () => {
    const art = [piece(FULL_PIECE, 1), piece(FULL_PIECE, 2), piece(FULL_PIECE, 3)];
    const rest = [other(3_300_000n, 1)];
    const chain = run(art, rest);
    await expect(sendInRounds({ send: chain.send, mode: "pieces", plan: chain.plan })).resolves.toBe(true);
    expect(chain.sent).toEqual([[art[0]], [art[1]], [art[2]]]);
    // Nothing that needs a signature was built.
    expect(chain.build).not.toHaveBeenCalled();
    // A transaction above what the relay simulates is sent without the page's own simulation.
    expect(chain.send.mock.calls[0]![0]).toMatchObject({ simulate: false });
    // Run again, nothing is left to store.
    await expect(sendInRounds({ send: chain.send, mode: "pieces", plan: chain.plan })).resolves.toBe(false);
  });

  it("sends everything that is missing, the signed calls last and simulated", async () => {
    const art = [piece(FULL_PIECE, 1), piece(500, 2)];
    const rest = [other(320_000n, 1), other(3_300_000n, 2)];
    const chain = run(art, rest);
    await expect(sendInRounds({ send: chain.send, mode: "all", plan: chain.plan })).resolves.toBe(true);
    expect(chain.sent).toEqual([[art[0]], [art[1], ...rest]]);
    expect(chain.send.mock.calls[1]![0]).not.toHaveProperty("simulate");
    expect(chain.build).toHaveBeenCalledTimes(1);
  });

  it("resumes: a run whose art is stored sends only the last transaction", async () => {
    const art = [piece(FULL_PIECE, 1)];
    const rest = [other(320_000n, 1)];
    const chain = run(art, rest);
    chain.done.add(art[0]!);
    await expect(sendInRounds({ send: chain.send, mode: "all", plan: chain.plan })).resolves.toBe(true);
    expect(chain.sent).toEqual([rest]);
  });

  it("does not send the same transaction twice when a read lags behind it", async () => {
    const rest = [other(320_000n, 1)];
    let reads = 0;
    const send = jest.fn((_request: StreamTxRequest) => Promise.resolve({}));
    const plan = () => {
      reads += 1;
      // The first two reads after the send still show the call as missing.
      const missing = reads <= 3 ? rest : [];
      return Promise.resolve({ pieces: [], outline: missing, build: () => Promise.resolve(missing) });
    };
    await expect(sendInRounds({ send, mode: "all", plan, pauseMs: 0 })).resolves.toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(reads).toBe(4);
  });

  it("stops before dispatch if a changed gas estimate splits the planned transaction", async () => {
    const outline = [other(320_000n, 1), other(320_000n, 2)];
    const send = jest.fn();
    const build = async () => [other(MAX_SIMULATED_GAS, 1), other(320_000n, 2)];
    const plan = async () => ({ pieces: [], outline, build });
    await expect(sendInRounds({ send, mode: "all", plan })).rejects.toMatchObject({ errorName: "notSent" });
    expect(send).not.toHaveBeenCalled();
  });

  it("does not journal a signed request under the identity of a different plan", async () => {
    const outline = [other(320_000n, 1)];
    const send = jest.fn();
    const plan = async () => ({ pieces: [], outline, build: async () => [other(320_000n, 2)] });
    await expect(sendInRounds({ send, mode: "all", plan })).rejects.toMatchObject({ errorName: "notSent" });
    expect(send).not.toHaveBeenCalled();
  });

  it("counts stale reads toward the forty-round stop and can continue from fresh state", async () => {
    let reads = 0;
    const send = jest.fn(() => Promise.resolve({}));
    const plan = () => {
      reads += 1;
      const missing = reads > 40 ? [] : [other(320_000n, Math.ceil(reads / 2))];
      return Promise.resolve({ pieces: [], outline: missing, build: () => Promise.resolve(missing) });
    };
    const run = () => sendInRounds({ send, mode: "all", plan, pauseMs: 0 });
    await expect(run()).rejects.toMatchObject({ errorName: "batchLimit" });
    expect(reads).toBe(40);
    await expect(run()).resolves.toBe(false);
    expect(send).toHaveBeenCalledTimes(20);
  });

  it("signs nothing again while a read lags behind a signed transaction", async () => {
    // The outline names the signed call. Each build stands for a wallet prompt, and gives a request of its own.
    const outline: PlannedCall[] = [{ id: "start:0", gas: 3_300_000n, request: STAND_IN }];
    let reads = 0;
    let builds = 0;
    const build = jest.fn(() => {
      builds += 1;
      return Promise.resolve([{ ...other(3_300_000n, builds), id: "start:0" }]);
    });
    const send = jest.fn((_request: StreamTxRequest) => Promise.resolve({}));
    const plan = () => {
      reads += 1;
      // The first two reads after the send still show the start as missing.
      return Promise.resolve({ pieces: [], outline: reads <= 3 ? outline : [], build });
    };
    await expect(sendInRounds({ send, mode: "all", plan, pauseMs: 0 })).resolves.toBe(true);
    expect(build).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(reads).toBe(4);
  });

  it("sends no call twice when a read shows only part of the last transaction", async () => {
    const rest = [other(320_000n, 1), other(900_000n, 2)];
    let reads = 0;
    const send = jest.fn((_request: StreamTxRequest) => Promise.resolve({}));
    const plan = () => {
      reads += 1;
      // After the send, one read shows the first call and not yet the second.
      let missing: PlannedCall[] = [];
      if (reads === 1) missing = rest;
      else if (reads === 2) missing = [rest[1]!];
      return Promise.resolve({ pieces: [], outline: missing, build: () => Promise.resolve(missing) });
    };
    await expect(sendInRounds({ send, mode: "all", plan, pauseMs: 0 })).resolves.toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(reads).toBe(3);
  });

  it("refuses a stand-in call that has no name to know it by", async () => {
    const outline: PlannedCall[] = [{ gas: 3_300_000n, request: STAND_IN }];
    const plan = () => Promise.resolve({ pieces: [], outline, build: () => Promise.resolve(outline) });
    await expect(sendInRounds({ send: jest.fn(), mode: "all", plan })).rejects.toThrow("needs an id");
  });

  it("stops when the chain never shows the transaction it sent", async () => {
    const rest = [other(320_000n, 1)];
    const send = jest.fn((_request: StreamTxRequest) => Promise.resolve({}));
    const plan = () => Promise.resolve({ pieces: [], outline: rest, build: () => Promise.resolve(rest) });
    await expect(sendInRounds({ send, mode: "all", plan, pauseMs: 0 })).rejects.toMatchObject({ errorName: "batchStale" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("drops kept signatures when a contract refuses the last transaction, and keeps them after a wallet rejection", async () => {
    const rest = [other(320_000n, 1)];
    const plan = () => Promise.resolve({ pieces: [], outline: rest, build: () => Promise.resolve(rest) });
    const onRefusal = jest.fn();
    const refused = jest.fn((_request: StreamTxRequest) => Promise.reject(new StreamTxError("InvalidSignature")));
    await expect(sendInRounds({ send: refused, mode: "all", plan, onRefusal })).rejects.toThrow();
    expect(onRefusal).toHaveBeenCalledTimes(1);
    for (const name of ["rejected", "replaced", "outcomeUnknown"]) {
      onRefusal.mockClear();
      const notSent = jest.fn((_request: StreamTxRequest) => Promise.reject(new StreamTxError(name)));
      await expect(sendInRounds({ send: notSent, mode: "all", plan, onRefusal })).rejects.toThrow();
      expect(onRefusal).not.toHaveBeenCalled();
    }
  });
});
