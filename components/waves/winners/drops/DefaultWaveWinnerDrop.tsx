import { DropCardOpenButton } from "@/components/waves/drops/DropCardOpenButton";
import WaveDropActionsOpen from "@/components/waves/drops/WaveDropActionsOpen";
import type { ApiWaveDecisionWinner } from "@/generated/models/ApiWaveDecisionWinner";
import { formatNumber } from "@/i18n/format";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import "@/i18n/namespaces/wave-feedback";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { convertApiDropToExtendedDrop } from "@/helpers/waves/drop.helpers";
import { WAVE_VOTING_LABELS } from "@/helpers/waves/waves.constants";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import React from "react";
import { useWaveWinnerMenu } from "./useWaveWinnerMenu";
import { WaveWinnersDropHeader } from "./header/WaveWinnersDropHeader";
import WaveWinnersDropHeaderAuthorPfp from "./header/WaveWinnersDropHeaderAuthorPfp";
import WaveWinnersDropHeaderTotalVotes from "./header/WaveWinnersDropHeaderTotalVotes";
import WaveWinnersDropHeaderVoters from "./header/WaveWinnersDropHeaderVoters";
import WaveWinnersDropOutcome from "./header/WaveWinnersDropOutcome";
import { WaveWinnersDropContent } from "./WaveWinnersDropContent";
import { WaveWinnerIdentity } from "../identity/WaveWinnerIdentity";
import type { DropContentPresentation } from "@/components/waves/drops/dropContentPresentation";
import { QUORUM_PROPOSAL_CARD_SURFACE_CLASS } from "@/components/waves/drops/dropContentPresentation";

interface DefaultWaveWinnersDropProps {
  readonly winner: ApiWaveDecisionWinner;
  readonly onDropClick: (drop: ExtendedDrop) => void;
  readonly isApprovalWave?: boolean | undefined;
  readonly contentPresentation?: DropContentPresentation | undefined;
  readonly outcomesVisible?: boolean | undefined;
}

export const DefaultWaveWinnersDrop: React.FC<DefaultWaveWinnersDropProps> = ({
  winner,
  onDropClick,
  isApprovalWave = false,
  contentPresentation = "default",
  outcomesVisible = true,
}) => {
  const locale = useBrowserLocale();
  const extendedDrop = convertApiDropToExtendedDrop(winner.drop);
  const {
    hasTouchScreen,
    openDrop,
    handleClick,
    handleClickCapture,
    touchHandlers,
    menu,
  } = useWaveWinnerMenu(extendedDrop, onDropClick);

  // Check if user has voted
  const userContextRating = winner.drop.context_profile_context?.rating ?? 0;
  const hasUserVoted = userContextRating !== 0;
  const userVote = userContextRating;
  const isUserVoteNegative = userVote < 0;
  const isQuorumCompact = contentPresentation === "quorumCompact";
  const type = winner.drop.wave.voting_credit_type;
  const creditType =
    type === ApiWaveCreditType.CardSetTdh
      ? t(locale, "waveFeedback.voting.cardSetTdh")
      : WAVE_VOTING_LABELS[type] ||
        t(locale, "memes.waveFooter.uncastPower.votesVisible");

  return (
    <div
      onClickCapture={handleClickCapture}
      onClick={handleClick}
      className={`tw-group tw-relative tw-isolate tw-cursor-pointer tw-rounded-xl tw-transition-all tw-duration-200 tw-ease-out ${
        isQuorumCompact
          ? `tw-bg-iron-950 ${QUORUM_PROPOSAL_CARD_SURFACE_CLASS}`
          : "tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 desktop-hover:hover:tw-border-iron-700"
      }`}
    >
      <DropCardOpenButton
        title={winner.drop.title}
        serialNo={winner.drop.serial_no}
        onOpen={openDrop}
      />
      <div
        className={`tw-relative tw-z-0 tw-rounded-xl tw-p-4 ${isQuorumCompact ? "sm:tw-p-5" : ""}`}
        {...touchHandlers}
      >
        <div className="tw-relative tw-z-10 tw-flex tw-w-full tw-justify-between tw-gap-x-3 tw-border-0 tw-bg-transparent tw-text-left">
          <div
            className={`tw-flex tw-min-w-0 tw-flex-1 tw-gap-x-3 ${
              isApprovalWave ? "tw-items-start tw-pb-3" : ""
            }`}
          >
            <WaveWinnersDropHeaderAuthorPfp winner={winner} />
            <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-y-2">
              <WaveWinnersDropHeader
                winner={winner}
                showVotingInfo={false}
                isApprovalWave={isApprovalWave}
              />
              <WaveWinnersDropContent
                winner={winner}
                isCompetitionDrop={true}
                contentPresentation={contentPresentation}
              />
            </div>
          </div>

          {/* Show open icon when not a touch device */}
          {!hasTouchScreen && (
            <div className="tw-flex tw-flex-shrink-0 tw-items-start">
              <div className="tw-h-8">
                <WaveDropActionsOpen drop={extendedDrop} />
              </div>
            </div>
          )}
        </div>
        <div className="tw-ml-[3.25rem]">
          <div className="tw-flex tw-flex-col tw-gap-y-2">
            <WaveWinnerIdentity
              drop={winner.drop}
              variant="full"
              cardVariant="chat"
            />
            <div
              className={`tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2 tw-pt-3 ${
                isApprovalWave ? "tw-relative" : ""
              }`}
            >
              {isApprovalWave && !isQuorumCompact && (
                <span
                  aria-hidden="true"
                  className="tw-pointer-events-none tw-absolute tw-left-[-4.25rem] tw-right-[-1rem] tw-top-0 tw-h-px tw-bg-iron-800/60"
                />
              )}
              <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2">
                <WaveWinnersDropHeaderTotalVotes
                  winner={winner}
                  tight={isApprovalWave}
                />
                <WaveWinnersDropHeaderVoters
                  winner={winner}
                  tight={isApprovalWave}
                />
              </div>
              <div>
                <WaveWinnersDropOutcome
                  winner={winner}
                  outcomesVisible={outcomesVisible}
                />
              </div>
            </div>

            {/* User's vote */}
            {hasUserVoted && (
              <div
                lang={locale}
                className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-1.5"
              >
                <div className="tw-[overflow-wrap:anywhere] tw-flex tw-min-w-0 tw-flex-wrap tw-items-baseline tw-gap-x-1">
                  <span className="tw-text-sm tw-font-normal tw-text-iron-400">
                    {t(locale, "waves.myVotes.yourVotes")}:
                  </span>
                  <span
                    className={`tw-text-sm tw-font-semibold ${
                      isUserVoteNegative
                        ? "tw-text-rose-400"
                        : "tw-text-emerald-400"
                    }`}
                  >
                    {formatNumber(locale, userVote, {
                      maximumFractionDigits: 20,
                    })}{" "}
                    <span className="tw-font-normal tw-text-iron-400">
                      {creditType}
                    </span>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {menu}
    </div>
  );
};
