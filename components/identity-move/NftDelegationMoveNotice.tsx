"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  useChainIdentityActive,
  useIdentityMovePhase,
} from "@/hooks/useIdentityMovePhase";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/nft-delegation-move";
import { getIdentityFreezeAtMs } from "@/lib/identity-move/schedule";
import IdentityMoveCallout from "./IdentityMoveCallout";
import {
  formatIdentityMoveDay,
  formatIdentityMoveTime,
} from "./identityMoveFormat";

/**
 * Tells Delegation Center visitors that NFTDelegation registrations stop
 * counting for 6529 at the freeze, and that their delegations and
 * consolidations as of then moved to the 6529 Network. After the switch-on it
 * also says the NFTDelegation contract stays open for anyone, and greets
 * visitors that nftdelegation.com redirected here. Renders nothing unless
 * NEXT_PUBLIC_IDENTITY_FREEZE_AT is set.
 */
export default function NftDelegationMoveNotice({
  className = "",
  fromNftDelegation = false,
}: {
  readonly className?: string;
  /** The visitor came from an nftdelegation.com redirect. */
  readonly fromNftDelegation?: boolean;
}) {
  const locale = useBrowserLocale();
  // Subscribing keeps the notice in step with the other move notices.
  const phase = useIdentityMovePhase();
  const freezeAtMs = getIdentityFreezeAtMs();
  const chainActive = useChainIdentityActive();

  if (phase === "none" || freezeAtMs === null) {
    return null;
  }

  const freezeDay = formatIdentityMoveDay(locale, freezeAtMs);
  const label = t(locale, "identityMove.nftDelegation.label");

  if (phase !== "moved") {
    return (
      <IdentityMoveCallout
        label={label}
        text={t(locale, "identityMove.nftDelegation.notice", {
          freezeDay,
          freezeTime: formatIdentityMoveTime(locale, freezeAtMs),
        })}
        testId="nft-delegation-move-notice"
        className={className}
      />
    );
  }

  return (
    <IdentityMoveCallout
      label={label}
      intro={
        fromNftDelegation
          ? t(locale, "identityMove.nftDelegation.arrived")
          : undefined
      }
      text={t(locale, "identityMove.nftDelegation.moved", { freezeDay })}
      detail={t(locale, "identityMove.nftDelegation.contract")}
      link={
        chainActive
          ? {
              href: "/network/identity",
              label: t(locale, "identityMove.nftDelegation.link"),
            }
          : undefined
      }
      testId="nft-delegation-move-notice"
      className={className}
    />
  );
}
