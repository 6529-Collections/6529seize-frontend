// Copied from 6529-Collections/6529-provenance-app src/safeInfo.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import {
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  type Address,
  type PublicClient,
} from "viem";
import { safeAbi } from "./safe";
import { withRetry } from "./simulate";

export interface SafeInfo {
  address: Address;
  version?: string | undefined;
  owners: Address[];
  threshold: number;
  nonce: bigint;
}

/**
 * Reads a Safe's owners, threshold and nonce, all at one block: `blockNumber`, or the latest block,
 * read with no cache. Returns undefined when the address is not a Safe: it holds no code, or the
 * Safe's read functions revert. Each read is retried on a lagging, busy or unreachable endpoint,
 * whose servers can be at different blocks; a transport error that persists throws, so the caller
 * retries instead of treating a Safe as an ordinary account.
 */
export async function readSafe(
  client: PublicClient,
  address: Address,
  blockNumber?: bigint,
): Promise<SafeInfo | undefined> {
  // Separate "latest" reads can land on different blocks, giving owners and a nonce that never
  // held together.
  const block = blockNumber ?? (await withRetry(() => client.getBlockNumber({ cacheTime: 0 })));
  const code = await withRetry(() => client.getCode({ address, blockNumber: block }));
  if (!code || code === "0x") return undefined;
  try {
    const [owners, threshold, nonce] = await Promise.all([
      withRetry(() =>
        client.readContract({ address, abi: safeAbi, functionName: "getOwners", blockNumber: block }),
      ),
      withRetry(() =>
        client.readContract({ address, abi: safeAbi, functionName: "getThreshold", blockNumber: block }),
      ),
      withRetry(() =>
        client.readContract({ address, abi: safeAbi, functionName: "nonce", blockNumber: block }),
      ),
    ]);
    let version: string | undefined;
    try {
      version = await withRetry(() =>
        client.readContract({ address, abi: safeAbi, functionName: "VERSION", blockNumber: block }),
      );
    } catch {
      version = undefined;
    }
    return { address, version, owners: [...owners], threshold: Number(threshold), nonce };
  } catch (e) {
    // A revert or an empty return means the contract is not a Safe; anything else is retried.
    if (
      e instanceof ContractFunctionExecutionError &&
      (e.cause instanceof ContractFunctionRevertedError || e.cause instanceof ContractFunctionZeroDataError)
    )
      return undefined;
    throw e;
  }
}
