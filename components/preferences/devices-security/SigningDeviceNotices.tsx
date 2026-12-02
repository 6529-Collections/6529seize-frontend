"use client";

import { DeviceSecurityNotice } from "@/components/device-signing/DeviceSecurityNotice";
import { canShowEncryptedDeviceNotices } from "@/components/e2ee/devices/encryptedDeviceNotices";
import type { ApiDeviceSecurityNotice } from "@/generated/models/ApiDeviceSecurityNotice";
import {
  deviceSecurityNoticeKey,
  useDeviceSecurityNotices,
} from "@/hooks/device-signing/useDeviceSecurityNotices";
import { useSignedMessagesAccount } from "@/hooks/device-signing/useSignedMessagesAccount";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { useOwnSigningNotice } from "./ownSigningNotices";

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
  const isOwn = useOwnSigningNotice();
  const { status, localDeviceKey } = useE2ee();
  if (!notices || !isOwn) {
    return null;
  }
  const encryptedShown = canShowEncryptedDeviceNotices(status, localDeviceKey);
  const announced = (notice: ApiDeviceSecurityNotice) =>
    notice.signing_grant_id !== null &&
    notice.signing_device_key !== null &&
    (notice.encrypted_dm_device_key === null || !encryptedShown) &&
    !isOwn(notice);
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
