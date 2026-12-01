// Copied from 6529-Collections/6529-provenance-app src/read.ts at commit 09b2e54d6ac0e7c6aa9b5e7ada6d270d4af43a52.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
// Helpers the registry readers share: batched reads through Multicall3 at one block, and argument
// checks. Not exported from the package.
import {
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  type Address,
  type PublicClient,
} from "viem";
import { provenanceRegistryAbi as abi } from "./abi/provenanceRegistry";
import { legacyGetReleaseAbi } from "./abi/legacy";

/** Calls per eth_call through Multicall3. The public Sepolia endpoint caps a call at 50M gas. */
export const MULTICALL_CHUNK = 100;

// Every read takes an optional block number. Reads made in several calls, such as a page of
// subjects and then their versions, give one consistent state only when they share a block.
export async function multi<T>(
  client: PublicClient,
  contracts: readonly {
    address: Address;
    abi: typeof abi | typeof legacyGetReleaseAbi;
    functionName: string;
    args?: readonly unknown[];
  }[],
  blockNumber?: bigint,
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < contracts.length; i += MULTICALL_CHUNK) {
    const chunk = contracts.slice(i, i + MULTICALL_CHUNK);
    const res = await client.multicall({
      contracts: chunk as never,
      allowFailure: false,
      batchSize: 0,
      ...(blockNumber === undefined ? {} : { blockNumber }),
    });
    out.push(...(res as T[]));
  }
  return out;
}

export type Call = {
  address: Address;
  abi: typeof abi | typeof legacyGetReleaseAbi;
  functionName: string;
  args?: readonly unknown[];
};

// Like multi, for calls 0 to count - 1 made by `make`: each chunk's calls are built when it is sent,
// so a long list never sits in memory as call objects.
export async function multiRange<T>(
  client: PublicClient,
  count: number,
  make: (i: number) => Call,
  blockNumber?: bigint,
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < count; i += MULTICALL_CHUNK) {
    const n = Math.min(MULTICALL_CHUNK, count - i);
    out.push(
      ...(await multi<T>(
        client,
        Array.from({ length: n }, (_, k) => make(i + k)),
        blockNumber,
      )),
    );
  }
  return out;
}

export const at = (blockNumber: bigint | undefined) => (blockNumber === undefined ? {} : { blockNumber });

/** Throws a RangeError unless `n` is a safe integer of at least `min`. */
export function checkCount(name: string, n: number, min: number): number {
  if (!Number.isSafeInteger(n) || n < min)
    throw new RangeError(`${name} must be a whole number of at least ${min}, not ${n}.`);
  return n;
}

/** Appends one at a time: a spread passes every element as an argument, and a long one overflows. */
export function append<T>(out: T[], items: readonly T[]): void {
  for (const x of items) out.push(x);
}

// One block for a read made of several calls: the given block, or the latest block when the read starts.
export const blockFor = async (client: PublicClient, blockNumber: bigint | undefined): Promise<bigint> =>
  blockNumber ?? (await client.getBlockNumber({ cacheTime: 0 }));

// A revert or an empty return means the call is not supported; anything else, such as a dropped
// request, is an error the caller retries.
export function isRevert(e: unknown): boolean {
  return (
    e instanceof ContractFunctionExecutionError &&
    (e.cause instanceof ContractFunctionRevertedError || e.cause instanceof ContractFunctionZeroDataError)
  );
}
