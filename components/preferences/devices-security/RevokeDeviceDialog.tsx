"use client";

import { useState } from "react";
import { requestE2eeBackupSetup } from "@/components/e2ee/backup/backupSetupRequest";
import { RevokeThisBrowserDetails } from "@/components/e2ee/devices/RevokeThisBrowserDetails";
import { E2eeConfirmDialog } from "@/components/e2ee/ui/E2eeConfirmDialog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import type { SecurityDevice } from "./classifyDevices";
import { DeviceMeta } from "./DeviceParts";
import {
  DeviceActionUnavailableError,
  DeviceChangedError,
  DeviceNotRevocableError,
} from "./useSecurityDevices";

const isOn = (device: SecurityDevice, key: "signedPosts" | "encryptedDms") =>
  device[key]?.status === "active";

/** The device's encrypted DMs are this browser's own stored device. */
const ownsEncryptedDevice = (device: SecurityDevice) =>
  device.encryptedDevice?.isThisDevice === true;

/**
 * What stops, and what happens to its encrypted history: a revoke signed
 * here lets that device verify it and delete its chats; an unsigned one
 * (encrypted messages not running here) leaves them there.
 */
function getScopeKey(device: SecurityDevice, signed: boolean): MessageKey {
  const posts = isOn(device, "signedPosts");
  const dms = isOn(device, "encryptedDms");
  if (posts && dms) {
    return signed
      ? "devicesSecurity.revoke.bothSigned"
      : "devicesSecurity.revoke.bothUnsigned";
  }
  return dms ? "devicesSecurity.revoke.dms" : "devicesSecurity.revoke.posts";
}

function getCopy(
  locale: SupportedLocale,
  device: SecurityDevice | null,
  signed: boolean
) {
  const label = device?.label ?? "";
  if (device?.isThisDevice) {
    return {
      title: t(locale, "e2ee.devices.revokeThisTitle"),
      body: t(locale, "e2ee.devices.revokeThisConfirmBody", { label }),
      confirm: t(locale, "e2ee.devices.revokeThisConfirm"),
    };
  }
  return {
    title: t(locale, "devicesSecurity.revoke.title", { label }),
    body: device ? t(locale, getScopeKey(device, signed)) : "",
    confirm: t(locale, "e2ee.devices.revokeConfirm"),
  };
}

/**
 * What a revoke of this browser leaves in place: chats kept here (unsigned)
 * or on its other encrypted device, and signed posts it holds through
 * another device's grant.
 */
function ThisBrowserRevokeNotes({
  locale,
  device,
  signed,
}: {
  readonly locale: SupportedLocale;
  readonly device: SecurityDevice;
  readonly signed: boolean;
}) {
  const ownDevice = ownsEncryptedDevice(device);
  const chatsStay = isOn(device, "encryptedDms") && !(signed && ownDevice);
  const shared = device.sharedSignedPosts;
  return (
    <>
      {chatsStay ? (
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(
            locale,
            ownDevice
              ? "devicesSecurity.revoke.keepsHere"
              : "devicesSecurity.revoke.otherDeviceChats"
          )}
        </p>
      ) : null}
      {shared?.permission.status === "active" ? (
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(locale, "devicesSecurity.revoke.sharedPosts", {
            label: shared.sharedWith,
          })}
        </p>
      ) : null}
    </>
  );
}

const getErrorKey = (error: unknown): MessageKey => {
  if (error instanceof DeviceChangedError) {
    return "devicesSecurity.revokeChanged";
  }
  if (error instanceof DeviceNotRevocableError) {
    return "devicesSecurity.revokeNotNow";
  }
  return error instanceof DeviceActionUnavailableError
    ? "devicesSecurity.revokeUnavailable"
    : "e2ee.devices.revokeFailed";
};

/**
 * Confirms one revoke. The browser in use gets the stricter dialog: it can
 * delete the encrypted chats saved here, so it says whether a backup keeps
 * them and offers to set backup up first.
 */
export function RevokeDeviceDialog({
  device,
  localKeysUnreadable,
  signed,
  onRevoke,
  onClose,
}: {
  readonly device: SecurityDevice | null;
  readonly localKeysUnreadable: boolean;
  /** Signed by this browser's encrypted-DMs device (see useSecurityDevices). */
  readonly signed: boolean;
  readonly onRevoke: (device: SecurityDevice) => Promise<void>;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const copy = getCopy(locale, device, signed);
  // The dialog's own pending guard covers Cancel and close; Set up backup
  // first needs the same one, or it would close the dialog mid-revoke and
  // hide a failure.
  const [revoking, setRevoking] = useState(false);
  return (
    <E2eeConfirmDialog
      open={device !== null}
      title={copy.title}
      body={copy.body}
      confirmLabel={copy.confirm}
      errorKeyFor={getErrorKey}
      onConfirm={async () => {
        if (!device) {
          return;
        }
        setRevoking(true);
        try {
          await onRevoke(device);
        } finally {
          setRevoking(false);
        }
      }}
      onClose={onClose}
    >
      {device ? (
        <>
          <DeviceMeta locale={locale} device={device} />
          {device.isThisDevice ? (
            <>
              <RevokeThisBrowserDetails
                signedPosts={isOn(device, "signedPosts")}
                // Deleted here only by a signed revoke of this browser's
                // own encrypted device; an unsigned one deletes nothing.
                encryptedDms={
                  signed &&
                  isOn(device, "encryptedDms") &&
                  ownsEncryptedDevice(device)
                }
                setUpBackup={{
                  onClick: () => {
                    onClose();
                    requestE2eeBackupSetup();
                  },
                  disabled: revoking,
                }}
              />
              <ThisBrowserRevokeNotes
                locale={locale}
                device={device}
                signed={signed}
              />
            </>
          ) : (
            <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
              {t(locale, "devicesSecurity.revoke.after")}
            </p>
          )}
          {localKeysUnreadable ? (
            <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200">
              {t(locale, "signedMessages.devices.revokeMaybeThisDevice")}
            </p>
          ) : null}
        </>
      ) : null}
    </E2eeConfirmDialog>
  );
}
