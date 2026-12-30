import {
  ChainMismatchError, ContractFunctionExecutionError, encodeFunctionData, parseAbi,
  TransactionExecutionError, type Hex, type TransactionReceipt,
} from "viem";
import { sepolia } from "viem/chains";

import { sendCreation } from "@/components/stream-sepolia/sendCreation";
import { StreamTxError, type TxRequest } from "@/components/stream-sepolia/sendStreamTx";
import { ReplacementPending } from "@/lib/stream/replacementPending";
import { replacementFor } from "@/lib/stream/creationStatus";
import { requestDigest } from "@/lib/stream/streamTx";
import { getStreamClient, STREAM_CHAIN } from "@/lib/stream/clientSource";

jest.mock("@wagmi/core", () => ({
  ConnectorNotConnectedError: class extends Error {},
  ConnectorUnavailableReconnectingError: class extends Error {},
  ConnectorAccountNotFoundError: class extends Error {},
  ConnectorChainMismatchError: class extends Error {},
}));

jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: jest.fn(),
  STREAM_CHAIN: { id: 11155111 },
}));

const account = "0x1111111111111111111111111111111111111111";
const target = "0x2222222222222222222222222222222222222222";
const instance = "0x3333333333333333333333333333333333333333";
const hash: Hex = `0x${"44".repeat(32)}`;
const other: Hex = `0x${"55".repeat(32)}`;
const blockHash: Hex = `0x${"66".repeat(32)}`;
const abi = parseAbi(["function createCollection(string name, bytes32 identity)", "function deploy(bytes32 salt, bytes config)"]);
const collection = { abi, address: target, functionName: "createCollection", args: ["Test only", other] } as const;
const receipt = { transactionHash: hash, from: account, to: target, status: "success", blockHash, blockNumber: 10n };
const transaction = {
  chainId: STREAM_CHAIN.id, hash, blockNumber: 10n, blockHash, nonce: 42,
  from: account, to: target, value: 0n, input: encodeFunctionData(collection),
};

function setup() {
  const client = {
    getChainId: jest.fn().mockResolvedValue(STREAM_CHAIN.id),
    getTransaction: jest.fn().mockResolvedValue(transaction),
    getTransactionReceipt: jest.fn().mockResolvedValue(receipt),
    waitForTransactionReceipt: jest.fn().mockResolvedValue(receipt),
    simulateContract: jest.fn().mockResolvedValue({}),
    getGasPrice: jest.fn().mockRejectedValue(new Error("fee unavailable")),
    getBlockNumber: jest.fn().mockResolvedValue(10n),
    getBlock: jest.fn().mockResolvedValue({ baseFeePerGas: 10n, number: 10n, hash: blockHash }),
    getTransactionCount: jest.fn().mockResolvedValue(4),
  };
  jest.mocked(getStreamClient).mockReturnValue(client as unknown as ReturnType<typeof getStreamClient>);
  const write = jest.fn().mockResolvedValue(hash);
  const checkWallet = jest.fn();
  const run = (request: TxRequest = collection, calls?: readonly string[]) => sendCreation({
    request, account, writeContractAsync: write, onState: jest.fn(),
  }, { instance, calls, checkWallet });
  return { client, write, checkWallet, run };
}

const original = Object.getOwnPropertyDescriptor(navigator, "locks");
beforeEach(() => {
  const held = new Set<string>();
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: {
      async request(name: string, { ifAvailable }: LockOptions, callback: (lock: object | null) => Promise<TransactionReceipt>) {
        expect(ifAvailable).toBe(true);
        if (held.has(name)) return callback(null);
        held.add(name);
        try {
          return await callback({});
        } finally {
          held.delete(name);
        }
      },
    },
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  if (original) Object.defineProperty(navigator, "locks", original);
  else Reflect.deleteProperty(navigator, "locks");
  localStorage.clear();
});

