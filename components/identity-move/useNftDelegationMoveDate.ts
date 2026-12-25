"use client";

import { useIdentityMovePhase } from "@/hooks/useIdentityMovePhase";
import { formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { getIdentityFreezeAtMs } from "@/lib/identity-move/schedule";

/**
 * The day 6529 moved off NFTDelegation (the freeze), formatted for the
 * locale, once the switch-on has passed. Null before then, and in builds
 * without a freeze, so copy that describes the move only shows when it is
 * true and its date always matches the NFTDelegation notice.
 */
export function useNftDelegationMoveDate(
  locale: SupportedLocale
): string | null {
  const phase = useIdentityMovePhase();
  const freezeAtMs = getIdentityFreezeAtMs();
  if (phase !== "moved" || freezeAtMs === null) {
    return null;
  }
  return formatUtcDate(locale, freezeAtMs, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
