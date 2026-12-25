import { describeError, isStreamSdkError } from "@6529-collections/stream-sdk";
import {
  BaseError,
  ContractFunctionRevertedError,
  type Abi,
  type Address,
  type Hex,
  type TransactionReceipt,
} from "viem";

import { getStreamClient, STREAM_CHAIN } from "@/lib/stream/clientSource";
import { streamErrorName } from "@/lib/stream/errorNames";

import { feeHeadroom, TransactionGoneError, waitForOutcome, type Replacement, type SentTransaction, type WaitClient } from "./txWait";

export interface TxRequest {
  readonly address: Address;
  readonly abi: Abi;
  readonly functionName: string;
  readonly args?: readonly unknown[] | undefined;
  readonly value?: bigint | undefined;
  /**
   * False skips the page's own simulation. Only for a transaction that stores
   * art pieces and nothing else: it can use more gas than the site's relay
   * simulates, and storing a piece has no refusal to show. The wallet still
   * estimates it.
   */
  readonly simulate?: boolean | undefined;
}

/**
 * "underpriced": sent, and the network fee is now above what it offers.
 * "slow": sent a while ago and not included yet.
 */
export type TxPhase = "idle" | "wallet" | "pending" | "slow" | "underpriced" | "done" | "error";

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

/** The fees to suggest to the wallet, or none when the network's fee cannot be read (the wallet then decides alone). */
async function suggestedFees(): Promise<{ maxFeePerGas: bigint; maxPriorityFeePerGas: bigint } | null> {
  const client = getStreamClient();
  const [block, gasPrice] = await Promise.all([
    client.getBlock({ blockTag: "latest" }).catch(() => null),
    client.getGasPrice().catch(() => null),
  ]);
  return feeHeadroom({ baseFee: block?.baseFeePerGas, gasPrice });
}

/**
 * Simulates (so a refusal shows before the wallet opens), sends through the
 * wallet with room for the network fee to double, then waits for the block.
 * While it waits it says why (see `waitForOutcome`), and it stops waiting once
 * the transaction can no longer be followed. A transaction the node saw
 * replaced by another call fails with "replaced". When only the account's
 * nonce shows it is gone, or nothing reports it any more, it fails with
 * "outcomeUnknown": the wallet may have sent the same call again at a higher
 * fee, and that copy may have gone through. A speed-up the node saw counts as
 * this transaction. A transaction that reverts on chain is simulated
 * again at its block to name the reason. Resolves once the read node has
 * reached the receipt's block, so a refetch right after sees the new state.
 */
export async function sendStreamTx(args: {
  readonly account: Address;
  readonly request: TxRequest;
  readonly writeContractAsync: WriteContract;
  readonly checkReplacement?: (replacement: Replacement) => Promise<void>;
  readonly checkReceipt?: (receipt: TransactionReceipt, hash: Hex, reprice?: Replacement) => Promise<void>;
  readonly onState: (state: TxState) => void;
  /** Asks the sending wallet for a transaction the site's node has not seen. */
  readonly walletTransaction?: ((hash: Hex) => Promise<SentTransaction | null>) | undefined;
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
  if (request.simulate !== false) {
    try {
      await client.simulateContract(call as never);
    } catch (error) {
      // A refused simulation sends nothing: say why if the error names it, else that nothing was sent.
      const name = errorNameOf(error);
      throw new StreamTxError(name === "failed" ? "notSent" : name);
    }
  }
  const [fees, nonceBefore] = await Promise.all([
    suggestedFees(),
    // The lowest nonce the transaction can have, for a wait in which neither the node nor the wallet reports it.
    client.getTransactionCount({ address: account, blockTag: "latest" }).catch(() => null),
  ]);
  const sentHash = await args.writeContractAsync({ ...call, chainId: STREAM_CHAIN.id, ...(fees ?? {}) } as never);
  onState({ phase: "pending", hash: sentHash });
  let outcome: Awaited<ReturnType<typeof waitForOutcome>>;
  try {
    outcome = await waitForOutcome({
      client: client as unknown as WaitClient,
      hash: sentHash,
      account,
      fromWallet: args.walletTransaction,
      nonceBefore,
      stopAfterMs: args.checkReceipt ? 300_000 : undefined,
      onPhase: (phase) => onState({ phase, hash: sentHash }),
    });
  } catch (error) {
    if (error instanceof TransactionGoneError) {
      if (error.replacement) await args.checkReplacement?.(error.replacement);
      throw new StreamTxError(error.certain ? "replaced" : "outcomeUnknown", sentHash);
    }
    throw error;
  }
  const { receipt, hash } = outcome;
  await args.checkReceipt?.(receipt, hash, outcome.reprice);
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
