"use client";

import {
  E2eePhoneHeader,
  E2eePhoneHeaderTitle,
} from "@/components/e2ee/ui/E2eePhoneHeader";
import { getEncryptedMessagesRoute } from "@/helpers/navigation.helpers";
import { usePhoneMessagesLayout } from "@/hooks/usePhoneMessagesLayout";
import { getPreferencesUnderlineTabClasses } from "@/components/common/underlineTabStyles";

import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import ProfilePreferencesSettings from "@/components/header/ProfilePreferencesSettings";
import ContentPreferencesSettings from "@/components/preferences/ContentPreferencesSettings";
import DevicesSecuritySettings from "@/components/preferences/devices-security/DevicesSecuritySettings";
import { isDevicesSecurityEnabled } from "@/components/preferences/devices-security/devicesSecurityFeature";
import ReportsPreferencesSettings from "@/components/preferences/ReportsPreferencesSettings";
import TimeZonePreferencesSettings from "@/components/preferences/TimeZonePreferencesSettings";
import UserSetUpProfileCta from "@/components/user/utils/set-up-profile/UserSetUpProfileCta";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import {
  getPreferencesHref,
  type PreferencesRouteTab,
} from "@/helpers/preferences-navigation";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/devices-security";
import { useE2eeBackupOff } from "@/hooks/e2ee/useE2eeBackup";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import Link from "next/link";

export type PreferencesTab =
  | "notifications"
  | "messages"
  | "blocked-profiles"
  | "reports"
  | "security"
  | "time-zone";

const TABS: ReadonlyArray<{
  readonly id: PreferencesTab;
  readonly routeTab: PreferencesRouteTab | undefined;
  readonly labelKey:
    | "preferences.tabs.notifications"
    | "preferences.tabs.messages"
    | "preferences.tabs.blockedProfiles"
    | "preferences.tabs.reports"
    | "preferences.tabs.security"
    | "preferences.tabs.timeZone";
}> = [
  {
    id: "notifications",
    routeTab: undefined,
    labelKey: "preferences.tabs.notifications",
  },
  {
    id: "messages",
    routeTab: "messages",
    labelKey: "preferences.tabs.messages",
  },
  {
    id: "blocked-profiles",
    routeTab: "blocked-profiles",
    labelKey: "preferences.tabs.blockedProfiles",
  },
  {
    id: "reports",
    routeTab: "reports",
    labelKey: "preferences.tabs.reports",
  },
  {
    id: "security",
    routeTab: "security",
    labelKey: "preferences.tabs.security",
  },
  {
    id: "time-zone",
    routeTab: "time-zone",
    labelKey: "preferences.tabs.timeZone",
  },
];

/** Devices & security exists while signed posts or encrypted DMs are enabled. */
const getVisibleTabs = () =>
  isDevicesSecurityEnabled()
    ? TABS
    : TABS.filter((tab) => tab.id !== "security");

