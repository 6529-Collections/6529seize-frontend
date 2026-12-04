"use client";

import { isE2eeEnabled } from "@/config/e2eeEnv";
import { useE2eeNow } from "../useE2eeNow";
import { isLegacyDmClosed } from "./legacyDmRetention";

/**
 * Whether a direct message wave is an unencrypted DM that has closed: in
 * builds with encrypted DMs, from the deletion time on. Before the first
 * client tick the time is 0, which never counts as closed.
 */
export function useLegacyDmClosed(isDirectMessage: boolean): boolean {
  const now = useE2eeNow();
  return isDirectMessage && isE2eeEnabled() && now > 0 && isLegacyDmClosed(now);
}
