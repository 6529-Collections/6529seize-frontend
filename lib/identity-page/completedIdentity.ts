import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { Hex } from "viem";
import type { ApiCompletedIdentity } from "@/generated/models/ApiCompletedIdentity";
import { isKnownHandle } from "@/helpers/chainHandle";
import { toProfileIdentitySegment } from "@/helpers/profile-identity-segment";
import { publicEnv } from "@/config/env";
import { commonApiFetch } from "@/services/api/common-api";
import type { CompletedIdentity } from "./completedIdentitySchema";

export type { CompletedIdentity } from "./completedIdentitySchema";

// Public display only. Strip unknown fields before crossing the RSC boundary.
// The API checks the current alias and refuses conflicting site mappings.
export async function readCompletedIdentity(
  user: string,
  signal?: AbortSignal
): Promise<CompletedIdentity> {
  const segment = toProfileIdentitySegment(user);
  if (
    !segment ||
    (!isKnownHandle(segment) &&
      !/^0x(?!0+$)(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(segment))
  )
    throw new Error("Invalid identity");
  const [response, { projection }] = await Promise.all([
    commonApiFetch<ApiCompletedIdentity>({
      endpoint: `identities/${segment}/completed`,
      signal,
      includeWalletAuth: false,
      cache: "no-store",
      errorMode: "structured",
    }),
    import("./completedIdentitySchema"),
  ]);
  const read = projection.parse(response);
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

// A missing preview can mean withdrawal, a conflicting alias or a new site
// binding. Only the last case should trigger a fresh server profile lookup.
export async function matchesPublishedIdentity(
  user: string,
  principal: Hex,
  signal: AbortSignal
): Promise<boolean> {
  const segment = toProfileIdentitySegment(user);
  if (!segment) return false;
  try {
    const site = await commonApiFetch<ApiIdentity>({
      endpoint: `identities/${segment}`,
      includeWalletAuth: false,
      cache: "no-store",
      errorMode: "structured",
      signal,
    });
    return Boolean(site.id) && site.chain_id?.toLowerCase() === principal;
  } catch {
    return false;
  }
}
