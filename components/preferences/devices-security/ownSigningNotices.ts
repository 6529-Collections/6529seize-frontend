"use client";

import { useSignedMessagesNoticeState } from "@/components/device-signing/signedMessagesNoticeStorage";
import type { ApiDeviceSecurityNotice } from "@/generated/models/ApiDeviceSecurityNotice";
import { useLocalDeviceKeys } from "@/hooks/device-signing/useLocalDeviceKeys";
import { useSignedMessagesAccount } from "@/hooks/device-signing/useSignedMessagesAccount";

/**
 * Which signed-posts notices are this browser's own, so they are never
 * announced to it: its signing key, or a grant it remembers as its own
 * (which still counts after the browser lost the key). Null until the key
 * store is read; an unreadable store says nothing about which grants are
 * this browser's, so it stays null then too.
 */
export function useOwnSigningNotice():
  | ((notice: ApiDeviceSecurityNotice) => boolean)
  | null {
  const address = useSignedMessagesAccount();
  const local = useLocalDeviceKeys(address);
  const { localGrantIds } = useSignedMessagesNoticeState(address);
  if (!local.loaded || local.failed) {
    return null;
  }
  return (notice) =>
    (notice.signing_device_key !== null &&
      local.publicKeys.includes(notice.signing_device_key.toLowerCase())) ||
    (notice.signing_grant_id !== null &&
      localGrantIds?.includes(notice.signing_grant_id) === true);
}
