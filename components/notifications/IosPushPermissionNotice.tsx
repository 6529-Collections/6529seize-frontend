"use client";

import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { useEffect, useState } from "react";

const NOTIFICATION_SETTINGS_PLUGIN = "NotificationSettings";
let notificationSettings: { open(): Promise<void> } | undefined;

export default function IosPushPermissionNotice({
  isActive,
}: {
  readonly isActive: boolean;
}) {
  const locale = useBrowserLocale();
  const [denied, setDenied] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!isActive) return;
    let current = true;
    void PushNotifications.checkPermissions().then(
      ({ receive }) => {
        if (current) setDenied(receive === "denied");
      },
      () => {
        if (current) setDenied(false);
      }
    );
    return () => {
      current = false;
    };
  }, [isActive]);

  if (!denied) return null;

  const canOpenSettings =
    !openFailed && Capacitor.isPluginAvailable(NOTIFICATION_SETTINGS_PLUGIN);

  const openSettings = async () => {
    setOpening(true);
    try {
      notificationSettings ??= registerPlugin<{ open(): Promise<void> }>(
        NOTIFICATION_SETTINGS_PLUGIN
      );
      await notificationSettings.open();
    } catch {
      setOpenFailed(true);
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="tw-mx-4 tw-mt-4 tw-shrink-0 tw-rounded-lg tw-border tw-border-iron-800 tw-bg-iron-900/50 tw-p-3 sm:tw-mx-6">
      <output className="tw-mb-2 tw-block tw-text-sm tw-text-iron-300">
        {t(locale, "appSidebar.pushNotificationsOff")}
      </output>
      {canOpenSettings ? (
        <Button
          type="button"
          variant="secondary"
          size="md"
          loading={opening}
          disabled={opening}
          onClick={() => void openSettings()}
        >
          {t(locale, "appSidebar.openNotificationSettings")}
        </Button>
      ) : (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "appSidebar.enableNotificationsManually")}
        </p>
      )}
    </div>
  );
}
