"use client";

import { useAuth } from "@/components/auth/authContext";
import UserPageProxyTdh from "@/components/user/proxy-tdh/UserPageProxyTdh";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import UserPageProxy from "./UserPageProxy";

/**
 * The identity page's Proxy tab. Proxy TDH comes first, read from the 6529
 * Network where this build has a gateway, for every visitor. On your own
 * identity, the older 6529.io proxies follow, so you can still accept,
 * reject or revoke them.
 */
export default function UserPageProxyTab({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const { connectedProfile } = useAuth();
  const isOwn = isOwnIdentity(connectedProfile, profile);
  const showsProxyTdh = getChainGatewayUrl() !== null;
  return (
    <div className="tw-space-y-12">
      {showsProxyTdh && <UserPageProxyTdh profile={profile} />}
      {isOwn && (
        <UserPageProxy profile={profile} hideWhenEmpty={showsProxyTdh} />
      )}
    </div>
  );
}
