"use client";

import { useAuth } from "@/components/auth/Auth";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { DropVoteState } from "./types";
import { Time } from "@/helpers/time";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import {
  isEntryDrop,
  isEntryKnownOutOfRunning,
} from "@/helpers/waves/entry-drop.helpers";

interface DropInteractionRules {
  canShowVote: boolean; // determines if voting UI should be visible
  canVote: boolean; // determines if voting is enabled
  voteState: DropVoteState; // reason for current vote state
  canDelete: boolean; // determines if delete is allowed
  canSetPinnedDrop: boolean; // determines if wave pinned drop can be changed
  isAuthor: boolean; // determines if current user is the author
  isWinner: boolean; // determines if drop is a winner
  isVotingEnded: boolean; // determines if the voting period has ended for this drop's wave
  winningRank?: number | undefined; // rank of the winning drop if applicable
}

/**
 * Hook to determine various interaction rules for a drop
 * @param drop The drop to check rules for
 * @returns Object containing boolean flags for different interaction possibilities
 */
export function useDropInteractionRules(drop: ApiDrop): DropInteractionRules {
  const auth = useAuth();
  const { connectedProfile } = auth;
  const hasProfileSession = canReplyFromSession(auth);
  const votesPaused = useWavesWritesPaused("votes");
  const entriesPaused = useWavesWritesPaused("entries");
  // Deleting someone else's entry is moderation, which stays closed from the
  // freeze until it opens on the 6529 Network.
  const entryModerationPaused = useWavesWritesPaused();

  // Check if this is a winner drop
  const isWinner = drop.drop_type === ApiDropType.Winner;
  const winningRank = isWinner ? drop.winning_context?.place : undefined;

  // Determine vote state in order of precedence
  const getVoteState = (): DropVoteState => {
    if (!connectedProfile || !auth.isAuthenticated || auth.fetchingProfile) {
      return DropVoteState.NOT_LOGGED_IN;
    }
    if (!connectedProfile.handle?.trim()) {
      return DropVoteState.NO_PROFILE;
    }
    if (!hasProfileSession) {
      return DropVoteState.PROXY;
    }

    // Check for winner state before other checks
    if (isWinner) {
      return DropVoteState.IS_WINNER;
    }

    // Check if voting period has started or ended
    const now = Time.currentMillis();

    // Check if voting period hasn't started yet
    if (
      drop.drop_type !== ApiDropType.Chat &&
      drop.wave.voting_period_start &&
      now < drop.wave.voting_period_start
    ) {
      return DropVoteState.VOTING_NOT_STARTED;
    }

    // Check if voting period has ended
    if (
      drop.drop_type !== ApiDropType.Chat &&
      drop.wave.voting_period_end &&
      now > drop.wave.voting_period_end
    ) {
      return DropVoteState.VOTING_ENDED;
    }

    if (drop.id.startsWith("temp-")) {
      return DropVoteState.CANT_VOTE;
    }
    if (
      (drop.drop_type === ApiDropType.Participatory &&
        !drop.wave.authenticated_user_eligible_to_vote) ||
      (drop.drop_type === ApiDropType.Chat &&
        !drop.wave.authenticated_user_eligible_to_chat)
    ) {
      return DropVoteState.CANT_VOTE;
    }

    // Votes on entries move to the 6529 Network: shown, but not changeable
    // here. Ratings of chat drops stay on this site.
    if (votesPaused && drop.drop_type !== ApiDropType.Chat) {
      return DropVoteState.PAUSED;
    }

    if (!drop.context_profile_context?.max_rating) {
      return DropVoteState.NO_CREDIT;
    }

    return DropVoteState.CAN_VOTE;
  };

  const voteState = getVoteState();

  // Base rules that apply to all interactions
  const baseRules =
    hasProfileSession && // must have an authenticated own-profile session
    !drop.id.startsWith("temp-"); // must not be temporary drop

  // Rules for showing vote UI - show only if none of these states are active
  // Hide voting UI in various cases
  const canShowVote = ![
    DropVoteState.NOT_LOGGED_IN,
    DropVoteState.NO_PROFILE,
    DropVoteState.PROXY,
    DropVoteState.CANT_VOTE,
    DropVoteState.IS_WINNER, // Hide for winner drops
    DropVoteState.VOTING_NOT_STARTED, // Hide when voting hasn't started yet
    DropVoteState.VOTING_ENDED, // Hide when voting period has ended
  ].includes(voteState);

  // Can vote only if state is CAN_VOTE (not IS_WINNER or other states)
  const canVote = voteState === DropVoteState.CAN_VOTE;

  const isAuthor =
    !drop.author.is_anonymous &&
    !!connectedProfile?.handle &&
    connectedProfile.handle === drop.author.handle;

  const isAdmin = drop.wave.authenticated_user_admin;
  const adminDropDeletionEnabled = drop.wave.admin_drop_deletion_enabled;
  const canDeleteAsAdmin = isAdmin && adminDropDeletionEnabled;
  // Waves with open replies let posters and admins remove replies.
  const canDeleteAsReplyModerator =
    !!drop.reply_to && drop.wave.authenticated_user_can_delete_replies === true;
  // Deleting an entry withdraws or disqualifies it, which moves to the 6529
  // Network with the other entry changes. Chat drops stay deletable. An entry
  // the API still types as chat, before its decision is read, is an entry.
  const isEntry = isEntryDrop(drop);
  const isEntryDeletePaused = entriesPaused && isEntry;
  // On the 6529 Network an author withdraws their own entry while it is in
  // the running; a winner stays, and so does an entry the page's decision
  // lookup says was withdrawn or disqualified.
  const isChainWithdrawal = isEntry && entryModerationPaused;
  const canDeleteEntryOrDrop = isChainWithdrawal
    ? isAuthor &&
      drop.drop_type !== ApiDropType.Winner &&
      !isEntryKnownOutOfRunning(drop)
    : isAuthor || canDeleteAsAdmin || canDeleteAsReplyModerator;
  // Delete rules
  // A post with a poll can't be deleted here once its wave moves: the poll
  // footer says why.
  const isPollDeletePaused = entryModerationPaused && !!drop.poll;
  const canDelete =
    baseRules &&
    !isEntryDeletePaused &&
    !isPollDeletePaused &&
    canDeleteEntryOrDrop;
  // The pinned drop is a wave setting, closed with the others.
  const canSetPinnedDrop = baseRules && isAdmin && !entryModerationPaused;

  // Check if voting has ended by comparing current time with voting period end time
  const now = Time.currentMillis();
  const isVotingEnded =
    drop.drop_type === ApiDropType.Participatory && drop.wave.voting_period_end
      ? now > drop.wave.voting_period_end
      : false;

  return {
    canShowVote,
    canVote,
    voteState,
    canDelete,
    canSetPinnedDrop,
    isAuthor,
    isWinner,
    isVotingEnded,
    ...(isWinner && winningRank ? { winningRank } : {}),
  };
}
