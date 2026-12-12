"use client";

import { useState } from "react";
import type { E2eeDeviceInfo } from "@/lib/e2ee/types";

/** The devices to confirm: this profile's active, unexpired ones, this one first. */
function enrolmentDevices(
  devices: readonly E2eeDeviceInfo[],
  now: number
): E2eeDeviceInfo[] {
  return devices
    .filter((device) => device.expiresAt > now)
    .toSorted(
      (a, b) =>
        Number(b.isThisDevice) - Number(a.isThisDevice) ||
        a.createdAt - b.createdAt
    );
}

/**
 * Snapshot every device that will be kept or revoked, including expired
 * devices. A change requires another review. Only devices listed when
 * the step first opened default to kept.
 */
export function usePqDeviceChoices(
  devices: readonly E2eeDeviceInfo[],
  now: number
) {
  const [snapshot, setReviewed] = useState<ReadonlyMap<string, boolean> | null>(
    null
  );
  const reviewed = snapshot ?? new Map<string, boolean>();
  const active = devices.filter((device) => device.revokedAt === null);
  const choices = enrolmentDevices(active, now);
  const changed =
    active.length !== reviewed.size ||
    active.some((device) => !reviewed.has(device.deviceKey));
  const kept = new Set(
    choices
      .filter(
        (device) =>
          device.isThisDevice || reviewed.get(device.deviceKey) === true
      )
      .map((device) => device.deviceKey)
  );

  const review = () => {
    setReviewed(
      new Map(
        active.map(({ deviceKey }) => [
          deviceKey,
          snapshot === null || reviewed.get(deviceKey) === true,
        ])
      )
    );
  };
  const toggle = (deviceKey: string, keep: boolean) => {
    setReviewed((current) => new Map(current).set(deviceKey, keep));
  };
  return {
    choices,
    kept,
    changed,
    review,
    toggle,
    confirmedDeviceKeys: [...reviewed.keys()],
    revoking: active.length - kept.size,
  };
}
