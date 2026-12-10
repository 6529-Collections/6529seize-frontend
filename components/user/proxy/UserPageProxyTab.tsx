"use client";

import { useAuth } from "@/components/auth/authContext";
import UserPageProxyTdh from "@/components/user/proxy-tdh/UserPageProxyTdh";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnProfileRoute } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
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
  const locale = useBrowserLocale();
  const { connectedProfile } = useAuth();
  const isOwn = isOwnProfileRoute({
    connectedProfile,
    handleOrWallet: profile.handle ?? profile.primary_wallet,
  });
  return (
    <div className="tw-space-y-12">
      {getChainGatewayUrl() !== null && <UserPageProxyTdh profile={profile} />}
      {isOwn && (
        <section
          aria-labelledby="older-proxies-heading"
          data-testid="older-proxies"
        >
          <h2
            id="older-proxies-heading"
            className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-100"
          >
            {t(locale, "user.proxy.older.heading")}
          </h2>
          <p className="tw-mb-0 tw-mt-1.5 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "user.proxy.older.intro")}
          </p>
          <UserPageProxy profile={profile} />
        </section>
      )}
    </div>
  );
}
