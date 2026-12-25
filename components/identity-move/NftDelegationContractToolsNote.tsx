"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/safe-collecting-network";
import { NETWORK_IDENTITY_HREF } from "@/components/delegation/safe-collecting/network-links";
import IdentityMoveCallout from "./IdentityMoveCallout";

/**
 * Labels the NFTDelegation contract tools once identities live on the 6529
 * Network: records made there no longer count for 6529, though NextGen mints
 * still read its delegations and anyone can keep using the contract. The
 * caller renders it only when the chain flows are on.
 */
export default function NftDelegationContractToolsNote({
  checker = false,
  className = "",
}: {
  /** The Wallet Checker reads records rather than registering them. */
  readonly checker?: boolean;
  readonly className?: string;
}) {
  const locale = useBrowserLocale();
  return (
    <IdentityMoveCallout
      label={t(locale, "safeCollectingNetwork.contractTools.label")}
      text={t(
        locale,
        checker
          ? "safeCollectingNetwork.contractTools.checkerBody"
          : "safeCollectingNetwork.contractTools.body"
      )}
      link={{
        href: NETWORK_IDENTITY_HREF,
        label: t(locale, "safeCollectingNetwork.contractTools.identityLink"),
      }}
      testId="nft-delegation-contract-tools"
      className={className}
    />
  );
}
