"use client";

import { useConnectedWallet } from "@/components/auth/useConnectedWallet";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import { isIdentityWallet } from "@/lib/chain-identity/identityWallets";

/**
 * By the active profile in the profile menu: the connected wallet
 * and whether it belongs to that profile.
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
      aria-live="polite"
      aria-atomic="true"
      className={`tw-min-w-0 tw-break-words tw-text-[11px] tw-font-medium tw-leading-4 ${className}`}
    >
      <p className="tw-m-0 tw-text-iron-400">
        {wallet
          ? tRich(locale, "headerUserMenu.connectedWallet", {
              wallet: (
                <bdi key="wallet" dir="ltr">
                  {formatAddress(wallet)}
                </bdi>
              ),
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
