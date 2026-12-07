// Copied from 6529-Collections/6529-provenance-app src/read.ts at commit a26e9965d4b9d143a54e0cfe5bf5b14a6efd5981.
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
import { readBlockNumber } from "./client";

/** Calls per eth_call through Multicall3. The public Sepolia endpoint caps a call at 50M gas. */
export const MULTICALL_CHUNK = 100;

/** Calls in flight at once on a chain with no Multicall3 the client knows of. */
const SINGLE_CALLS_IN_FLIGHT = 8;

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
  const block = await blockFor(client, blockNumber);
  // A chain the client has no Multicall3 address for, such as one makeClient builds for an unlisted
  // chain ID, is read one eth_call per call, at the same block.
  if (client.chain?.contracts?.multicall3?.address === undefined) {
    for (let i = 0; i < contracts.length; i += SINGLE_CALLS_IN_FLIGHT) {
      const chunk = contracts.slice(i, i + SINGLE_CALLS_IN_FLIGHT);
      const res = await Promise.all(
        chunk.map((c) => client.readContract({ ...c, blockNumber: block } as never) as Promise<T>),
      );
      out.push(...res);
    }
    return out;
  }
  for (let i = 0; i < contracts.length; i += MULTICALL_CHUNK) {
    const chunk = contracts.slice(i, i + MULTICALL_CHUNK);
    const res = await client.multicall({
      contracts: chunk as never,
      allowFailure: false,
      batchSize: 0,
      blockNumber: block,
    });
    out.push(...(res as T[]));
  }
  return out;
}

export type Settled<T> = { status: "success"; result: T } | { status: "failure"; error: Error };

// Like multi, but a call that fails gives its error in place of a result, and the rest still run.
export async function multiSettled<T>(
  client: PublicClient,
  contracts: readonly Call[],
  blockNumber?: bigint,
): Promise<Settled<T>[]> {
  const out: Settled<T>[] = [];
  const block = await blockFor(client, blockNumber);
  if (client.chain?.contracts?.multicall3?.address === undefined) {
    for (let i = 0; i < contracts.length; i += SINGLE_CALLS_IN_FLIGHT) {
      const chunk = contracts.slice(i, i + SINGLE_CALLS_IN_FLIGHT);
      const res = await Promise.allSettled(
        chunk.map((c) => client.readContract({ ...c, blockNumber: block } as never) as Promise<T>),
      );
      for (const r of res)
        out.push(
          r.status === "fulfilled"
            ? { status: "success", result: r.value }
            : { status: "failure", error: r.reason as Error },
        );
    }
    return out;
  }
  for (let i = 0; i < contracts.length; i += MULTICALL_CHUNK) {
    const res = await client.multicall({
      contracts: contracts.slice(i, i + MULTICALL_CHUNK) as never,
      allowFailure: true,
      batchSize: 0,
      blockNumber: block,
    });
    out.push(...(res as Settled<T>[]));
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
  const block = await blockFor(client, blockNumber);
  for (let i = 0; i < count; i += MULTICALL_CHUNK) {
    const n = Math.min(MULTICALL_CHUNK, count - i);
    out.push(
      ...(await multi<T>(
        client,
        Array.from({ length: n }, (_, k) => make(i + k)),
        block,
      )),
    );
  }
  return out;
}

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

// One block for a read made of several calls: the given block, or, when the read starts, the
// finalized block, or the latest for a client set to read it (readBlockTag in client.ts).
export const blockFor = async (client: PublicClient, blockNumber: bigint | undefined): Promise<bigint> =>
  blockNumber ?? (await readBlockNumber(client));

// A revert or an empty return means the call is not supported; anything else, such as a dropped
// request, is an error the caller retries.
export function isRevert(e: unknown): boolean {
  return (
    e instanceof ContractFunctionExecutionError &&
    (e.cause instanceof ContractFunctionRevertedError || e.cause instanceof ContractFunctionZeroDataError)
  );
}