it.each(["wrongAccount", "chain"] as const)("returns the verified receipt if the wallet changes after sending (%s)", async (reason) => {
  const { client, checkWallet, run, write } = setup();
  client.waitForTransactionReceipt.mockImplementationOnce(async () => {
    checkWallet.mockImplementation(() => { throw new StreamTxError(reason); });
    return receipt;
  });
  await expect(run()).resolves.toMatchObject(receipt);
  await expect(run()).rejects.toMatchObject({ errorName: reason });
  await expect(setup().run()).rejects.toMatchObject({ errorName: "batchStale", hash });
  expect(write).toHaveBeenCalledTimes(1);
});

it("does not submit shared collection creation a second time on stale reads across remounts", async () => {
  const first = setup();
  await expect(first.run()).resolves.toMatchObject(receipt);
  expect(first.write).toHaveBeenCalledTimes(1);
  expect(first.write.mock.calls[0]![0]).not.toHaveProperty("maxPriorityFeePerGas");
  const saved = localStorage.getItem(localStorage.key(0)!);
  expect(saved).toContain(hash);
  expect(saved).not.toContain("Test only");
  expect(saved).not.toContain(account);
  expect(saved).not.toContain(transaction.input);
  const next = setup();
  await expect(next.run()).rejects.toMatchObject({ errorName: "batchStale", hash });
  expect(next.write).not.toHaveBeenCalled();
});

it("releases a request stopped before wagmi could obtain the connector", async () => {
  const { ConnectorNotConnectedError } = await import("@wagmi/core");
  const { write, run } = setup();
  write.mockRejectedValueOnce(new ConnectorNotConnectedError());
  await expect(run()).rejects.toMatchObject({ errorName: "notSent" });
  await run();
  expect(write).toHaveBeenCalledTimes(2);
});

it("does not infer a safe retry from a provider's error name", async () => {
  const { write, run } = setup();
  write.mockRejectedValueOnce(Object.assign(new Error(), { name: "ConnectorNotConnectedError" }));
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown" });
  await expect(setup().run()).rejects.toMatchObject({ errorName: "creationUnknown" });
  expect(write).toHaveBeenCalledTimes(1);
});

it("holds the pre-hash reservation across back, reload and a lost wallet response", async () => {
  const { write, run } = setup();
  write.mockRejectedValueOnce(new Error("disconnected after wallet opened"));
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown" });
  await expect(setup().run()).rejects.toMatchObject({ errorName: "creationUnknown" });
  expect(write).toHaveBeenCalledTimes(1);
});

it("fails closed on concurrent tabs and never queues a stale request", async () => {
  const { write, run } = setup();
  const first = run();
  await expect(run()).rejects.toMatchObject({ errorName: "creationBusy" });
  await first;
  expect(write).toHaveBeenCalledTimes(1);
});

it("blocks a direct retry of one call from an earlier unresolved batch", async () => {
  const { write, run } = setup();
  write.mockRejectedValueOnce(new Error("offline"));
  await expect(run(collection, ["another", requestDigest(collection)])).rejects.toMatchObject({ errorName: "creationUnknown" });
  await expect(run(collection)).rejects.toMatchObject({ errorName: "creationUnknown" });
  expect(write).toHaveBeenCalledTimes(1);
});

it("does not let a new salt bypass an unconfirmed deployment", async () => {
  const { write, run } = setup();
  write.mockRejectedValue(new Error("lost response"));
  for (const salt of [hash, other]) {
    await expect(run({ address: target, abi, functionName: "deploy", args: [salt, "0x"] })).rejects.toMatchObject({ errorName: "creationUnknown" });
  }
  expect(write).toHaveBeenCalledTimes(1);
});

it("refuses duplicate call identities even inside the first request", async () => {
  const { write, run } = setup();
  await expect(run(collection, ["repeat", "repeat"])).rejects.toMatchObject({ errorName: "notSent" });
  expect(write).not.toHaveBeenCalled();
});

it("protects every call of a batch, even after regrouping without simulation", async () => {
  const { write, run, client } = setup();
  const request = { ...collection, simulate: false };
  await run(request, ["one", "two"]);
  await expect(run(request, ["three", "two"])).rejects.toMatchObject({ errorName: "batchStale", hash });
  await expect(run(request, ["one"])).rejects.toMatchObject({ errorName: "batchStale", hash });
  expect(client.simulateContract).not.toHaveBeenCalled();
  expect(write).toHaveBeenCalledTimes(1);
});

