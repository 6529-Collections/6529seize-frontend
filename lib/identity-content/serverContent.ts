import type { Hex } from "viem";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { readIdentityContent, type IdentityContent } from "./profileContent";

/** How long the page waits for the document before it renders without it. */
const SERVER_READ_MS = 1200;

/**
 * The identity's profile document as the server reads it for the page, so
 * the header's server HTML already has the document's About and colours
 * and nothing moves after hydration. Null when this build reads no chain,
 * the identity names no document, the read takes over 1.2 s or anything
 * fails: the browser then reads it after hydration.
 */
export async function readServerIdentityContent(
  profile: ApiIdentity
): Promise<IdentityContent | null> {
  if (getChainGatewayUrl() === null) {
    return null;
  }
  const signal = AbortSignal.timeout(SERVER_READ_MS);
  try {
    // A profile with no primary wallet throws here, and reads nothing.
    const wallet = profile.primary_wallet.toLowerCase();
    if (wallet === "") {
      return null;
    }
    const identity = await chainGateway.getIdentityByWallet(
      wallet as Hex,
      signal
    );
    return identity === null
      ? null
      : await readIdentityContent(identity, signal);
  } catch {
    return null;
  }
}
