"use client";

import {
  getDeviceSignatureRefusedAt,
  isRefusalRecent,
  subscribeToDeviceSignatureRequirement,
} from "@/lib/device-signing/signature-requirement";
import { useSyncExternalStore } from "react";
import { useMinuteClock } from "./useMinuteClock";

/**
 * Whether 6529.io has lately refused an unsigned write because this device
 * must sign it (see signature-requirement.ts). Checked again each minute,
 * so the answer lapses with the signal.
 */
export function useDeviceSignatureRequired(): boolean {
  const nowMs = useMinuteClock();
  const refusedAtMs = useSyncExternalStore(
    subscribeToDeviceSignatureRequirement,
    getDeviceSignatureRefusedAt,
    () => null
  );
  // The minute clock rounds down; a refusal this minute still reads as recent.
  return isRefusalRecent(refusedAtMs, nowMs);
}
