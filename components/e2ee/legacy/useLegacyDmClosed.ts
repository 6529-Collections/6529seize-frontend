"use client";

import { isE2eeEnabled } from "@/config/e2eeEnv";
import { useE2eeNow } from "../useE2eeNow";
import { isLegacyDmClosed } from "./legacyDmRetention";

/**
 * True once unencrypted ("legacy") DMs are closed: encrypted messages are on
 * and the deletion date has passed. Their history is deleted from 6529's
 * servers, so the app shows no trace of them: no list, no unread count, no
 * drops. False wherever `enabled` is false and before the first client tick
 * (`now` is 0 on the server and during hydration), the same rule as the
 * closed notice in `LegacyDmComposerGate`.
 */
export function useLegacyDmClosed(enabled = true): boolean {
  const now = useE2eeNow();
  return enabled && isE2eeEnabled() && now > 0 && isLegacyDmClosed(now);
}
