"use client";

import IconButton from "@/components/utils/button/IconButton";

import { ConnectedProfileDeviceBadge } from "@/components/device-signing/DeviceSecurityStatus";
import { getConnectionProfileIndicator } from "@/components/auth/connection-state-indicator";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { DEFAULT_CONNECTED_PROFILE_FALLBACK_PFP } from "@/constants/constants";
import { useIdentity } from "@/hooks/useIdentity";
import { ArrowPathIcon, PlusIcon } from "@heroicons/react/24/outline";
import { useAuth } from "@/components/auth/Auth";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

function AppSidebarConnectedAccountAvatar({
  address,
  isConnected,
  unreadNotificationsCount,
  onSelect,
}: {
  readonly address: string;
  readonly isConnected: boolean;
  readonly unreadNotificationsCount: number;
  readonly onSelect: (address: string) => void;
}) {
  const locale = useBrowserLocale();
  const { profile, isLoading: isProfileLoading } = useIdentity({
    handleOrWallet: address,
    initialProfile: null,
  });
  const connectionIndicator = getConnectionProfileIndicator({
    locale,
    isAuthenticated: true,
    isConnected,
    locale,
  });
  const resolvedPfp = profile?.pfp
    ? getScaledImageUri(profile.pfp, ImageScale.W_AUTO_H_50)
    : null;
  const shouldShowFallbackPfp = !isProfileLoading && !resolvedPfp;
  const avatarSrc =
    resolvedPfp ??
    (shouldShowFallbackPfp ? DEFAULT_CONNECTED_PROFILE_FALLBACK_PFP : null);
  const wallet = `${address.slice(0, 6)}...${address.slice(-4)}`;
  const label = profile?.handle ?? wallet;
  const showUnreadBadge = unreadNotificationsCount > 0;
  const unreadBadgeLabel =
    unreadNotificationsCount > 99 ? "99+" : unreadNotificationsCount;

  return (
    <button
      type="button"
      onClick={() => onSelect(address)}
      className="tw-cursor-pointer tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      aria-label={t(locale, "headerUserMenu.switchToProfile", {
        profile: profile?.handle ?? t(locale, "headerUserMenu.profile"),
        wallet,
      })}
      title={`${label} • ${connectionIndicator.title}`}
    >
      <div className="tw-relative tw-h-12 tw-w-12">
        <div
          className={`tw-relative tw-h-12 tw-w-12 tw-overflow-hidden tw-rounded-full ${connectionIndicator.avatarClassName}`}
        >
          {avatarSrc && (
            <img
              src={avatarSrc}
              alt={label}
              className={`tw-absolute tw-inset-0 tw-block tw-h-full tw-w-full tw-rounded-full tw-bg-iron-900 ${
                resolvedPfp
                  ? "tw-object-contain"
                  : "tw-object-cover tw-grayscale"
              }`}
            />
          )}
          {connectionIndicator.overlayClassName && (
            <div
              className={`tw-pointer-events-none tw-absolute tw-inset-0 tw-rounded-full ${connectionIndicator.overlayClassName}`}
            />
          )}
        </div>
        <ConnectedProfileDeviceBadge
          address={address}
          profileId={profile?.id}
        />
        {showUnreadBadge && (
          <div className="tw-absolute tw-right-[-4px] tw-top-[-4px] tw-flex tw-h-4 tw-min-w-4 tw-items-center tw-justify-center tw-rounded-full tw-bg-indigo-500 tw-px-1 tw-text-[10px] tw-font-medium tw-text-white tw-shadow-sm">
            {unreadBadgeLabel}
          </div>
        )}
      </div>
    </button>
  );
}

export default function AppSidebarConnectedAccounts({
  onNavigate,
}: {
  readonly onNavigate?: (() => void) | undefined;
}) {
  const {
    connectedAccounts,
    connectedAccountUnreadNotifications,
    canAddConnectedAccount,
    seizeAddConnectedAccount,
    seizeSwitchConnectedAccount,
    seizeConnectOpen,
  } = useSeizeConnectContext();
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const availableConnectedAccounts = connectedAccounts ?? [];

  const additionalAccounts = availableConnectedAccounts.filter(
    (account) => !account.isActive
  );
  if (additionalAccounts.length === 0 && !canAddConnectedAccount) {
    return null;
  }

  const handleSelectAccount = (address: string): void => {
    try {
      seizeSwitchConnectedAccount(address);
      onNavigate?.();
    } catch (error) {
      console.error("Failed to switch connected account:", error);
      setToast({
        message: t(locale, "appSidebar.accountSwitchFailed"),
        type: "error",
      });
    }
  };

  const handleAddAccount = (): void => {
    if (seizeConnectOpen) {
      return;
    }
    try {
      seizeAddConnectedAccount();
      onNavigate?.();
    } catch (error) {
      console.error("Failed to open connected account flow:", error);
      setToast({
        message: t(locale, "appSidebar.accountConnectionFailed"),
        type: "error",
      });
    }
  };

  const addAccountLabel = t(locale, "headerUserMenu.addProfile");
  const openingAccountLabel = t(locale, "appSidebar.openingAccountConnection");

  return (
    <div className="tw-ml-auto tw-flex tw-items-center tw-gap-2">
      {additionalAccounts.map((account) => (
        <AppSidebarConnectedAccountAvatar
          key={account.address.toLowerCase()}
          address={account.address}
          isConnected={account.isConnected}
          unreadNotificationsCount={
            connectedAccountUnreadNotifications[
              account.address.toLowerCase()
            ] ?? 0
          }
          onSelect={handleSelectAccount}
        />
      ))}
      {canAddConnectedAccount ? (
        <IconButton
          type="button"
          onClick={handleAddAccount}
          disabled={seizeConnectOpen}
          size={44}
          variant="ghost"
          shape="circle"
          aria-busy={seizeConnectOpen}
          aria-label={seizeConnectOpen ? openingAccountLabel : addAccountLabel}
          title={seizeConnectOpen ? openingAccountLabel : addAccountLabel}
        >
          <span className="tw-flex tw-size-9 tw-items-center tw-justify-center tw-rounded-full tw-bg-iron-800 tw-ring-1 tw-ring-inset tw-ring-iron-500 tw-transition-colors tw-duration-150 group-active:tw-bg-iron-700 desktop-hover:group-hover:tw-bg-iron-700 motion-reduce:tw-transition-none">
            {seizeConnectOpen ? (
              <ArrowPathIcon
                className="tw-size-5 tw-animate-spin motion-reduce:tw-animate-none"
                aria-hidden="true"
              />
            ) : (
              <PlusIcon className="tw-size-6 tw-stroke-2" aria-hidden="true" />
            )}
          </span>
        </IconButton>
      ) : null}
    </div>
  );
}
