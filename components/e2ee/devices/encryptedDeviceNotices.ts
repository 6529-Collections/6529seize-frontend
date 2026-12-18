import type { E2eeUiStatus } from "@/hooks/e2ee/useE2ee";

/**
 * Whether the encrypted-DM new-device alert (E2eeNewDeviceNotice) shows the
 * server's device security notices: while encrypted messages run here with
 * this browser's device known, or at the device limit.
 */
export function canShowEncryptedDeviceNotices(
  status: E2eeUiStatus,
  localDeviceKey: string | null | undefined
): boolean {
  return (status === "ready" && !!localDeviceKey) || status === "device-limit";
}
