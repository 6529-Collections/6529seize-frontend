import { DropMode } from "../dropComposer.types";

/** Whether the composer opens as an entry (true) or as chat (false). */
export function getDefaultIsDropMode({
  canUseChatComposer,
  entriesPausedForMove,
  fixedDropMode,
  isParticipationEligible,
}: {
  readonly canUseChatComposer: boolean;
  readonly entriesPausedForMove: boolean;
  readonly fixedDropMode: DropMode;
  readonly isParticipationEligible: boolean;
}): boolean {
  if (fixedDropMode === DropMode.CHAT) return false;
  if (fixedDropMode === DropMode.PARTICIPATION) return true;
  // Chat while the move pauses entries.
  if (canUseChatComposer || entriesPausedForMove) return false;
  return isParticipationEligible;
}