export default function PreferencesPageClient({
  activeTab,
  returnToProfile = false,
  fromEncryptedMessages = false,
}: {
  readonly activeTab: PreferencesTab;
  readonly returnToProfile?: boolean | undefined;
  readonly fromEncryptedMessages?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  // A dot on Devices & security while encrypted backup is off.
  const backupOff = useE2eeBackupOff();
  const { isCapacitor } = useCapacitor();
  const { connectedProfile, fetchingProfile } = useAuth();
  const { connectionState, hasValidWalletAuth } = useSeizeConnectContext();
  const isLoadingProfile =
    fetchingProfile ||
    connectionState === "initializing" ||
    connectionState === "connecting";
  const needsProfile =
    !isLoadingProfile &&
    hasValidWalletAuth === true &&
    !connectedProfile?.handle;
  const canManagePreferences = Boolean(connectedProfile?.handle);
  // The time zone is saved on this device, so it needs no profile or sign-in.
  const isDeviceTab = activeTab === "time-zone";
  const profileHref = connectedProfile?.handle
    ? `/${encodeURIComponent(connectedProfile.handle)}`
    : null;

  const phoneLayout = usePhoneMessagesLayout();
  const showEncryptedHeader =
    phoneLayout && fromEncryptedMessages && activeTab === "security";
  const encryptedHref = getEncryptedMessagesRoute();

  const content = (
    <div className="tailwind-scope tw-min-h-dvh tw-w-full tw-border-y-0 tw-border-l-0 tw-border-r tw-border-solid tw-border-iron-800 tw-bg-black tw-px-4 tw-py-8 sm:tw-px-6 sm:tw-py-12">
      <div className="tw-mx-auto tw-w-full tw-max-w-5xl tw-@container/preferences">
        <div>
          {!isCapacitor && returnToProfile && profileHref && (
            <Link
              href={profileHref}
              className="tw-group -tw-ml-2 tw-mb-4 tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-md tw-px-2 tw-text-sm tw-font-medium tw-text-iron-300 tw-no-underline tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-iron-50"
            >
              <ArrowLeftIcon
                aria-hidden="true"
                className="tw-size-4 tw-flex-shrink-0 tw-transition-transform desktop-hover:group-hover:-tw-translate-x-0.5"
              />
              <span>{t(locale, "preferences.backToProfile")}</span>
            </Link>
          )}
          <h1 className="tw-m-0 tw-text-3xl tw-font-semibold tw-tracking-tight tw-text-iron-50">
            {t(locale, "preferences.title")}
          </h1>
          <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-400">
            {t(locale, "preferences.description")}
          </p>
        </div>

        <nav
          aria-label={t(locale, "preferences.tabs.ariaLabel")}
          className="tw-mt-8 tw-grid tw-grid-cols-2 tw-gap-2 @[42rem]/preferences:tw-flex @[42rem]/preferences:tw-gap-x-3 @[42rem]/preferences:tw-border-x-0 @[42rem]/preferences:tw-border-b @[42rem]/preferences:tw-border-t-0 @[42rem]/preferences:tw-border-solid @[42rem]/preferences:tw-border-iron-800 lg:@[42rem]/preferences:tw-gap-x-4"
        >
          {getVisibleTabs().map((tab) => {
            const isActive = tab.id === activeTab;
            return (
              <Link
                key={tab.id}
                href={getPreferencesHref({
                  tab: tab.routeTab,
                  fromProfile: returnToProfile,
                })}
                aria-current={isActive ? "page" : undefined}
                className={`tw-flex tw-min-h-11 tw-min-w-0 tw-items-center tw-justify-center tw-break-words tw-rounded-lg tw-px-2 tw-py-2 tw-text-center tw-text-sm tw-font-semibold tw-no-underline tw-transition-colors tw-duration-150 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400 @[42rem]/preferences:-tw-mb-px @[42rem]/preferences:tw-min-h-10 @[42rem]/preferences:tw-rounded-none @[42rem]/preferences:tw-border-x-0 @[42rem]/preferences:tw-border-b-2 @[42rem]/preferences:tw-border-t-0 @[42rem]/preferences:tw-border-solid @[42rem]/preferences:tw-px-1 @[42rem]/preferences:tw-py-4 @[42rem]/preferences:tw-text-left motion-reduce:tw-transition-none ${getPreferencesUnderlineTabClasses(
                  isActive
                )}`}
              >
                {t(locale, tab.labelKey)}
                {tab.id === "security" && backupOff ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="tw-ml-1.5 tw-inline-block tw-size-2 tw-shrink-0 tw-rounded-full tw-bg-amber-400"
                    />
                    <span className="tw-sr-only">
                      {`, ${t(locale, "devicesSecurity.tab.backupOff")}`}
                    </span>
                  </>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="tw-mt-6">
          {isDeviceTab && <TimeZonePreferencesSettings />}
          {!isDeviceTab && isLoadingProfile && (
            <output
              aria-label={t(locale, "profilePreferences.loading")}
              className="tw-flex tw-min-h-32 tw-items-center tw-justify-center tw-rounded-2xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950"
            >
              <span className="tw-size-6 tw-animate-spin tw-rounded-full tw-border-2 tw-border-iron-600 tw-border-t-primary-400" />
            </output>
          )}
          {!isDeviceTab && needsProfile && (
            <section className="tw-flex tw-flex-col tw-items-center tw-rounded-2xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-6 tw-text-center">
              <p className="tw-m-0 tw-text-sm tw-text-iron-400">
                {t(locale, "preferences.createProfile")}
              </p>
              <UserSetUpProfileCta className="tw-mt-4" />
            </section>
          )}
          {!isDeviceTab &&
            !isLoadingProfile &&
            !needsProfile &&
            !canManagePreferences && (
              <section className="tw-rounded-2xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-6">
                <p className="tw-m-0 tw-text-center tw-text-sm tw-text-iron-400">
                  {t(locale, "preferences.signIn")}
                </p>
              </section>
            )}
          {canManagePreferences && activeTab === "blocked-profiles" ? (
            <ContentPreferencesSettings
              key={connectedProfile?.id ?? "signed-out"}
            />
          ) : null}
          {canManagePreferences && activeTab === "reports" ? (
            <ReportsPreferencesSettings
              key={connectedProfile?.id ?? "signed-out"}
            />
          ) : null}
          {canManagePreferences &&
          activeTab === "security" &&
          isDevicesSecurityEnabled() ? (
            <DevicesSecuritySettings
              key={connectedProfile?.id ?? "signed-out"}
            />
          ) : null}
          {canManagePreferences &&
          (activeTab === "notifications" || activeTab === "messages") ? (
            <ProfilePreferencesSettings
              key={connectedProfile?.id ?? "signed-out"}
              activeTab={activeTab}
            />
          ) : null}
        </div>
      </div>
    </div>
  );

  if (!showEncryptedHeader) return content;
  return (
    <>
      <E2eePhoneHeader
        backHref={encryptedHref}
        backLabel={t(locale, "e2ee.conversation.backToMessages")}
      >
        <E2eePhoneHeaderTitle title={t(locale, "preferences.tabs.security")} />
      </E2eePhoneHeader>
      {content}
    </>
  );
}
