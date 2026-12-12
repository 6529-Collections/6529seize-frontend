import type { ApiIdentity } from "@/generated/models/ApiIdentity";

/** The identity's primary wallet in lower case; 6529.io can leave it out. */
export function primaryWalletOf(profile: ApiIdentity): string | null {
  const primary = profile.primary_wallet as string | null | undefined;
  return typeof primary === "string" && primary !== ""
    ? primary.toLowerCase()
    : null;
}

/** The identity's wallets, its primary first. */
export function walletsOf(profile: ApiIdentity): string[] {
  const primary = primaryWalletOf(profile);
  const all = (profile.wallets ?? []).map((wallet) =>
    wallet.wallet.toLowerCase()
  );
  return [...new Set([...(primary ? [primary] : []), ...all])];
}