it.each([
  { hash: other }, { blockHash: other }, { blockNumber: 11n }, { from: instance },
  { to: instance }, { chainId: 1 }, { input: "0x" }, { value: 1n },
])("never releases an attempt on a stale or mismatched transaction %#", async (change) => {
  const { write, run, client } = setup();
  await run();
  client.getTransactionReceipt.mockResolvedValue({ ...receipt, status: "reverted" });
  client.getTransaction.mockResolvedValue({ ...transaction, ...change });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
});

it.each([
  { number: 10n, hash: other },
  { number: 11n, hash: blockHash },
  null,
  new Error("block outside relay window"),
])("keeps the same attempt pending when its transaction and receipt agree but the block is unverified %#", async (block) => {
  const { write, run, client } = setup();
  client.waitForTransactionReceipt.mockResolvedValueOnce({ ...receipt, status: "reverted" });
  await expect(run()).rejects.toMatchObject({ errorName: "failed", hash });
  const key = localStorage.key(0) ?? "";
  const saved = localStorage.getItem(key);
  expect(saved).toContain(hash);
  const retry = setup();
  retry.client.getTransactionReceipt.mockResolvedValue({ ...receipt, status: "reverted" });
  if (block instanceof Error) retry.client.getBlock.mockRejectedValueOnce(block);
  else retry.client.getBlock.mockResolvedValueOnce(block);
  await expect(retry.run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(retry.client.getBlock).toHaveBeenCalledWith({ blockNumber: receipt.blockNumber });
  expect(localStorage.getItem(key)).toBe(saved);
  expect(write).toHaveBeenCalledTimes(1);
  expect(retry.write).not.toHaveBeenCalled();
});

it("keeps an unconfirmed send pending when its block changes before the first receipt check", async () => {
  const { write, run, client } = setup();
  client.getBlock.mockResolvedValue({ number: 10n, hash: other });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(client.getBlock).toHaveBeenCalledWith({ blockNumber: receipt.blockNumber });
  client.getTransactionReceipt.mockResolvedValue({ ...receipt, status: "reverted" });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
});

it("allows a later deliberate retry only after a verified revert", async () => {
  const { write, run, client } = setup();
  client.waitForTransactionReceipt.mockResolvedValueOnce({ ...receipt, status: "reverted" });
  await expect(run()).rejects.toMatchObject({ errorName: "failed", hash });
  client.getTransactionReceipt.mockRejectedValueOnce(new Error("read failed"));
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
  client.getTransactionReceipt.mockResolvedValueOnce({ ...receipt, status: "reverted" });
  await expect(run()).resolves.toMatchObject(receipt);
  expect(write).toHaveBeenCalledTimes(2);
});

it("does not reserve calls refused in simulation or explicitly rejected by the wallet", async () => {
  const { write, run, client } = setup();
  client.simulateContract.mockRejectedValueOnce(new Error("refused"));
  await expect(run()).rejects.toMatchObject({ errorName: "notSent" });
  write.mockRejectedValueOnce({ cause: { code: 4001 } });
  await expect(run()).rejects.toMatchObject({ errorName: "rejected" });
  await expect(run()).resolves.toMatchObject(receipt);
  expect(write).toHaveBeenCalledTimes(2);
});

it("revalidates the old revert after simulation, before the wallet or reservation", async () => {
  const { write, run, client } = setup();
  const reverted = { ...receipt, status: "reverted" };
  client.waitForTransactionReceipt.mockResolvedValueOnce(reverted);
  await expect(run()).rejects.toMatchObject({ errorName: "failed", hash });
  const key = localStorage.key(0)!;
  const before = localStorage.getItem(key);
  client.getTransactionReceipt.mockResolvedValueOnce(reverted);
  client.simulateContract.mockImplementationOnce(async () => {
    client.getBlock.mockResolvedValue({ baseFeePerGas: 10n, number: 10n, hash: other });
    return {};
  });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem(key)).toBe(before);
});

