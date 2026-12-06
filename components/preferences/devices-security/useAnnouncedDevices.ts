"use client";

import { useMemo } from "react";
import { canShowEncryptedDeviceNotices } from "@/components/e2ee/devices/encryptedDeviceNotices";
import { useE2eeNewDevices } from "@/components/e2ee/devices/useE2eeNewDevices";
import { useDeviceSecurityNotices } from "@/hooks/device-signing/useDeviceSecurityNotices";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import type { SecurityDevice } from "./classifyDevices";
import { useOwnSigningNotice } from "./ownSigningNotices";

const NONE: ReadonlySet<string> = new Set();

/**
 * The devices the new-device alert announces, so Devices & security can
 * mark the same devices "New" until the alert is answered: the server's
 * pending device security notices, or, where the server has none, this
 * browser's own list of devices set up since it (the alert's fallback).
 * Like the alerts, it never marks this browser's own signing key or a grant
 * it remembers as its own, and marks no grant until it can tell. A notice
 * marks its devices only where one of the alerts shows it: the encrypted
 * DMs alert needs encrypted messages running here, the signing alert a
 * signing grant.
 */
export function useAnnouncedDevices(): (device: SecurityDevice) => boolean {
  const { devices, profileId, status, localDeviceKey } = useE2ee();
  const { notices } = useDeviceSecurityNotices(true);
  const { newDevices } = useE2eeNewDevices(
    profileId,
    devices,
    (status === "ready" || status === "device-limit") && notices === null
  );
  const own = localDeviceKey?.toLowerCase() ?? null;
  const encryptedShown = canShowEncryptedDeviceNotices(status, localDeviceKey);
  const isOwnSigning = useOwnSigningNotice();
  const { deviceKeys, grantIds } = useMemo(() => {
    if (!notices) {
      return {
        deviceKeys: new Set(newDevices.map((device) => device.deviceKey)),
        grantIds: NONE,
      };
    }
    const keys = new Set<string>();
    const grants = new Set<string>();
    for (const notice of notices) {
      const key = notice.encrypted_dm_device_key?.toLowerCase() ?? null;
      // As SigningDeviceNotices shows it: a grant and its device key.
      const signingShown =
        notice.signing_grant_id !== null &&
        notice.signing_device_key !== null &&
        isOwnSigning !== null &&
        !isOwnSigning(notice);
      if (key !== null && key !== own && (encryptedShown || signingShown)) {
        keys.add(key);
      }
      if (signingShown && notice.signing_grant_id !== null) {
        grants.add(notice.signing_grant_id);
      }
    }
    return { deviceKeys: keys, grantIds: grants };
  }, [encryptedShown, isOwnSigning, newDevices, notices, own]);
  return (device) =>
    (device.encryptedDevice !== null &&
      deviceKeys.has(device.encryptedDevice.deviceKey.toLowerCase())) ||
    (device.grant !== null && grantIds.has(device.grant.id));
}
