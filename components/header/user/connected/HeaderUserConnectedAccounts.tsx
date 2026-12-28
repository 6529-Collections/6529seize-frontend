"use client";

import {
  DROPDOWN_CHECKMARK_CLASSES,
  getDropdownOptionStateClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { useId, useState } from "react";
import { ConnectedProfileDeviceBadge } from "@/components/device-signing/DeviceSecurityStatus";
import { getConnectionProfileIndicator } from "@/components/auth/connection-state-indicator";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { DEFAULT_CONNECTED_PROFILE_FALLBACK_PFP } from "@/constants/constants";
import { formatAddress } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useIdentity } from "@/hooks/useIdentity";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import ActiveProfileWallet from "./ActiveProfileWallet";

interface ConnectedAccountItem {
  readonly address: string;
  readonly isActive: boolean;
  readonly isConnected: boolean;
  readonly unreadNotificationsCount?: number | undefined;
}

const MAX_BADGE_COUNT = 99;

function ConnectedAccountRow({
  account,
  locale,
  onSelect,
  showActiveState,
  actionsDisabled,
}: {
  readonly account: ConnectedAccountItem;
  readonly locale: MessageLocale;
  readonly onSelect: (address: string) => void;
  readonly showActiveState: boolean;
  readonly actionsDisabled: boolean;
}) {
  const walletInfoId = useId();
  const { profile, isLoading: isProfileLoading } = useIdentity({
    handleOrWallet: account.address,
    initialProfile: null,
  });

  const connectionIndicator = getConnectionProfileIndicator({
    locale,
    isAuthenticated: true,
    isConnected: account.isConnected,
  });

  const [failedPfpSrc, setFailedPfpSrc] = useState<string | null>(null);
  const resolvedPfp = profile?.pfp
    ? getScaledImageUri(profile.pfp, ImageScale.W_AUTO_H_50)
    : null;
  const hasPfpError = Boolean(resolvedPfp && resolvedPfp === failedPfpSrc);
  const shouldShowFallbackPfp =
    hasPfpError || (!isProfileLoading && !resolvedPfp);
  const avatarSrc =
    resolvedPfp ??
    (shouldShowFallbackPfp ? DEFAULT_CONNECTED_PROFILE_FALLBACK_PFP : null);
  const label =
    profile?.handle ??
    `${account.address.slice(0, 6)}...${account.address.slice(-4)}`;
  const walletLabel = formatAddress(account.address);
  const unreadCount = account.unreadNotificationsCount ?? 0;
  const showUnreadBadge = unreadCount > 0;
  const unreadBadgeLabel =
    unreadCount > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : unreadCount;

  const rowContent = (
    <>
      <div className="tw-relative tw-size-8 tw-flex-none">
        <div
          className={`tw-relative tw-size-8 tw-overflow-hidden tw-rounded-lg ${connectionIndicator.avatarClassName}`}
          title={connectionIndicator.title}
        >
          {avatarSrc && (
            <img
              src={avatarSrc}
              alt={label}
              onError={(event) => {
                if (resolvedPfp && failedPfpSrc !== resolvedPfp) {
                  setFailedPfpSrc(resolvedPfp);
                  event.currentTarget.src =
                    DEFAULT_CONNECTED_PROFILE_FALLBACK_PFP;
                }
              }}
              className={`tw-absolute tw-inset-0 tw-block tw-h-full tw-w-full tw-rounded-lg tw-bg-iron-700 tw-transition tw-duration-300 tw-ease-out ${
                resolvedPfp
                  ? "tw-object-contain"
                  : "tw-object-cover tw-grayscale"
              }`}
            />
          )}
          {connectionIndicator.overlayClassName && (
            <div
              className={`tw-pointer-events-none tw-absolute tw-inset-0 tw-rounded-lg ${connectionIndicator.overlayClassName}`}
            />
          )}
        </div>
        <ConnectedProfileDeviceBadge
          address={account.address}
          profileId={profile?.id}
          isActive={account.isActive}
          compact
        />
        {showUnreadBadge && (
          <div className="tw-absolute tw-right-[-8px] tw-top-[-8px] tw-flex tw-h-4 tw-min-w-4 tw-items-center tw-justify-center tw-rounded-full tw-bg-indigo-500 tw-px-1 tw-text-[10px] tw-font-medium tw-text-white tw-shadow-sm">
            {unreadBadgeLabel}
          </div>
        )}
      </div>

      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-justify-between tw-gap-2">
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-items-start tw-leading-tight">
          <span className="tw-w-full tw-truncate tw-text-md tw-font-medium tw-text-white">
            <bdi dir="auto">{label}</bdi>
          </span>
          <span className="tw-w-full tw-truncate tw-text-[11px] tw-font-medium tw-text-iron-400">
            <bdi dir="ltr">{walletLabel}</bdi>
          </span>
        </div>
        {showActiveState && account.isActive && (
          <svg
            className={`tw-ms-2 tw-h-5 tw-w-5 tw-flex-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES} tw-transition tw-duration-300 tw-ease-out`}
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M20 6L9 17L4 12"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </>
  );

  const rowClassName = `tw-group tw-relative tw-flex tw-h-full tw-w-full tw-select-none tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-px-3 tw-py-2.5 tw-text-start tw-text-white tw-transition tw-duration-300 tw-ease-out ${getDropdownOptionStateClasses(showActiveState && account.isActive)}`;

  // Outside the row: the row's accessible name replaces the text inside it.
  const activeWallet = account.isActive && (
    <div id={walletInfoId}>
      <ActiveProfileWallet
        profile={profile}
        className="tw-pb-1 tw-pe-3 tw-ps-14"
      />
    </div>
  );

  if (!showActiveState) {
    return (
      <>
        <div className={rowClassName}>{rowContent}</div>
        {activeWallet}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => onSelect(account.address)}
        disabled={actionsDisabled}
        className={`${rowClassName} tw-cursor-pointer focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400 disabled:tw-cursor-wait disabled:tw-opacity-50`}
        aria-describedby={account.isActive ? walletInfoId : undefined}
        aria-label={t(locale, "headerUserMenu.switchToProfile", {
          profile: label,
          wallet: walletLabel,
        })}
      >
        {rowContent}
      </button>
      {activeWallet}
    </>
  );
}

export default function HeaderUserConnectedAccounts({
  accounts,
  onSelectAccount,
  canAddAccount,
  onAddAccount,
  onSignOutAll,
  actionsDisabled,
}: {
  readonly accounts: readonly ConnectedAccountItem[];
  readonly onSelectAccount: (address: string) => void;
  readonly canAddAccount: boolean;
  readonly onAddAccount: () => void;
  readonly onSignOutAll: () => void;
  readonly actionsDisabled: boolean;
}) {
  const locale = useBrowserLocale();
  if (accounts.length === 0) {
    return null;
  }

  const addProfile = t(locale, "headerUserMenu.addProfile");
  return (
    <div className="tw-flex tw-flex-col tw-gap-y-1">
      <div className="tw-flex tw-min-h-8 tw-flex-wrap tw-items-center tw-gap-2 tw-pl-3">
        <p className="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-500">
          {t(locale, "headerUserMenu.profiles")}
        </p>
        {(canAddAccount || accounts.length > 1) && (
          <div className="tw-ml-auto tw-flex tw-items-center tw-gap-2">
            {canAddAccount && (
              <button
                type="button"
                onClick={onAddAccount}
                disabled={actionsDisabled}
                aria-label={addProfile}
                title={addProfile}
                className="tw-inline-flex tw-size-8 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-800/50 tw-text-lg tw-font-medium tw-leading-none tw-text-iron-300 tw-transition-colors hover:tw-border-primary-400 hover:tw-bg-iron-700 hover:tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-wait disabled:tw-opacity-50"
              >
                <span aria-hidden="true">+</span>
              </button>
            )}
            {accounts.length > 1 && (
              <button
                type="button"
                onClick={onSignOutAll}
                disabled={actionsDisabled}
                className="tw-inline-flex tw-min-h-8 tw-items-center tw-justify-center tw-break-words tw-rounded-md tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-800/50 tw-px-2.5 tw-text-xs tw-font-medium tw-text-iron-300 tw-transition-colors hover:tw-border-primary-400 hover:tw-bg-iron-700 hover:tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-wait disabled:tw-opacity-50"
              >
                {t(locale, "headerUserMenu.signOutAll")}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="tw-flex tw-flex-col tw-gap-y-1">
        {accounts.map((account) => (
          <ConnectedAccountRow
            key={account.address.toLowerCase()}
            account={account}
            locale={locale}
            onSelect={onSelectAccount}
            showActiveState={accounts.length > 1}
            actionsDisabled={actionsDisabled}
          />
        ))}
      </div>
    </div>
  );
}
