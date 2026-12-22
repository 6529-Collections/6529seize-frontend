"use client";

import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import CommonInfoBox from "@/components/utils/CommonInfoBox";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useRatingPaused } from "@/hooks/useIdentityMovePhase";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import { amIUser } from "@/helpers/Helpers";
import "@/i18n/namespaces/controls-feedback";
import { t } from "@/i18n/messages";
import { RateMatter } from "@/types/enums";
import { useContext } from "react";

const ratingKinds = {
  [RateMatter.NIC]: "nic",
  [RateMatter.REP]: "rep",
  [RateMatter.DROP_REP]: "drop",
  [RateMatter.WAVE_REP]: "wave",
} as const satisfies Record<RateMatter, string>;

enum RaterContext {
  NOT_CONNECTED = "NOT_CONNECTED",
  DONT_HAVE_PROFILE = "DONT_HAVE_PROFILE",
  PROXY_NO_ALLOWANCE = "PROXY_NO_ALLOWANCE",
  PROXY_GRANTOR_PROFILE = "PROXY_GRANTOR_PROFILE",
  MY_PROFILE = "MY_PROFILE",
  CAN_RATE = "CAN_RATE",
}

export default function UserPageRateWrapper({
  profile,
  type,
  children,
  hideOwnProfileMessage = false,
}: {
  readonly profile: ApiIdentity;
  readonly type: RateMatter;
  readonly children: React.ReactNode;
  readonly hideOwnProfileMessage?: boolean;
}) {
  const { address } = useSeizeConnectContext();
  const { activeProfileProxy, connectedProfile } = useContext(AuthContext);
  const ratingPaused = useRatingPaused();
  const locale = useBrowserLocale();

  const getIsProxyAndHaveAllowance = (): boolean => {
    switch (type) {
      case RateMatter.NIC:
        return !!activeProfileProxy?.actions.find(
          (action) =>
            action.action_type === ApiProfileProxyActionType.AllocateCic
        );
      case RateMatter.REP:
        return !!activeProfileProxy?.actions.find(
          (action) =>
            action.action_type === ApiProfileProxyActionType.AllocateRep
        );
      case RateMatter.DROP_REP:
      case RateMatter.WAVE_REP:
        return false;
      default:
        assertUnreachable(type);
        return false;
    }
  };

  const getRaterContext = (): RaterContext => {
    if (!connectedProfile) {
      return RaterContext.NOT_CONNECTED;
    }
    if (!activeProfileProxy && amIUser({ profile, address })) {
      return RaterContext.MY_PROFILE;
    }
    if (!connectedProfile.handle) {
      return RaterContext.DONT_HAVE_PROFILE;
    }
    if (!!activeProfileProxy && !getIsProxyAndHaveAllowance()) {
      return RaterContext.PROXY_NO_ALLOWANCE;
    }
    if (
      !!activeProfileProxy &&
      activeProfileProxy.created_by.handle === profile.handle
    ) {
      return RaterContext.PROXY_GRANTOR_PROFILE;
    }

    return RaterContext.CAN_RATE;
  };

  const getRaterContextMessage = (context: RaterContext): string | null => {
    const kind = ratingKinds[type];
    const values = {
      profile: profile.query ?? profile.handle ?? profile.primary_wallet,
    };
    switch (context) {
      case RaterContext.NOT_CONNECTED:
        return t(locale, `controlsFeedback.rating.${kind}.connect`, values);
      case RaterContext.DONT_HAVE_PROFILE:
        return t(locale, `controlsFeedback.rating.${kind}.create`, values);
      case RaterContext.PROXY_NO_ALLOWANCE:
        return t(locale, `controlsFeedback.rating.${kind}.allowance`, values);
      case RaterContext.PROXY_GRANTOR_PROFILE:
        return t(locale, `controlsFeedback.rating.${kind}.grantor`);
      case RaterContext.MY_PROFILE:
        return t(locale, `controlsFeedback.rating.${kind}.self`);
      case RaterContext.CAN_RATE:
        return null;
    }
  };

  const raterContext = getRaterContext();
  const raterContextMessage = getRaterContextMessage(raterContext);

  if (raterContext === RaterContext.MY_PROFILE && hideOwnProfileMessage) {
    return null;
  }

  // REP and NIC move to the 6529 Network; wave and drop ratings stay here.
  if (ratingPaused && (type === RateMatter.REP || type === RateMatter.NIC)) {
    return <CommonInfoBox message={t(locale, "identityMove.paused")} />;
  }

  if (raterContextMessage) {
    return <CommonInfoBox message={raterContextMessage} />;
  }

  return <>{children}</>;
}
