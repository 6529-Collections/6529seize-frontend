import type { SupportedLocale } from "@/i18n/locales";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import "@/i18n/namespaces/profile-rep";
import { t } from "@/i18n/messages";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { amIUser } from "@/helpers/Helpers";
import {
  isChainIdentityActive,
  isRatingPaused,
} from "@/lib/chain-identity/active";

export type RepDirection = "received" | "given";

export function canShowPersonalRepContribution(
  profile: ApiIdentity,
  viewer: Pick<ApiIdentity, "id" | "handle"> | null
): boolean {
  if (!viewer?.handle) return false;
  if (profile.id && viewer.id) return profile.id !== viewer.id;
  return profile.handle !== viewer.handle;
}

export function getContributorLabel(
  locale: SupportedLocale,
  direction: RepDirection,
  count: number,
  intent: "count" | "view" = "count"
): string {
  const category = selectPluralCategory(locale, count);
  const suffix = category === "one" || category === "few" ? category : "other";
  const labels =
    direction === "given"
      ? ({ count: "receivers", view: "viewReceivers" } as const)
      : ({ count: "raters", view: "viewRaters" } as const);
  return t(
    locale,
    `user.profile.rep.contributors.${labels[intent]}.${suffix}`,
    {
      count: formatInteger(locale, count),
    }
  );
}

export function getCanEditRep({
  myProfile,
  targetProfile,
  activeProfileProxy,
}: {
  readonly myProfile: ApiIdentity | null;
  readonly targetProfile: ApiIdentity;
  readonly activeProfileProxy: ApiProfileProxy | null;
}) {
  if (!myProfile?.handle || isRatingPaused()) {
    return false;
  }

  if (activeProfileProxy) {
    // Proxies stay on 6529.io; the 6529 Network takes the identity's own.
    if (isChainIdentityActive()) {
      return false;
    }
    if (targetProfile.handle === activeProfileProxy.created_by.handle) {
      return false;
    }
    return activeProfileProxy.actions.some(
      (action) => action.action_type === ApiProfileProxyActionType.AllocateRep
    );
  }

  if (myProfile.handle === targetProfile.handle) {
    return false;
  }

  return true;
}

export function getCanEditNic({
  connectedProfile,
  targetProfile,
  activeProfileProxy,
  address,
}: {
  readonly connectedProfile: ApiIdentity | null;
  readonly targetProfile: ApiIdentity;
  readonly activeProfileProxy: ApiProfileProxy | null;
  readonly address: string | undefined;
}): boolean {
  if (!connectedProfile?.handle || isRatingPaused()) return false;
  if (activeProfileProxy) {
    if (isChainIdentityActive()) return false;
    if (targetProfile.handle === activeProfileProxy.created_by.handle)
      return false;
    return activeProfileProxy.actions.some(
      (action) => action.action_type === ApiProfileProxyActionType.AllocateCic
    );
  }
  if (amIUser({ profile: targetProfile, address })) return false;
  return true;
}
