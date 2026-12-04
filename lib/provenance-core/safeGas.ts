// Copied from 6529-Collections/6529-provenance-app src/safeGas.ts at commit f1349a4383b699dbcc6237e5faedb69796044acf.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import {
  decodeFunctionData,
  decodeFunctionResult,
  getAddress,
  hexToBigInt,
  isAddressEqual,
  numberToHex,
  pad,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { maxTransactionGas } from "./config/chains";
import {
  approvedHashSignature,
  decodeMultiSendTransactions,
  encodeExecTransaction,
  multiSendAbi,
  MULTISEND_CALL_ONLY_141,
  SAFE_THRESHOLD_SLOT,
  safeAbi,
  type SafeTx,
} from "./safe";
import { decodeRevert, withRetry } from "./simulate";

/**
 * Gas the limit adds for each signature the Safe's threshold asks for. The estimate runs one
 * owner's approval, which needs no ecrecover. On Sepolia at block 12,267,843, one owner's ECDSA
 * signature estimated 11,317 gas more than that owner's approval for the same 1-of-1 Safe batch.
 */
export const SAFE_SIGNATURE_GAS = 15_000n;

/** Percent `safeExecutionGas` adds to the estimate and the signatures by default. */
export const SAFE_GAS_MARGIN_PERCENT = 30;

/** How many times `safeExecutionGas` doubles a limit that fails its check before it gives up. */
const DOUBLINGS = 3;

export type SafeGasProblem = "behind" | "no-code" | "reverts" | "over-cap";

/** Thrown by `safeExecutionGas` when it cannot give a gas limit that executes the SafeTx. */
export class SafeGasError extends Error {
  constructor(
    message: string,
    readonly problem: SafeGasProblem,
    readonly block?: bigint | undefined,
  ) {
    super(message);
    this.name = "SafeGasError";
  }
}

export interface SafeExecutionGasOptions {
  /** The block to estimate on. By default the latest block, read with no cache. */
  blockNumber?: bigint;
  /**
   * The first block the estimate may use: the block of the receipt of a transaction the SafeTx
   * depends on, such as the registry's deployment. An endpoint whose latest block is earlier
   * would estimate against state without that transaction, so the call throws instead.
   */
  minBlock?: bigint;
  /** Percent added to the estimate and the signatures; `SAFE_GAS_MARGIN_PERCENT` (30) by default. */
  marginPercent?: number;
}

export interface SafeExecutionGas {
  /** The block every read, the estimate and the check used. */
  block: bigint;
  /** eth_estimateGas of execTransaction with one owner's approval and the threshold set to 1. */
  estimate: bigint;
  /** The Safe's threshold at `block`. */
  threshold: bigint;
  /** `threshold` times `SAFE_SIGNATURE_GAS`. */
  signatureGas: bigint;
  /** The gas limit to send execTransaction with. An eth_call at this limit executed the SafeTx. */
  gasLimit: bigint;
}

/** The calls a SafeTx makes that need code at their target: every call that carries data. */
function callsWithData(tx: SafeTx): { index: number; to: Address }[] {
  if (tx.operation === 1 && isAddressEqual(tx.to, MULTISEND_CALL_ONLY_141)) {
    const { functionName, args } = decodeFunctionData({ abi: multiSendAbi, data: tx.data });
    if (functionName !== "multiSend") throw new Error("The SafeTx's data is not multiSend(bytes).");
    return [
      { index: 0, to: tx.to },
      ...decodeMultiSendTransactions(args[0])
        .map((c, i) => ({ index: i + 1, to: c.to, data: c.data }))
        .filter((c) => c.data !== "0x"),
    ];
  }
  return tx.operation === 1 || tx.data !== "0x" ? [{ index: 0, to: tx.to }] : [];
}

/** The revert data an RPC error carries, from viem's error or any error in its cause chain. */
function revertData(e: unknown): Hex | undefined {
  for (let c = e as { data?: unknown; cause?: unknown } | undefined, i = 0; c && i < 8; i++) {
    if (typeof c.data === "string" && c.data.startsWith("0x")) return c.data as Hex;
    const nested = (c.data as { data?: unknown } | undefined)?.data;
    if (typeof nested === "string" && nested.startsWith("0x")) return nested as Hex;
    c = c.cause as typeof c;
  }
  return undefined;
}

function messageOf(e: unknown): string {
  const err = e as { details?: string; shortMessage?: string; message?: string };
  return (err.details ?? err.shortMessage ?? err.message ?? String(e)).split("\n")[0]!;
}

