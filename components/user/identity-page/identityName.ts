import type { ApiIdentity } from "@/generated/models/ApiIdentity";

/** The name the identity page says: the handle, else its display or wallet. */
export function identityName(profile: ApiIdentity): string {
  return (
    profile.handle ??
    profile.display ??
    profile.primary_wallet ??
    profile.wallets?.[0]?.wallet ??
    ""
  );
}
