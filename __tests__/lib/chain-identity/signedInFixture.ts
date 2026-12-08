import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { IDENTITY_WALLET } from "./joinFixture";

/** A wallet the signed-in identity doesn't list: the account switched to. */
export const SWITCHED_WALLET = "0x00000000000000000000000000000000000000ee";
/** The out-of-date identity's primary wallet, which the chain's doesn't have. */
export const STALE_PRIMARY = "0x00000000000000000000000000000000000000ff";

const listing = (wallets: readonly string[]) =>
  wallets.map((wallet) => ({ wallet, display: wallet, tdh: 0 }));

/** The identity 6529.io shows as signed in: tester_one, with this wallet. */
export const SIGNED_IN = {
  id: "c0ffee00-0000-4000-8000-000000000001",
  handle: "tester_one",
  display: "tester_one",
  primary_wallet: IDENTITY_WALLET,
  wallets: listing([IDENTITY_WALLET]),
} as unknown as ApiIdentity;

/** What 6529.io answers for a wallet it has no identity for. */
export const STAND_IN = {
  id: null,
  handle: null,
  display: IDENTITY_WALLET,
  primary_wallet: IDENTITY_WALLET,
  wallets: listing([IDENTITY_WALLET]),
} as unknown as ApiIdentity;

/**
 * 6529.io's identity for this wallet while it is behind the chain: another
 * id, handle and primary wallet than the node's identity for the wallet.
 */
export const STALE = {
  id: "5ca1ab1e-0000-4000-8000-000000000002",
  handle: "old_name",
  display: "old_name",
  primary_wallet: STALE_PRIMARY,
  wallets: listing([STALE_PRIMARY, IDENTITY_WALLET]),
} as unknown as ApiIdentity;

/** useAuth's signed-in state, as the signer check reads it. */
export const signedInAs = (
  connectedProfile: ApiIdentity | null,
  more: Readonly<Record<string, unknown>> = {}
): Record<string, unknown> => ({
  connectedProfile,
  fetchingProfile: false,
  activeProfileProxy: null,
  ...more,
});

/**
 * The signer check's refusals: the signed-in state, the wallet's current
 * account, and the sentence the page shows.
 */
export const REFUSALS: ReadonlyArray<
  readonly [
    name: string,
    auth: Record<string, unknown>,
    account: string,
    reason: string,
  ]
> = [
  [
    "a proxy",
    signedInAs(SIGNED_IN, { activeProfileProxy: { id: "proxy-1" } }),
    IDENTITY_WALLET,
    "A proxy can't act on the 6529 Network. Switch back to your own identity, then try again.",
  ],
  [
    "no signed-in identity",
    signedInAs(null),
    IDENTITY_WALLET,
    "Sign in to 6529.io, then try again.",
  ],
  [
    "a signed-in identity still loading",
    signedInAs(null, { fetchingProfile: true }),
    IDENTITY_WALLET,
    "Your identity is still loading. Try again in a moment.",
  ],
  [
    "a wallet switched away from the one 6529.io loaded",
    signedInAs(SIGNED_IN),
    SWITCHED_WALLET,
    "Your wallet is on 0x0000…00ee, which isn't one of tester_one's wallets. Switch your wallet to one of tester_one's, then try again.",
  ],
];
