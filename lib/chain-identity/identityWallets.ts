import type { ApiIdentity } from "@/generated/models/ApiIdentity";

type IdentityWallets = Pick<ApiIdentity, "primary_wallet" | "wallets">;

/**
 * Whether `wallet` is one of the identity's wallets: its primary wallet or a
 * listed wallet, the set auth checks a signed-in wallet against
 * (`isProfileForAddress`).
 */
export const isIdentityWallet = (
  identity: IdentityWallets,
  wallet: string
): boolean =>
  [identity.primary_wallet, ...(identity.wallets ?? []).map((w) => w.wallet)]
    .filter((candidate): candidate is string => typeof candidate === "string")
    .some(
      (candidate) =>
        candidate.trim() !== "" &&
        candidate.trim().toLowerCase() === wallet.toLowerCase()
    );