/**
 * A gas limit for executing a SafeTx: execTransaction through `safe`, as its signers will send it.
 *
 * Every read, the estimate and the check use one numbered block, the latest unless
 * `blockNumber` names one, and never an earlier block than `minBlock`. Every call that carries data,
 * and a delegatecall's target, must reach code at that block: a call to an address with no code
 * succeeds without running anything, so an estimate made before a registry's deployment is mined
 * prices the Safe's own work only, and the transaction reverts once the registry exists. Such a
 * SafeTx throws a SafeGasError with problem `no-code`. A call with no data, such as a transfer of
 * ETH, is not checked.
 *
 * The estimate is eth_estimateGas of the real execTransaction from the Safe's first owner, with
 * that owner's approval as the signature and the threshold overridden to 1, in the estimate and the
 * check only. The limit adds `SAFE_SIGNATURE_GAS` per signature of the real threshold, then
 * `marginPercent`. An eth_call at that limit, at the same block, must execute the SafeTx and
 * return true; a limit that fails is doubled, up to three times and never past the chain's cap
 * (`maxTransactionGas`). Under Glamsterdam a transaction can need a limit above the gas it uses,
 * so success at the limit is what counts.
 */
export async function safeExecutionGas(
  client: PublicClient,
  safe: Address,
  tx: SafeTx,
  o: SafeExecutionGasOptions = {},
): Promise<SafeExecutionGas> {
  const margin = o.marginPercent ?? SAFE_GAS_MARGIN_PERCENT;
  if (!Number.isSafeInteger(margin) || margin < 0 || margin > 1000)
    throw new RangeError(`marginPercent must be a whole number from 0 to 1000, not ${margin}.`);
  const block = o.blockNumber ?? (await withRetry(() => client.getBlockNumber({ cacheTime: 0 })));
  if (o.minBlock !== undefined && block < o.minBlock)
    throw new SafeGasError(
      `The endpoint's block ${block} is before block ${o.minBlock}, which the SafeTx depends on; estimate again once the endpoint has that block.`,
      "behind",
      block,
    );
  for (const c of callsWithData(tx)) {
    const code = await withRetry(() => client.getCode({ address: c.to, blockNumber: block }));
    if (!code || code === "0x")
      throw new SafeGasError(
        `${c.index === 0 ? "The SafeTx's target" : `Call ${c.index}'s target`} ${getAddress(c.to)} has no code at block ${block}. A call there runs nothing, so an estimate now leaves out the call's own gas, and the transaction reverts once the contract exists. Estimate after its deployment is mined.`,
        "no-code",
        block,
      );
  }
  const read = (functionName: "getOwners" | "getThreshold") =>
    withRetry(() => client.readContract({ address: safe, abi: safeAbi, functionName, blockNumber: block }));
  const owners = (await read("getOwners")) as readonly Address[];
  const threshold = (await read("getThreshold")) as bigint;
  const owner = owners[0];
  if (!owner) throw new SafeGasError(`The Safe ${safe} has no owners at block ${block}.`, "reverts", block);
  const call = { from: owner, to: safe, data: encodeExecTransaction(tx, approvedHashSignature(owner)) };
  const at = numberToHex(block);
  const overrides = { [safe]: { stateDiff: { [SAFE_THRESHOLD_SLOT]: pad("0x01", { size: 32 }) } } };
  let estimate: bigint;
  try {
    estimate = hexToBigInt(
      (await withRetry(() =>
        client.request({ method: "eth_estimateGas" as never, params: [call, at, overrides] as never }),
      )) as Hex,
    );
  } catch (e) {
    throw new SafeGasError(
      `execTransaction reverts at block ${block}: ${decodeRevert(revertData(e), messageOf(e))}`,
      "reverts",
      block,
    );
  }
  const signatureGas = threshold * SAFE_SIGNATURE_GAS;
  const cap = maxTransactionGas(await client.getChainId());
  let gasLimit = ((estimate + signatureGas) * BigInt(100 + margin)) / 100n;
  if (cap !== undefined && estimate + signatureGas > cap)
    throw new SafeGasError(
      `The SafeTx needs ${estimate + signatureGas} gas, over the chain's cap of ${cap}.`,
      "over-cap",
      block,
    );
  if (cap !== undefined && gasLimit > cap) gasLimit = cap;
  let last: string;
  for (let i = 0; ; i++) {
    const limit = gasLimit;
    try {
      const data = (await withRetry(() =>
        client.request({
          method: "eth_call" as never,
          params: [{ ...call, gas: numberToHex(limit) }, at, overrides] as never,
        }),
      )) as Hex;
      const ok = decodeFunctionResult({ abi: safeAbi, functionName: "execTransaction", data });
      if (ok) return { block, estimate, threshold, signatureGas, gasLimit: limit };
      last = "execTransaction returned false: a call in the SafeTx failed";
    } catch (e) {
      last = decodeRevert(revertData(e), messageOf(e));
    }
    if (i === DOUBLINGS || (cap !== undefined && limit >= cap)) break;
    gasLimit = cap !== undefined && limit * 2n > cap ? cap : limit * 2n;
  }
  throw new SafeGasError(
    `execTransaction does not execute at block ${block} with ${gasLimit} gas: ${last}`,
    "reverts",
    block,
  );
}