it("releases a viem chain mismatch before dispatch but never trusts a provider error name", async () => {
  const { write, run } = setup();
  const mismatch = new ChainMismatchError({ chain: sepolia, currentChainId: 1 });
  const failure = new TransactionExecutionError(mismatch, { account: null, chain: sepolia });
  write.mockRejectedValueOnce(new ContractFunctionExecutionError(failure, { abi, functionName: "createCollection", args: [...collection.args] }));
  await expect(run()).rejects.toMatchObject({ errorName: "chain" });
  write.mockRejectedValueOnce({ cause: { name: "ChainMismatchError" } });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown" });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown" });
  expect(write).toHaveBeenCalledTimes(2);
});

it("retries a refused reservation rollback under lock and rechecks the previous batch", async () => {
  const { run, write, client } = setup();
  const reverted = { ...receipt, status: "reverted" };
  client.waitForTransactionReceipt.mockResolvedValueOnce(reverted);
  await expect(run(collection, ["a"])).rejects.toMatchObject({ errorName: "failed" });
  const key = localStorage.key(0)!;
  const before = localStorage.getItem(key);
  client.getTransactionReceipt.mockResolvedValueOnce(reverted);
  write.mockImplementationOnce(async () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
    throw Object.assign(new Error("rejected"), { code: 4001 });
  });
  await expect(run(collection, ["a", "b"])).rejects.toMatchObject({ errorName: "retryStorage" });
  expect(localStorage.getItem(key)).not.toBe(before);
  client.getTransactionReceipt.mockRejectedValueOnce(new Error("offline"));
  await expect(run(collection, ["a"])).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(localStorage.getItem(key)).toBe(before);
  expect(write).toHaveBeenCalledTimes(2);
  await expect(run(collection, ["b"])).resolves.toEqual(receipt);
});

it("never rolls back another tab's newer hashless reservation for the same intent", async () => {
  const { run, write } = setup();
  write.mockImplementationOnce(async () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => { throw new Error("offline"); });
    throw Object.assign(new Error("rejected"), { code: 4001 });
  });
  await expect(run()).rejects.toMatchObject({ errorName: "retryStorage" });
  const key = localStorage.key(0)!;
  const newer = localStorage.getItem(key)!.replace(/"reservation":"0x[a-f0-9]+"/, '"reservation":"' + other + '"');
  expect(newer).not.toEqual(localStorage.getItem(key));
  localStorage.setItem(key, newer);
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown" });
  expect(localStorage.getItem(key)).toBe(newer);
  expect(write).toHaveBeenCalledTimes(1);
});

it("returns the explorer hash when saving it fails, retaining the original reservation", async () => {
  const { run, write } = setup();
  write.mockImplementationOnce(async () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
    return hash;
  });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash: undefined });
  expect(write).toHaveBeenCalledTimes(1);
});

