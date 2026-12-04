"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  useChainIdentityActive,
  useIdentityMovePhase,
} from "@/hooks/useIdentityMovePhase";
import { t } from "@/i18n/messages";
import { getIdentityFreezeAtMs } from "@/lib/identity-move/schedule";
import IdentityMoveCallout from "./IdentityMoveCallout";
import {
  formatIdentityMoveDay,
  formatIdentityMoveTime,
} from "./identityMoveFormat";

/**
 * Tells Delegation Center visitors that NFTDelegation registrations stop
 * counting for 6529 at the freeze, and that their delegations and
 * consolidations as of then moved to the 6529 Network. Once changes go
 * through the 6529 Network, it also says what the NFTDelegation forms
 * still do and where to delegate or consolidate instead, with a link to
 * the identity page. Renders nothing unless NEXT_PUBLIC_IDENTITY_FREEZE_AT
 * is set.
 */
export default function NftDelegationMoveNotice({
  className = "",
  aboveChainDelegations = false,
}: {
  readonly className?: string;
  /**
   * Whether Delegations on the 6529 Network shows just below this notice
   * (the Safe Collecting page itself); elsewhere the notice says where it is.
   */
  readonly aboveChainDelegations?: boolean;
}) {
  const locale = useBrowserLocale();
  // Subscribing keeps the notice in step with the other move notices.
  const phase = useIdentityMovePhase();
  const chainActive = useChainIdentityActive();
  const chainKey = aboveChainDelegations
    ? "identityMove.nftDelegation.noticeChain"
    : "identityMove.nftDelegation.noticeChainElsewhere";
  const freezeAtMs = getIdentityFreezeAtMs();

  if (phase === "none" || freezeAtMs === null) {
    return null;
  }

  return (
    <IdentityMoveCallout
      label={t(locale, "identityMove.nftDelegation.label")}
      text={t(
        locale,
        chainActive ? chainKey : "identityMove.nftDelegation.notice",
        {
          freezeDay: formatIdentityMoveDay(locale, freezeAtMs),
          freezeTime: formatIdentityMoveTime(locale, freezeAtMs),
        }
      )}
      links={
        chainActive
          ? [
              // Elsewhere, the 6529 Network's delegations are a page away.
              ...(aboveChainDelegations
                ? []
                : [
                    {
                      href: "/safe-collecting#chain-delegations",
                      label: t(
                        locale,
                        "identityMove.nftDelegation.chainDelegationsLink"
                      ),
                    },
                  ]),
              {
                href: "/network/identity",
                label: t(locale, "identityMove.movedChainLink"),
              },
            ]
          : []
      }
      testId="nft-delegation-move-notice"
      className={className}
    />
  );
}
