import { z } from "zod";
import type { Hex } from "viem";
import type { ApiCompletedIdentity } from "@/generated/models/ApiCompletedIdentity";
import { toProfileIdentitySegment } from "@/helpers/profile-identity-segment";
import { publicEnv } from "@/config/env";
import { commonApiFetch } from "@/services/api/common-api";

const word = z
  .string()
  .regex(/^0x(?!0{64}$)[a-f0-9]{64}$/)
  .transform((v) => v as Hex);
const count = z.number().int().safe().nonnegative();
const projection = z.object({
  chain_id: word,
  network: word,
  root: word,
  height: count.positive(),
  finalized_height: count,
  created_height: count.positive(),
  rep: z.number().int().safe(),
  cic: z.number().int().safe(),
  level: count.nullable(),
});
export type CompletedIdentity = z.output<typeof projection>;

// Public display only. Strip unknown fields before crossing the RSC boundary.
// The API checks the current alias and refuses conflicting site mappings.
export async function readCompletedIdentity(
  user: string,
  signal?: AbortSignal
): Promise<CompletedIdentity> {
  const segment = toProfileIdentitySegment(user);
  if (
    !segment ||
    !/^(?:[a-z0-9_]{3,15}|0x(?!0{40}$)[a-f0-9]{40}|0x(?!0{64}$)[a-f0-9]{64})$/.test(
      segment
    )
  )
    throw new Error("Invalid identity");
  const read = projection.parse(
    await commonApiFetch<ApiCompletedIdentity>({
      endpoint: `identities/${segment}/completed`,
      signal,
      includeWalletAuth: false,
      cache: "no-store",
      errorMode: "structured",
    })
  );
  const network = publicEnv.NEXT_PUBLIC_CHAIN_NETWORK_ID?.trim().toLowerCase();
  if (
    (network && read.network !== network) ||
    read.created_height > read.height ||
    read.finalized_height > read.height ||
    (/^0x[a-f0-9]{64}$/.test(segment) && segment !== read.chain_id)
  )
    throw new Error("Inconsistent identity read");
  return read;
}