it.each(["repriced", "cancelled"])("rechecks the %s candidate on reload after an unavailable block", async (reason) => {
  const { run, write, client } = setup();
  const cancel = reason === "cancelled";
  const replacement = { ...transaction, hash: other, to: cancel ? account : target, input: cancel ? "0x" : transaction.input };
  const mined = { ...receipt, transactionHash: other, to: replacement.to, status: cancel ? "success" : "reverted" };
  client.waitForTransactionReceipt.mockImplementationOnce(({ onReplaced }) => {
    onReplaced({ reason, transaction: replacement, replacedTransaction: transaction });
    client.getBlock.mockRejectedValueOnce(new Error("temporary outage"));
    return Promise.resolve(mined);
  });
  client.getTransaction.mockResolvedValue(replacement);
  client.getTransactionReceipt.mockResolvedValue(mined);
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
  const next = setup();
  let nonce = 43;
  next.client.getTransaction.mockImplementation(async ({ hash: id }) => id === other ? { ...replacement, nonce } : transaction);
  next.client.getTransactionReceipt.mockImplementation(async ({ hash: id }) => id === other ? mined : null);
  await expect(next.run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(next.write).not.toHaveBeenCalled();
  nonce = transaction.nonce;
  await expect(next.run()).resolves.toMatchObject(receipt);
  expect(next.write).toHaveBeenCalledTimes(1);
});

it("retains the original hash if a different transaction consumes the nonce", async () => {
  const { write, run, client } = setup();
  client.waitForTransactionReceipt.mockImplementationOnce(({ onReplaced }) => {
    onReplaced({ reason: "replaced", transaction: { hash: other } });
    return Promise.resolve({ ...receipt, transactionHash: other, status: "reverted" });
  });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  client.getTransactionReceipt.mockRejectedValueOnce(new Error("unknown transaction"));
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
});

it.each(["cancelled", "reverted"])("accepts only verified %s displacement and rechecks before an explicit retry", async (kind) => {
  const { write, run, client } = setup();
  const to = kind === "cancelled" ? account : target;
  const replacement = { ...transaction, hash: other, nonce: 42, input: "0x", to };
  const mined = { ...receipt, transactionHash: other, to, status: kind === "cancelled" ? "success" : "reverted" };
  client.waitForTransactionReceipt.mockImplementationOnce(({ onReplaced }) => {
    onReplaced({
      reason: kind === "cancelled" ? kind : "replaced",
      transaction: replacement,
      replacedTransaction: { ...transaction, nonce: 42 },
    });
    return Promise.resolve(mined);
  });
  client.getTransaction.mockResolvedValue(replacement);
  client.getTransactionReceipt.mockResolvedValue(mined);
  await expect(run()).rejects.toMatchObject({ errorName: "replaced", hash });
  expect(write).toHaveBeenCalledTimes(1);
  client.getBlock.mockResolvedValueOnce({ number: receipt.blockNumber, hash: other });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash: other });
  expect(write).toHaveBeenCalledTimes(1);
  client.getTransaction.mockResolvedValueOnce({ ...replacement, blockHash: hash });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash: other });
  expect(write).toHaveBeenCalledTimes(1);
  client.getTransaction.mockResolvedValueOnce(replacement).mockResolvedValue(transaction);
  await expect(run()).resolves.toMatchObject(receipt);
  expect(write).toHaveBeenCalledTimes(2);
});

it.each([9, 42])("does not unlock for a different successful call with nonce %i", async (nonce) => {
  const { write, run, client } = setup();
  const replacement = { ...transaction, hash: other, nonce, input: "0xdeadbeef" };
  const mined = { ...receipt, transactionHash: other };
  client.waitForTransactionReceipt.mockImplementationOnce(({ onReplaced }) => {
    onReplaced({ reason: "replaced", transaction: replacement, replacedTransaction: { ...transaction, nonce: 42 } });
    return Promise.resolve(mined);
  });
  client.getTransaction.mockResolvedValue(replacement);
  client.getTransactionReceipt.mockResolvedValue(mined);
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
});

it.each([undefined, { ...transaction, nonce: 43 }, { ...transaction, from: target }])(
  "keeps the original hash on an unproven speed-up %#",
  async (original) => {
    const { write, run, client } = setup();
    client.waitForTransactionReceipt.mockImplementationOnce(({ onReplaced }) => {
      onReplaced({ reason: "repriced", transaction: { hash: other }, replacedTransaction: original });
      return Promise.resolve({ ...receipt, transactionHash: other, status: "reverted" });
    });
    client.getTransaction.mockResolvedValue({ ...transaction, hash: other });
    await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
    await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
    expect(write).toHaveBeenCalledTimes(1);
  }
);

