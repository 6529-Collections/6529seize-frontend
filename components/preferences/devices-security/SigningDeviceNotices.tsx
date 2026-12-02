"use client";

import { DeviceSecurityNotice } from "@/components/device-signing/DeviceSecurityNotice";
import { useSignedMessagesNoticeState } from "@/components/device-signing/signedMessagesNoticeStorage";
import { canShowEncryptedDeviceNotices } from "@/components/e2ee/devices/encryptedDeviceNotices";
import type { ApiDeviceSecurityNotice } from "@/generated/models/ApiDeviceSecurityNotice";
import {
  deviceSecurityNoticeKey,
  useDeviceSecurityNotices,
} from "@/hooks/device-signing/useDeviceSecurityNotices";
import { useLocalDeviceKeys } from "@/hooks/device-signing/useLocalDeviceKeys";
import { useSignedMessagesAccount } from "@/hooks/device-signing/useSignedMessagesAccount";
import { useE2ee } from "@/hooks/e2ee/useE2ee";

/**
 * Devices & security's alerts for new signed-posts devices. The page marks
 * them "New" (useAnnouncedDevices), so it offers the same answer as the
 * wave composer: It was me or Revoke. A device that can also read encrypted
 * DMs is announced by E2eeNewDeviceNotice while encrypted messages run here;
 * this covers it otherwise. As in the composer, this browser's own key is
 * never announced to itself.
 */
export function SigningDeviceNotices() {
  const address = useSignedMessagesAccount();
  const { notices, removeNotice } = useDeviceSecurityNotices(address !== null);
  const local = useLocalDeviceKeys(address);
  const { localGrantIds } = useSignedMessagesNoticeState(address);
  const { status, localDeviceKey } = useE2ee();
  if (!notices || !local.loaded || local.failed) {
    return null;
  }
  const encryptedShown = canShowEncryptedDeviceNotices(status, localDeviceKey);
  const announced = (notice: ApiDeviceSecurityNotice) =>
    notice.signing_grant_id !== null &&
    notice.signing_device_key !== null &&
    (notice.encrypted_dm_device_key === null || !encryptedShown) &&
    !local.publicKeys.includes(notice.signing_device_key.toLowerCase()) &&
    localGrantIds?.includes(notice.signing_grant_id) !== true;
  const pending = notices.filter(announced);
  if (!pending.length) {
    return null;
  }
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      {pending.map((notice) => (
        <DeviceSecurityNotice
          key={deviceSecurityNoticeKey(notice)}
          notice={notice}
          onHandled={removeNotice}
        />
      ))}
    </div>
  );
}
