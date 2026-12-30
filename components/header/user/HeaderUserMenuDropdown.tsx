"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  DROPDOWN_CHECKMARK_CLASSES,
  getDropdownOptionStateClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import {
  faPlugCircleMinus,
  faPlugCirclePlus,
  faRightFromBracket,
  faShuffle,
  faShieldHalved,
  faSliders,
  faUser,
} from "@fortawesome/free-solid-svg-icons";
import FontAwesomeSvgIcon from "@/components/common/icons/FontAwesomeSvgIcon";
import Link from "@/components/navigation/IntentLink";
import { useContext, useState } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { signOutAndRemoveLocalData } from "@/components/auth/signOutLocalData";
import { DisplayedProfileChangedError } from "@/services/auth/displayed-wallet-guard";
import { useChainSwitcher } from "@/components/header/useChainSwitcher";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import { getMessageLocale, t } from "@/i18n/messages";
import "@/i18n/namespaces/access-actions";
import DevicesIcon from "@/components/common/icons/DevicesIcon";
import HeaderUserConnectedAccounts from "./connected/HeaderUserConnectedAccounts";
import HeaderUserProxyDropdownItem from "./HeaderUserProxyDropdownItem";
import HeaderBookmarksLink from "./HeaderBookmarksLink";
import HeaderArtworkDocumentationLink from "./HeaderArtworkDocumentationLink";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { hasOlderProxyAction } from "@/helpers/profile-proxy.helpers";
import { useIdentityEditingPaused } from "@/hooks/useIdentityMovePhase";

import DeviceSetupMenuAction from "@/components/device-signing/DeviceSetupMenuAction";
import { isDeviceSecurityStatusEnabled } from "@/components/device-signing/DeviceSecurityStatus";

