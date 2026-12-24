"use client";

import { useConnectedWallet } from "@/components/auth/useConnectedWallet";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { isIdentityWallet } from "@/lib/chain-identity/identityWallets";

/**
 * By the active profile in the profile menu: the connected wallet, which is
 * the one that signs, and whether it belongs to that profile.
 */
export default function ActiveProfileWallet({
  profile,
  className = "",
}: {
  readonly profile: ApiIdentity | null;
  readonly className?: string;
}) {
  const locale = useBrowserLocale();
  const { wallet, isPending } = useConnectedWallet();
  if (isPending) {
    return null;
  }
  const isMismatch =
    wallet !== undefined &&
    profile !== null &&
    !isIdentityWallet(profile, wallet);
  return (
    <div
      className={`tw-break-words tw-text-[11px] tw-font-medium tw-leading-4 ${className}`}
    >
      <p className="tw-m-0 tw-text-iron-400">
        {wallet
          ? t(locale, "headerUserMenu.connectedWallet", {
              wallet: formatAddress(wallet),
            })
          : t(locale, "headerUserMenu.noConnectedWallet")}
      </p>
      {isMismatch && (
        <p className="tw-m-0 tw-text-amber-300">
          {t(locale, "headerUserMenu.connectedWalletMismatch")}
        </p>
      )}
    </div>
  );
}
