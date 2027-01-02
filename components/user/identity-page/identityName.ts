import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { displayHandle } from "@/helpers/chainHandle";

/** The name the identity page says: the handle, else its display or wallet. */
export function identityName(profile: ApiIdentity): string {
  const names = [
    profile.handle && displayHandle(profile.handle),
    profile.display,
    profile.primary_wallet,
    profile.wallets?.[0]?.wallet,
  ];
  return (
    names.find(
      (name): name is string => typeof name === "string" && name !== ""
    ) ?? ""
  );
}
