"use client";

import { ChainEntryEditSlot } from "@/components/chain-waves/ChainEntryEditSlot";
import WaveDropDeleteButton from "@/components/utils/button/WaveDropDeleteButton";
import { MemeCollaborationPanel } from "@/components/waves/memes/collaborations/MemeCollaborationPanel";
import { shouldLoadMemeCollaboration } from "@/components/waves/memes/collaborations/shouldLoadMemeCollaboration";
import VotingModal from "@/components/voting/VotingModal";
import { useVotingModalState } from "@/components/voting/useVotingModalState";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { SingleWaveDropContent } from "./SingleWaveDropContent";
import { SingleWaveDropInfoContainer } from "./SingleWaveDropInfoContainer";
import { SingleWaveDropInfoDetails } from "./SingleWaveDropInfoDetails";
import { WaveDropMetaRow } from "./WaveDropMetaRow";
import { WaveDropVoteSummary } from "./WaveDropVoteSummary";
import {
  DISABLED_DROP_VOTE_SUMMARY_STATE,
  type DropVoteSummaryState,
} from "./useDropVoteSummary";

interface SingleWaveDropInfoPanelProps {
  readonly drop: ExtendedDrop;
  readonly voteSummary?: DropVoteSummaryState | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
  readonly winningThreshold?: number | null | undefined;
}

export const SingleWaveDropInfoPanel = ({
  drop,
  voteSummary = DISABLED_DROP_VOTE_SUMMARY_STATE,
  isVotingClosed = false,
  isVotingControlsLocked = false,
  winningThreshold,
}: SingleWaveDropInfoPanelProps) => {
  const { canDelete, canShowVote, isVotingEnded, isWinner } =
    useDropInteractionRules(drop);
  const isChatWave = drop.drop_type === ApiDropType.Chat;
  const isVotingActionLocked = isVotingClosed || isVotingControlsLocked;
  const {
    isOpen: isVotingOpen,
    open: openVoting,
    close: closeVoting,
  } = useVotingModalState(isVotingActionLocked);
  const canShowVotingAction = canShowVote && !isVotingActionLocked;
  const shouldShowVotingEndedSummary = isVotingEnded || isVotingClosed;

  return (
    <>
      <SingleWaveDropInfoContainer>
        <div className="tw-px-4 tw-pb-8 @[640px]:tw-px-8 @[640px]:tw-pb-10">
          <div className="tw-mx-auto tw-max-w-3xl">
            <div className="tw-mb-6">
              <SingleWaveDropContent drop={drop} />
            </div>

            {!isChatWave && (
              <div className="tw-mb-6 tw-flex tw-justify-center">
                <WaveDropVoteSummary
                  drop={drop}
                  isWinner={isWinner}
                  isVotingEnded={shouldShowVotingEndedSummary}
                  canShowVote={canShowVotingAction}
                  onVoteClick={openVoting}
                  winningThreshold={winningThreshold}
                />
              </div>
            )}

            <WaveDropMetaRow drop={drop} isWinner={isWinner} />
            {shouldLoadMemeCollaboration(drop) && (
              <MemeCollaborationPanel
                key={drop.id}
                dropId={drop.id}
                authorId={drop.author.id}
              />
            )}

            {!isChatWave && (
              <div className="tw-mt-6">
                <SingleWaveDropInfoDetails
                  drop={drop}
                  voteSummary={voteSummary}
                />
              </div>
            )}
            <ChainEntryEditSlot drop={drop} />
            {canDelete && drop.drop_type !== ApiDropType.Winner && (
              <div className="tw-w-full tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pb-6 tw-pt-6">
                <WaveDropDeleteButton drop={drop} />
              </div>
            )}
          </div>
        </div>
      </SingleWaveDropInfoContainer>

      {!isChatWave && (
        <VotingModal drop={drop} isOpen={isVotingOpen} onClose={closeVoting} />
      )}
    </>
  );
};
