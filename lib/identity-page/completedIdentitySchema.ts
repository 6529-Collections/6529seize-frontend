import type { Hex } from "viem";
import * as z from "zod";

const word = z
  .string()
  .regex(/^0x(?!0{64}$)[a-f0-9]{64}$/)
  .transform((v) => v as Hex);
const count = z.number().int().nonnegative();
export const projection = z.object({
  chain_id: word,
  network: word,
  root: word,
  height: count.positive(),
  finalized_height: count,
  created_height: count.positive(),
  rep: z.number().int(),
  cic: z.number().int(),
  level: count.nullable(),
});
export type CompletedIdentity = z.output<typeof projection>;
