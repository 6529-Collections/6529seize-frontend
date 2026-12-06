import { describeError, isStreamSdkError } from "@6529-collections/stream-sdk";
import {
  BaseError,
  ContractFunctionRevertedError,
  WaitForTransactionReceiptTimeoutError,
  type Abi,
  type Address,
  type Hex,
  type TransactionReceipt,
} from "viem";

import { getStreamClient, STREAM_CHAIN } from "@/lib/stream/clientSource";
import { streamErrorName } from "@/lib/stream/errorNames";

export interface TxRequest {
  readonly address: Address;
  readonly abi: Abi;
  readonly functionName: string;
  readonly args?: readonly unknown[] | undefined;
  readonly value?: bigint | undefined;
}

export type TxPhase = "idle" | "wallet" | "pending" | "slow" | "done" | "error";

export interface TxState {
  readonly phase: TxPhase;
  readonly hash?: Hex | undefined;
  /** A contract error name, "rejected", "chain", or "failed". */
  readonly error?: string | undefined;
}

/** A failed send: the error name, and the hash when the transaction reached the chain. */
export class StreamTxError extends Error {
  constructor(
    readonly errorName: string,
    readonly hash?: Hex | undefined
  ) {
    super(errorName);
  }
}

/** The SDK's own error codes that have a name on the error lines. */
const SDK_CODE_NAMES: Partial<Record<string, string>> = {
  HISTORY_UNAVAILABLE: "historyUnavailable",
  WRONG_CHAIN: "chain",
};

/**
 * The contract error name a failed call carries; "rejected", "chain" or
 * "failed" otherwise. The SDK's `describeError` reads the wallet's refusal,
 * the SDK's own error code and the called contract's error name; a revert
 * inside another contract is decoded against every Stream ABI.
 */
export function errorNameOf(error: unknown): string {
  if (error instanceof StreamTxError) return error.errorName;
  // Named errors a create step throws before sending anything (CreateRunError).
  if (error instanceof Error && "errorName" in error && typeof error.errorName === "string") return error.errorName;
  const described = describeError(error);
  const sdkName = isStreamSdkError(error) ? SDK_CODE_NAMES[error.code] : undefined;
  if (sdkName) return sdkName;
  if (error instanceof BaseError) return viemErrorName(error, described);
  // A plain error (a read or a check failed) means nothing reached the chain.
  return "notSent";
}

/** Viem names it when the RPC says so; reth-style RPCs answer "EVM error: OutOfFunds". */
function isInsufficientFunds(error: BaseError): boolean {
  if (error.walk((cause) => (cause as Error).name === "InsufficientFundsError")) return true;
  return /insufficient funds|OutOfFunds|exceeds (the )?balance/i.test(`${error.message} ${error.details}`);
}

/** The error name of a viem error that reached the wallet or the chain. */
function viemErrorName(error: BaseError, described: ReturnType<typeof describeError>): string {
  if (described.userRejected) return "rejected";
  if (isInsufficientFunds(error)) return "insufficientFunds";
  if (error.name === "ChainMismatchError" || error.walk((cause) => (cause as Error).name === "ChainMismatchError")) {
    return "chain";
  }
  if (described.contractError) return described.contractError;
  const reverted = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
  if (reverted instanceof ContractFunctionRevertedError) {
    // The called contract's ABI may not hold the error (it reverted in another contract): decode against all of them.
    return streamErrorName(reverted.raw) ?? reverted.reason ?? "failed";
  }
  if (/user rejected|user denied/i.test(error.message)) return "rejected";
  return "failed";
}

type WriteContract = (parameters: never) => Promise<Hex>;

const SLOW_AFTER_MS = 90_000;
/** After a failed receipt read, the next one waits this long. */
const RECEIPT_RETRY_MS = 3_000;

/**
 * Waits for a sent transaction's receipt without giving up: after a while it
 * reports "slow" and keeps waiting. A read that fails (a rate-limited RPC, a
 * dropped connection) says nothing about the transaction, so it asks again.
 */
async function waitForReceipt(hash: Hex, onState: (state: TxState) => void): Promise<TransactionReceipt> {
  const client = getStreamClient();
  for (;;) {
    try {
      return await client.waitForTransactionReceipt({ hash, timeout: SLOW_AFTER_MS });
    } catch (error) {
      if (error instanceof WaitForTransactionReceiptTimeoutError) onState({ phase: "slow", hash });
      else await new Promise((resolve) => setTimeout(resolve, RECEIPT_RETRY_MS));
    }
  }
}

/**
 * Simulates (so a refusal shows before the wallet opens), sends through the
 * wallet, then waits for the block without giving up: after a while it reports
 * "slow" and keeps waiting, because a transaction that is late is not failed.
 * A transaction that reverts on chain is simulated again at its block to name
 * the reason. Resolves once the read node has reached the receipt's block, so
 * a refetch right after sees the new state.
 */
export async function sendStreamTx(args: {
  readonly account: Address;
  readonly request: TxRequest;
  readonly writeContractAsync: WriteContract;
  readonly onState: (state: TxState) => void;
}): Promise<TransactionReceipt> {
  const { account, request, onState } = args;
  const client = getStreamClient();
  const call = {
    account,
    address: request.address,
    abi: request.abi,
    functionName: request.functionName,
    args: request.args ?? [],
    value: request.value,
  };
  onState({ phase: "wallet" });
  try {
    await client.simulateContract(call as never);
  } catch (error) {
    // A refused simulation sends nothing: say why if the error names it, else that nothing was sent.
    const name = errorNameOf(error);
    throw new StreamTxError(name === "failed" ? "notSent" : name);
  }
  const hash = await args.writeContractAsync({ ...call, chainId: STREAM_CHAIN.id } as never);
  onState({ phase: "pending", hash });
  const receipt = await waitForReceipt(hash, onState);
  if (receipt.status !== "success") {
    let name = "failed";
    try {
      await client.simulateContract({ ...call, blockNumber: receipt.blockNumber } as never);
    } catch (error) {
      name = errorNameOf(error);
    }
    throw new StreamTxError(name, hash);
  }
  for (let attempt = 0; attempt < 10; attempt++) {
    if ((await client.getBlockNumber().catch(() => receipt.blockNumber)) >= receipt.blockNumber) break;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  onState({ phase: "done", hash });
  return receipt;
}
