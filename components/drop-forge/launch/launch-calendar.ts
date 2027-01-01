import {
  getMintTimelineDetails,
  MAX_MODELED_MINT_NUMBER,
} from "@/components/meme-calendar/meme-calendar.helpers";
import { Time } from "@/helpers/time";
import { buildMemesPhases, type MemePhase } from "@/hooks/useManifoldClaim";
import type { ApiDropForgePhase } from "@/generated/models/ApiDropForgePhase";

// Match the backend's epoch cutover even while the claim metadata loads.
export function hasPublicQueue(claimId: number) {
  return (
    Number.isSafeInteger(claimId) &&
    claimId > 0 &&
    claimId <= MAX_MODELED_MINT_NUMBER &&
    getMintTimelineDetails(claimId).epochNumber >= 2
  );
}

export function launchCalendarPhases(
  mintDate: Date,
  saved: readonly ApiDropForgePhase[] | null | undefined
): MemePhase[] {
  if (saved === undefined) return [];
  const defaults = buildMemesPhases(Time.millis(mintDate.getTime()));
  if (saved === null) return defaults;
  if (saved.length !== defaults.length) return [];
  return defaults.flatMap((phase, index) => {
    const window = saved[index];
    if (
      !window ||
      !Number.isSafeInteger(window.start) ||
      !Number.isSafeInteger(window.end) ||
      window.end <= window.start
    )
      return [];
    return [
      {
        ...phase,
        start: Time.seconds(window.start),
        end: Time.seconds(window.end),
      },
    ];
  });
}