export default function HeaderUserMenuDropdown({
  isOpen,
  profile,
  onClose,
  onOpenConnect,
  artworkDocumentationEnabled = false,
}: {
  readonly artworkDocumentationEnabled?: boolean;
  readonly isOpen: boolean;
  readonly profile: ApiIdentity;
  readonly onClose: () => void;
  readonly onOpenConnect?: (() => void) | undefined;
}) {
  const locale = useBrowserLocale();
  const {
    address,
    isConnected,
    connectedAccounts,
    connectedAccountUnreadNotifications,
    canAddConnectedAccount,
    seizeConnectFresh,
    seizeAddConnectedAccount,
    seizeDisconnect,
    seizeDisconnectAndLogout,
    seizeDisconnectAndLogoutAll,
    seizeSwitchConnectedAccount,
  } = useSeizeConnectContext();
  const availableConnectedAccounts = connectedAccounts ?? [];

  const {
    activeProfileProxy,
    setActiveProfileProxy,
    receivedProfileProxies,
    requestSessionUpgrade,
    sessionUpgradeRequired,
    setToast,
  } = useContext(AuthContext);
  const identityEditingPaused = useIdentityEditingPaused();
  // From the identity freeze, proxy TDH replaces REP and NIC proxies: the
  // menu lists a received proxy with another action, or the one in use.
  const menuProfileProxies = identityEditingPaused
    ? receivedProfileProxies.filter(
        (proxy) =>
          proxy.id === activeProfileProxy?.id || hasOlderProxyAction(proxy)
      )
    : receivedProfileProxies;
  const hasProxySection = !!activeProfileProxy || menuProfileProxies.length > 0;
  const hasConnectDeviceAction = onOpenConnect !== undefined;
  const hasSessionUpgradeAction =
    sessionUpgradeRequired && requestSessionUpgrade !== undefined;
  const hasConnectionActions =
    hasConnectDeviceAction || hasSessionUpgradeAction;
  const { chains, currentChainName, nextChainName, switchToNextChain } =
    useChainSwitcher();
  const upgradeAuthenticationLabel = t(locale, "auth.sessionUpgrade.action");
  const walletLabel = t(
    locale,
    isConnected ? "appSidebar.disconnectWallet" : "appSidebar.connectWallet"
  );
  const switchChainLabel = t(locale, "appSidebar.switchChain", {
    chain: nextChainName,
  });

  const onActivateProfileProxy = async (
    profileProxy: ApiProfileProxy | null
  ) => {
    if (pendingAction) {
      return;
    }
    setPendingAction("switch-proxy");
    try {
      if (await setActiveProfileProxy(profileProxy)) {
        onClose();
      }
    } finally {
      setPendingAction(null);
    }
  };

  const getLabel = (): string => {
    if (profile.handle) {
      return profile.handle;
    }
    const wallet = profile?.wallets?.find(
      (w) => w.wallet.toLowerCase() === address?.toLowerCase()
    );
    if (wallet?.display) {
      return wallet.display;
    }
    if (address) {
      return address.slice(0, 6);
    }
    return t(locale, "navigation.controls.primaryProfileLabel");
  };

  const label = getLabel();
  const profilePath = (() => {
    if (profile.handle) {
      return `/${profile.handle}`;
    }
    if (address) {
      return `/${address}`;
    }
    return null;
  })();
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const runMenuAction = async ({
    action,
    pendingKey,
    errorMessage,
  }: {
    readonly action: () => void | Promise<void>;
    readonly pendingKey: string;
    readonly errorMessage: string;
  }) => {
    if (pendingAction) {
      return;
    }

    setPendingAction(pendingKey);
    try {
      await Promise.resolve(action());
      onClose();
    } catch (error) {
      console.error(errorMessage, error);
      setToast({
        message:
          error instanceof DisplayedProfileChangedError
            ? error.message
            : errorMessage,
        type: "error",
      });
    } finally {
      setPendingAction(null);
    }
  };

  const onSelectConnectedAccount = (nextAddress: string) => {
    if (nextAddress.toLowerCase() === address?.toLowerCase()) {
      onClose();
      return;
    }
    void runMenuAction({
      action: () => seizeSwitchConnectedAccount(nextAddress),
      pendingKey: `switch-connected-account-${nextAddress.toLowerCase()}`,
      errorMessage: t(locale, "appSidebar.accountSwitchFailed"),
    });
  };

  const onSwitchChain = () => {
    if (switchToNextChain()) {
      onClose();
    }
  };

  return (
    <div>
      {isOpen && (
        <div
          id="user-menu"
          lang={locale}
          className="tw-fixed tw-bottom-16 tw-z-[9999] tw-mb-2 tw-mt-1 tw-w-80 tw-max-w-[calc(100vw-3rem)] tw-break-words tw-rounded-lg tw-bg-iron-800 tw-shadow-xl tw-ring-1 tw-ring-black tw-ring-opacity-5 motion-safe:tw-animate-sidebar-account-menu-in motion-reduce:tw-animate-none"
          style={{
            left: "calc(var(--layout-margin, 0px) + 1.5rem)",
          }}
        >
          <div className="tw-mt-1 tw-w-full tw-overflow-hidden tw-rounded-md tw-bg-iron-800 tw-shadow-2xl">
            <div className="tw-flow-root tw-max-h-[calc(100dvh-6rem)] tw-overflow-y-auto tw-overflow-x-hidden tw-py-2">
              <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-y-2 tw-divide-x-0 tw-divide-y-2 tw-divide-solid tw-divide-iron-700 tw-p-0">
                {availableConnectedAccounts.length > 0 && (
                  <li className="tw-mx-0 tw-flex tw-flex-col tw-gap-y-2 tw-px-2">
                    <HeaderUserConnectedAccounts
                      accounts={availableConnectedAccounts.map((account) => ({
                        ...account,
                        unreadNotificationsCount:
                          connectedAccountUnreadNotifications[
                            account.address.toLowerCase()
                          ] ?? 0,
                      }))}
                      onSelectAccount={onSelectConnectedAccount}
                      canAddAccount={canAddConnectedAccount}
                      onAddAccount={() => {
                        void runMenuAction({
                          action: seizeAddConnectedAccount,
                          pendingKey: "add-account",
                          errorMessage: t(
                            locale,
                            "accessActions.accountAddFailed"
                          ),
                        });
                      }}
                      onSignOutAll={() => {
                        void runMenuAction({
                          action: () =>
                            signOutAndRemoveLocalData(
                              "all",
                              seizeDisconnectAndLogoutAll
                            ),
                          pendingKey: "logout-all",
                          errorMessage: t(
                            locale,
                            "auth.signOut.error.allProfilesRetry"
                          ),
                        });
                      }}
                      actionsDisabled={pendingAction !== null}
                    />
                  </li>
                )}
                {hasProxySection && (
                  <li className="tw-mx-0 tw-flex tw-flex-col tw-gap-y-2 tw-px-2">
                    <p className="tw-m-0 tw-px-3 tw-pt-2 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400">
                      {t(locale, "profileDisplay.proxyProfile")}
                    </p>
                    <div className="tw-h-full">
                      <button
                        type="button"
                        disabled={pendingAction !== null}
                        aria-pressed={!activeProfileProxy}
                        className={`${getDropdownOptionStateClasses(!activeProfileProxy)} tw-group tw-relative tw-flex tw-h-full tw-w-full tw-cursor-pointer tw-select-none tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-px-3 tw-py-2.5 tw-text-left tw-text-white tw-transition tw-duration-300 tw-ease-out focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 disabled:tw-cursor-wait disabled:tw-opacity-60`}
                        onClick={() => onActivateProfileProxy(null)}
                      >
                        {profile.pfp ? (
                          <div
                            className="tw-relative tw-h-6 tw-w-6 tw-flex-none tw-flex-shrink-0 tw-overflow-hidden tw-rounded-lg"
                            title={
                              activeProfileProxy
                                ? t(
                                    locale,
                                    "navigation.controls.usePrimaryProfile"
                                  )
                                : t(
                                    locale,
                                    "navigation.controls.primaryProfileLabel"
                                  )
                            }
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element -- profile pictures come from arbitrary remote hosts at a fixed 24px size; keep them unoptimized as before. */}
                            <img
                              src={getScaledImageUri(
                                profile.pfp,
                                ImageScale.W_200_H_200
                              )}
                              alt={t(locale, "common.avatar", { name: label })}
                              lang={getMessageLocale(locale, "common.avatar")}
                              className="tw-absolute tw-inset-0 tw-block tw-h-full tw-w-full tw-rounded-lg tw-bg-iron-700 tw-object-cover tw-transition tw-duration-300 tw-ease-out"
                            />
                          </div>
                        ) : (
                          <div
                            className={`${
                              activeProfileProxy
                                ? "tw-bg-iron-700 group-hover:tw-bg-iron-600"
                                : "tw-bg-iron-600"
                            } tw-h-6 tw-w-6 tw-flex-none tw-flex-shrink-0 tw-rounded-lg tw-transition tw-duration-300 tw-ease-out`}
                            title={
                              activeProfileProxy
                                ? t(
                                    locale,
                                    "navigation.controls.usePrimaryProfile"
                                  )
                                : t(
                                    locale,
                                    "navigation.controls.primaryProfileLabel"
                                  )
                            }
                          ></div>
                        )}
                        <div className="tw-inline-flex tw-min-w-0 tw-flex-1 tw-items-center tw-justify-between">
                          <span className="tw-min-w-0 tw-break-words tw-text-md tw-font-medium tw-text-white">
                            {label}
                          </span>
                          {!activeProfileProxy && (
                            <svg
                              className={`tw-ml-2 tw-h-5 tw-w-5 tw-flex-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES} tw-transition tw-duration-300 tw-ease-out`}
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
                      </button>
                    </div>
                    {menuProfileProxies.map((profileProxy) => (
                      <HeaderUserProxyDropdownItem
                        key={profileProxy.id}
                        profileProxy={profileProxy}
                        activeProfileProxy={activeProfileProxy}
                        onActivateProfileProxy={onActivateProfileProxy}
                        disabled={pendingAction !== null}
                      />
                    ))}
                  </li>
                )}
                <li className="tw-flex tw-h-full tw-flex-col tw-gap-y-2 tw-px-2 tw-pt-2">
                  {isConnected ? (
                    <button
                      onClick={() => {
                        void runMenuAction({
                          action: seizeDisconnect,
                          pendingKey: "disconnect",
                          errorMessage: t(
                            locale,
                            "accessActions.walletDisconnectFailed"
                          ),
                        });
                      }}
                      disabled={pendingAction !== null}
                      type="button"
                      aria-label={walletLabel}
                      className="tw-relative tw-grid tw-h-full tw-w-full tw-cursor-pointer tw-select-none tw-grid-cols-[1.5rem_minmax(0,1fr)] tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-transparent tw-px-3 tw-py-2.5 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800 hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                    >
                      <FontAwesomeSvgIcon
                        icon={faPlugCircleMinus}
                        height={20}
                        width={20}
                      />
                      <span>{walletLabel}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        void runMenuAction({
                          action: seizeConnectFresh,
                          pendingKey: "connect",
                          errorMessage: t(
                            locale,
                            "webSidebar.account.connectFailed"
                          ),
                        });
                      }}
                      disabled={pendingAction !== null}
                      type="button"
                      aria-label={walletLabel}
                      className="tw-relative tw-grid tw-h-full tw-w-full tw-cursor-pointer tw-select-none tw-grid-cols-[1.5rem_minmax(0,1fr)] tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-transparent tw-px-3 tw-py-2.5 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800 hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                    >
                      <FontAwesomeSvgIcon
                        icon={faPlugCirclePlus}
                        height={20}
                        width={20}
                      />
                      <span>{walletLabel}</span>
                    </button>
                  )}
                  {hasConnectionActions && (
                    <>
                      <div
                        data-testid="connection-actions-divider"
                        aria-hidden="true"
                        className="-tw-mx-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-700"
                      />
                      {onOpenConnect && (
                        <button
                          onClick={onOpenConnect}
                          type="button"
                          aria-label={t(locale, "headerUserMenu.connectDevice")}
                          className="tw-relative tw-grid tw-h-full tw-w-full tw-cursor-pointer tw-select-none tw-grid-cols-[1.5rem_minmax(0,1fr)] tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-transparent tw-px-3 tw-py-2.5 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800 hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                        >
                          <DevicesIcon className="tw-size-5 tw-flex-shrink-0" />
                          <span>
                            {t(locale, "headerUserMenu.connectDevice")}
                          </span>
                        </button>
                      )}
                      {sessionUpgradeRequired && requestSessionUpgrade && (
                        <button
                          onClick={() => {
                            void runMenuAction({
                              action: async () => {
                                await requestSessionUpgrade();
                              },
                              pendingKey: "upgrade-auth",
                              errorMessage: t(
                                locale,
                                "accessActions.authenticationUpgradeFailed"
                              ),
                            });
                          }}
                          disabled={pendingAction !== null}
                          type="button"
                          aria-label={upgradeAuthenticationLabel}
                          className="tw-relative tw-grid tw-h-full tw-w-full tw-cursor-pointer tw-select-none tw-grid-cols-[1.5rem_minmax(0,1fr)] tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-transparent tw-px-3 tw-py-2.5 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800 hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                        >
                          <FontAwesomeSvgIcon
                            icon={faShieldHalved}
                            height={20}
                            width={20}
                          />
                          <span>{upgradeAuthenticationLabel}</span>
                        </button>
                      )}
                    </>
                  )}
                </li>
                {isConnected && chains.length > 1 && (
                  <li className="tw-h-full tw-px-2 tw-pt-2">
                    <span className="tw-relative tw-flex tw-h-full tw-w-full tw-select-none tw-px-3 tw-pt-2.5 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out">
                      {t(locale, "appSidebar.network", {
                        chain: currentChainName,
                      })}
                    </span>
                    <button
                      onClick={onSwitchChain}
                      type="button"
                      aria-label={switchChainLabel}
                      className="tw-relative tw-grid tw-h-full tw-w-full tw-cursor-pointer tw-select-none tw-grid-cols-[1.5rem_minmax(0,1fr)] tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-transparent tw-px-3 tw-py-2.5 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800 hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                    >
                      <FontAwesomeSvgIcon
                        icon={faShuffle}
                        height={16}
                        width={16}
                      />
                      <span>{switchChainLabel}</span>
                    </button>
                  </li>
                )}
                <li className="tw-flex tw-h-full tw-flex-col tw-gap-y-2 tw-px-2 tw-pt-2">
                  <div className="tw-flex tw-w-full tw-items-stretch tw-justify-end tw-gap-2">
                    {profilePath && (
                      <Link
                        href={profilePath}
                        onClick={onClose}
                        aria-label={t(locale, "headerUserMenu.profile")}
                        className="tw-relative tw-grid tw-min-h-11 tw-min-w-0 tw-flex-1 tw-cursor-pointer tw-select-none tw-grid-cols-[1.5rem_minmax(0,1fr)] tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-iron-800 tw-px-3 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 tw-no-underline tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-700 hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                      >
                        <FontAwesomeSvgIcon
                          icon={faUser}
                          height={20}
                          width={20}
                        />
                        <span>{t(locale, "headerUserMenu.profile")}</span>
                      </Link>
                    )}
                    <Link
                      href="/preferences"
                      onClick={onClose}
                      aria-label={t(locale, "profilePreferences.button")}
                      className="tw-relative tw-flex tw-size-11 tw-flex-shrink-0 tw-cursor-pointer tw-select-none tw-items-center tw-justify-center tw-rounded-lg tw-border-none tw-bg-iron-800 tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-700 hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                    >
                      <FontAwesomeSvgIcon
                        icon={faSliders}
                        height={20}
                        width={20}
                      />
                    </Link>
                  </div>
                  {isDeviceSecurityStatusEnabled() && !activeProfileProxy && (
                    <DeviceSetupMenuAction onClose={onClose} />
                  )}
                  <HeaderBookmarksLink onClose={onClose} />
                  <HeaderArtworkDocumentationLink
                    onClose={onClose}
                    enabled={artworkDocumentationEnabled}
                  />
                  <button
                    onClick={() => {
                      void runMenuAction({
                        action: () =>
                          signOutAndRemoveLocalData(
                            "profile",
                            seizeDisconnectAndLogout
                          ),
                        pendingKey: "logout",
                        errorMessage: t(locale, "auth.signOut.error.retry"),
                      });
                    }}
                    disabled={pendingAction !== null}
                    type="button"
                    aria-label={t(locale, "headerUserMenu.logout")}
                    className="tw-relative tw-grid tw-h-full tw-w-full tw-cursor-pointer tw-select-none tw-grid-cols-[1.5rem_minmax(0,1fr)] tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-none tw-bg-transparent tw-px-3 tw-py-2.5 tw-text-left tw-text-md tw-font-medium tw-text-iron-300 tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800 hover:tw-text-iron-50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                  >
                    <FontAwesomeSvgIcon
                      icon={faRightFromBracket}
                      height={20}
                      width={20}
                    />
                    <span>{t(locale, "headerUserMenu.logout")}</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
