// Copied from 6529-Collections/6529-provenance-app src/current.ts at commit a26e9965d4b9d143a54e0cfe5bf5b14a6efd5981.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import type { Address, Hex, PublicClient } from "viem";
import { provenanceRegistryAbi as abi } from "./abi/provenanceRegistry";
import { blockFor, isRevert } from "./read";
import { readBuild, revertErrorName, type Version } from "./registry";

/** Why a subject has no current version: the error the registry reverts with. */
export type NoCurrentReason = "UnknownSubject" | "SubjectIsDeleted" | "NoCurrentVersion";

const NO_CURRENT: ReadonlySet<string> = new Set(["UnknownSubject", "SubjectIsDeleted", "NoCurrentVersion"]);

export type CurrentVersionRead = {
  /** `findCurrent`, or `current` on a known build without `findCurrent` (test builds 1 to 3). */
  method: "findCurrent" | "current";
  /** The block every call read. */
  block: bigint;
  /** The contract calls made, the final `getVersion` included. */
  calls: number;
} & (
  | { status: "found"; version: Version }
  | { status: "none"; reason: NoCurrentReason }
  | { status: "incomplete"; resumeAt: number }
);

export interface CurrentVersionOptions {
  /** Versions one `findCurrent` call reads at most. Default 1000, about 2.5 million gas. */
  window?: number | undefined;
  /** `findCurrent` calls before the read stops with status `incomplete`. Default 16. */
  maxCalls?: number | undefined;
  /** The version `findCurrent` starts at: 0, the default, for the latest, or an `incomplete` read's `resumeAt`. */
  fromVersion?: number | undefined;
  blockNumber?: bigint | undefined;
}

/** The default `window` of `readCurrentVersion`. */
export const CURRENT_VERSION_WINDOW = 1000;

/**
 * A subject's current version, the newest one not deleted, with a bound on the gas of each call.
 * Every call reads one block: `blockNumber`, or the finalized block when the read starts (the
 * latest for a client set to read it, `readBlockTag`).
 *
 * On a registry of a build with `findCurrent`, and on code that matches no known build, it calls
 * `findCurrent(subjectId, fromVersion, window)`; while that returns version 0 with a `resumeAt`
 * other than 0, it calls again from `resumeAt`, at most `maxCalls` calls in all. It then reads the
 * version it found with `getVersion`. On a known build without `findCurrent` (test builds 1 to 3)
 * the read is one `current` call, whose gas grows with the deleted versions above the live one,
 * and `window`, `maxCalls` and `fromVersion` do not apply.
 *
 * Status `none` gives the registry's reason: `UnknownSubject`, `SubjectIsDeleted` or
 * `NoCurrentVersion`. `findCurrent` returning (0, 0), every version down to 1 read and none live,
 * is `NoCurrentVersion` too. Status `incomplete` means the `maxCalls` calls found no live version;
 * to go on, pass its `resumeAt` as `fromVersion` with the same `blockNumber`. Any other failure,
 * such as a dropped request or an RPC gas cap, throws. Code that matches no known build and
 * reverts `findCurrent` without a named error throws an error that says so.
 */
export async function readCurrentVersion(
  client: PublicClient,
  address: Address,
  subjectId: Hex,
  o: CurrentVersionOptions = {},
): Promise<CurrentVersionRead> {
  const window = o.window ?? CURRENT_VERSION_WINDOW;
  const maxCalls = o.maxCalls ?? 16;
  if (!Number.isInteger(window) || window < 1 || window > 0xffffffff)
    throw new Error(`window ${window} is not an integer from 1 to 2^32 - 1`);
  if (!Number.isInteger(maxCalls) || maxCalls < 1)
    throw new Error(`maxCalls ${maxCalls} is not a positive integer`);
  const start = o.fromVersion ?? 0;
  if (!Number.isInteger(start) || start < 0 || start > 0xffffffff)
    throw new Error(`fromVersion ${start} is not an integer from 0 to 2^32 - 1`);
  const block = await blockFor(client, o.blockNumber);
  const build = await readBuild(client, address, block);
  const read = { address, abi, blockNumber: block } as const;
  const reason = (e: unknown): NoCurrentReason => {
    const name = revertErrorName(e);
    if (name !== undefined && NO_CURRENT.has(name)) return name as NoCurrentReason;
    throw e;
  };

  if (build !== undefined && !build.findCurrent) {
    const base = { method: "current", block, calls: 1 } as const;
    try {
      const version = await client.readContract({ ...read, functionName: "current", args: [subjectId] });
      return { ...base, status: "found", version };
    } catch (e) {
      return { ...base, status: "none", reason: reason(e) };
    }
  }

  let from = start;
  let calls = 0;
  while (calls < maxCalls) {
    calls++;
    let version: number;
    let resumeAt: number;
    try {
      [version, resumeAt] = await client.readContract({
        ...read,
        functionName: "findCurrent",
        args: [subjectId, from, window],
      });
    } catch (e) {
      // Code that matches no known build is read as if it had findCurrent. Code without it reverts
      // with no named error, which says more to a caller than the raw revert.
      if (build === undefined && isRevert(e) && revertErrorName(e) === undefined)
        throw new Error(
          `The code at ${address} matches no known build and reverted findCurrent without a named error, as code without findCurrent does.`,
          { cause: e },
        );
      return { method: "findCurrent", block, calls, status: "none", reason: reason(e) };
    }
    if (version !== 0) {
      const found = await client.readContract({
        ...read,
        functionName: "getVersion",
        args: [subjectId, version],
      });
      return { method: "findCurrent", block, calls: calls + 1, status: "found", version: found };
    }
    if (resumeAt === 0)
      return { method: "findCurrent", block, calls, status: "none", reason: "NoCurrentVersion" };
    from = resumeAt;
  }
  return { method: "findCurrent", block, calls, status: "incomplete", resumeAt: from };
}