it("rechecks the exact original when its speed-up lost its block", async () => {
  const { write, run, client } = setup();
  const replacement = { ...transaction, hash: other };
  const mined = { ...receipt, transactionHash: other };
  client.waitForTransactionReceipt.mockImplementationOnce(({ onReplaced }) => {
    onReplaced({ reason: "repriced", transaction: replacement, replacedTransaction: transaction });
    client.getBlock.mockRejectedValueOnce(new Error("offline"));
    return Promise.resolve(mined);
  });
  client.getTransaction.mockResolvedValueOnce(replacement);
  const error = await run().catch((failure: Error) => failure);
  expect(error).toMatchObject({ errorName: "creationUnknown", hash });
  if (!(error instanceof Error)) throw new Error("expected an unresolved speed-up");
  expect(replacementFor(error)).toEqual({ hash: other, nonce: 42, repriced: true });
  const reverted = { ...receipt, status: "reverted" };
  client.getTransaction.mockImplementation(async ({ hash: id }) => id === other ? replacement : transaction);
  client.getTransactionReceipt.mockImplementation(async ({ hash: id }) => id === other ? mined : reverted);
  // Neither receipt is canonical.
  client.getBlock.mockResolvedValueOnce({ number: 10n, hash: other }).mockResolvedValueOnce({ number: 10n, hash: other });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
  // Only the original has a matching canonical block.
  client.getBlock.mockResolvedValueOnce({ number: 10n, hash: other });
  await expect(run()).resolves.toMatchObject(receipt);
  expect(write).toHaveBeenCalledTimes(2);
});

it("accepts a speed-up only for this exact transaction and follows the new hash on reload", async () => {
  const { write, run, client } = setup();
  const replacement = { ...receipt, transactionHash: other };
  client.waitForTransactionReceipt.mockImplementationOnce(({ onReplaced }) => {
    onReplaced({ reason: "repriced", transaction: { hash: other }, replacedTransaction: transaction });
    return Promise.resolve(replacement);
  });
  client.getTransaction.mockResolvedValue({ ...transaction, hash: other });
  client.getTransactionReceipt.mockResolvedValue(replacement);
  await expect(run()).resolves.toEqual(replacement);
  await expect(run()).rejects.toMatchObject({ errorName: "batchStale", hash: other });
  expect(write).toHaveBeenCalledTimes(1);
});

it("keeps the submitted hash after a displaced confirmation", async () => {
  const { write, run, client } = setup();
  client.getTransaction.mockResolvedValue({ ...transaction, blockHash: other });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);
});

it("rechecks account and network right before dispatch", async () => {
  const { write, run, checkWallet, client } = setup();
  checkWallet.mockImplementationOnce(() => undefined).mockImplementationOnce(() => { throw new StreamTxError("wrongAccount"); });
  await expect(run()).rejects.toMatchObject({ errorName: "wrongAccount" });
  client.getChainId.mockResolvedValueOnce(1);
  await expect(run()).rejects.toMatchObject({ errorName: "chain" });
  expect(write).not.toHaveBeenCalled();
});

it("requires locking and persistent storage before any wallet dispatch", async () => {
  const { write, run } = setup();
  jest.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
  await expect(run()).rejects.toMatchObject({ errorName: "retryStorage" });
  Reflect.deleteProperty(navigator, "locks");
  await expect(run()).rejects.toMatchObject({ errorName: "retryStorage" });
  expect(write).not.toHaveBeenCalled();
});

it.each(["cancelled", "failed"])("preserves a late %s replacement through a missing receipt and reorg", async (reason) => {
  const { client, write, run } = setup();
  const submitted = { ...transaction, from: account, to: target } as const;
  const to = reason === "cancelled" ? account : target;
  const candidate = { ...transaction, to, hash: other, input: "0x" };
  client.waitForTransactionReceipt.mockRejectedValueOnce(new ReplacementPending(submitted, other));
  client.getTransaction.mockResolvedValue(candidate);
  client.getTransactionReceipt.mockRejectedValue(new Error("not indexed"));
  await expect(run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(write).toHaveBeenCalledTimes(1);

  const next = setup();
  const mined = { ...receipt, transactionHash: other, to, status: reason === "cancelled" ? "success" : "reverted" };
  next.client.getTransaction.mockImplementation(async ({ hash: id }) => id === other ? candidate : transaction);
  next.client.getTransactionReceipt.mockImplementation(async ({ hash: id }) => id === other ? mined : null);
  next.client.getBlock.mockResolvedValueOnce({ number: 10n, hash: other });
  await expect(next.run()).rejects.toMatchObject({ errorName: "creationUnknown", hash });
  expect(next.write).not.toHaveBeenCalled();
  await expect(next.run()).resolves.toMatchObject(receipt);
  expect(next.write).toHaveBeenCalledTimes(1);
});
