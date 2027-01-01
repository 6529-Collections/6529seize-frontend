"use client";

import { useContext } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import ButtonLink from "@/components/utils/button/ButtonLink";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  useChainIdentityActive,
  useIdentityEditingPaused,
} from "@/hooks/useIdentityMovePhase";
import { t } from "@/i18n/messages";

interface UserSetUpProfileCtaProps {
  readonly className?: string | undefined;
}

interface UserSetUpProfileCtaVisibilityInput {
  readonly address?: string | null | undefined;
  readonly connectedProfileHandle?: string | null | undefined;
  readonly fetchingProfile?: boolean | undefined;
  readonly hasValidWalletAuth?: boolean | undefined;
}

export const NETWORK_IDENTITY_HREF = "/network/identity";

export function getProfileSetupHref({
  address,
  chainIdentityActive,
}: {
  readonly address: string | undefined;
  readonly chainIdentityActive: boolean;
}): string | undefined {
  if (chainIdentityActive) {
    return NETWORK_IDENTITY_HREF;
  }
  return address ? `/${address.toLowerCase()}` : undefined;
}

export function shouldShowUserSetUpProfileCta({
  address,
  connectedProfileHandle,
  fetchingProfile,
  hasValidWalletAuth,
}: UserSetUpProfileCtaVisibilityInput): boolean {
  return Boolean(
    !fetchingProfile &&
    hasValidWalletAuth !== false &&
    !connectedProfileHandle &&
    address
  );
}

export default function UserSetUpProfileCta({
  className,
}: UserSetUpProfileCtaProps) {
  const { connectedProfile, fetchingProfile } = useContext(AuthContext);
  const { address, hasValidWalletAuth } = useSeizeConnectContext();
  const locale = useBrowserLocale();
  const identityEditingPaused = useIdentityEditingPaused();
  const chainIdentityActive = useChainIdentityActive();

  const show = shouldShowUserSetUpProfileCta({
    address,
    connectedProfileHandle: connectedProfile?.handle,
    fetchingProfile,
    hasValidWalletAuth,
  });

  if (!show || !address || (identityEditingPaused && !chainIdentityActive))
    return null;

  const wrapperClassName =
    className === undefined
      ? "tailwind-scope tw-mr-3"
      : `tailwind-scope ${className}`.trim();

  return (
    <div className={wrapperClassName}>
      <ButtonLink
        href={
          getProfileSetupHref({ address, chainIdentityActive }) ??
          NETWORK_IDENTITY_HREF
        }
        variant="action"
        size="md"
      >
        {t(locale, "profileSetup.createAction")}
      </ButtonLink>
    </div>
  );
}
