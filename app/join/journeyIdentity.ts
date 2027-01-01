import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { NETWORK_IDENTITY_HREF } from "@/components/user/utils/set-up-profile/UserSetUpProfileCta";

export const getProfileRouteIdentity = (
  profile: ApiIdentity | null,
  address: string | undefined
): string | null => {
  const primaryWallet = profile?.primary_wallet;
  return (
    profile?.normalised_handle ??
    profile?.handle ??
    primaryWallet?.toLowerCase() ??
    address?.toLowerCase() ??
    null
  );
};

export const getProfileHref = (
  profile: ApiIdentity | null,
  address: string | undefined,
  chainIdentityActive = true
): string => {
  if (profile) {
    const routeIdentity = getProfileRouteIdentity(profile, address);
    if (routeIdentity) {
      return `/${routeIdentity}`;
    }
  }
  if (chainIdentityActive) {
    return NETWORK_IDENTITY_HREF;
  }
  const routeIdentity = getProfileRouteIdentity(profile, address);
  return routeIdentity ? `/${routeIdentity}` : NETWORK_IDENTITY_HREF;
};
