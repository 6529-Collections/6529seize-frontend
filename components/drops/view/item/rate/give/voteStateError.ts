import "@/i18n/namespaces/wave-drop-controls";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { DropVoteState } from "@/hooks/drops/types";

const VOTE_STATE_ERROR_KEYS: Record<DropVoteState, MessageKey | null> = {
  [DropVoteState.NOT_LOGGED_IN]: "waveDropControls.vote.notLoggedIn",
  [DropVoteState.NO_PROFILE]: "waveDropControls.vote.noProfile",
  [DropVoteState.PROXY]: "waveDropControls.vote.proxy",
  [DropVoteState.CANT_VOTE]: "waveDropControls.vote.cantVote",
  [DropVoteState.NO_CREDIT]: "waveDropControls.vote.noCredit",
  [DropVoteState.CAN_VOTE]: null,
  [DropVoteState.IS_WINNER]: null,
  [DropVoteState.VOTING_NOT_STARTED]: "waveDropControls.vote.votingNotStarted",
  [DropVoteState.VOTING_ENDED]: "waveDropControls.vote.votingEnded",
  [DropVoteState.PAUSED]: "wavesMove.paused",
};

export function getVoteStateError(
  locale: SupportedLocale,
  state: DropVoteState
): string | null {
  const key = VOTE_STATE_ERROR_KEYS[state];
  return key ? t(locale, key) : null;
}
