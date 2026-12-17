import type { Hex } from "viem";
import { z } from "zod";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { expectedNetworkId } from "@/lib/chain-identity/operation";

const word = z
  .string()
  .regex(/^0x(?!0{64}$)[a-f0-9]{64}$/i)
  .toLowerCase();
const height = z.number().int().positive().safe();
const stamp = z.object({
  at: z.literal("head"),
  height,
  headHeight: height,
  network: word,
  root: word,
});

class ChangedHead extends Error {}

export type ValidatorStateRead = (
  key: Hex
) => Promise<Awaited<ReturnType<typeof chainGateway.getStateAtHead>>["data"]>;

/** A fresh guard per attempt, shared by all wallets and all their keys. */
function guardedRead(signal?: AbortSignal): ValidatorStateRead {
  const expected = expectedNetworkId();
  let head: z.infer<typeof stamp> | undefined;
  return async (key) => {
    const { read, data } = await chainGateway.getStateAtHead(key, signal);
    const current = stamp.parse(read);
    if (
      data.key.toLowerCase() !== key ||
      current.height !== current.headHeight ||
      (expected && current.network !== expected) ||
      (head && current.network !== head.network)
    ) {
      throw new Error("Inconsistent validator state");
    }
    if (
      head &&
      (current.height !== head.height || current.root !== head.root)
    ) {
      throw new ChangedHead("Validator head changed during the read");
    }
    head = current;
    return data;
  };
}

/**
 * A completed block can be replaced at the same height. Retry the entire
 * join once on movement and let a failed refresh keep the prior query data.
 */
export async function atValidatorHead<T>(
  run: (read: ValidatorStateRead) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  try {
    return await run(guardedRead(signal));
  } catch (error) {
    if (!(error instanceof ChangedHead) || signal?.aborted) throw error;
    return run(guardedRead(signal));
  }
}
