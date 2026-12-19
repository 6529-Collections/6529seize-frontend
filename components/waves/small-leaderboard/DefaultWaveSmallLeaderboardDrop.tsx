import React from "react";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { DropContentPresentation } from "@/components/waves/drops/dropContentPresentation";
import { DropCardOpenButton } from "@/components/waves/drops/DropCardOpenButton";
import { WaveSmallLeaderboardTopThreeDrop } from "./WaveSmallLeaderboardTopThreeDrop";
import { WaveSmallLeaderboardDefaultDrop } from "./WaveSmallLeaderboardDefaultDrop";

interface DefaultWaveSmallLeaderboardDropProps {
  readonly drop: ExtendedDrop;
  readonly onDropClick: () => void;
  readonly contentPresentation?: DropContentPresentation | undefined;
  readonly isApproveWave?: boolean | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
  readonly outcomesVisible?: boolean | undefined;
}

export const DefaultWaveSmallLeaderboardDrop: React.FC<
  DefaultWaveSmallLeaderboardDropProps
> = ({
  drop,
  onDropClick,
  contentPresentation = "default",
  isApproveWave = false,
  isVotingClosed = false,
  isVotingControlsLocked = false,
  outcomesVisible = true,
}) => {
  return (
    <div className="tw-relative tw-isolate">
      {contentPresentation !== "proposalCard" && (
        <DropCardOpenButton
          title={drop.title}
          serialNo={drop.serial_no}
          onOpen={onDropClick}
        />
      )}
      <div className="tw-pointer-events-none tw-relative tw-z-0 [&_[data-tooltip-id]]:tw-pointer-events-auto [&_[role=button]]:tw-pointer-events-auto [&_[tabindex]]:tw-pointer-events-auto [&_a]:tw-pointer-events-auto [&_audio]:tw-pointer-events-auto [&_button]:tw-pointer-events-auto [&_input]:tw-pointer-events-auto [&_video]:tw-pointer-events-auto">
        {!isApproveWave && typeof drop.rank === "number" && drop.rank <= 3 ? (
          <WaveSmallLeaderboardTopThreeDrop
            drop={drop}
            onDropClick={onDropClick}
            contentPresentation={contentPresentation}
            outcomesVisible={outcomesVisible}
          />
        ) : (
          <WaveSmallLeaderboardDefaultDrop
            drop={drop}
            onDropClick={onDropClick}
            contentPresentation={contentPresentation}
            isApproveWave={isApproveWave}
            isVotingClosed={isVotingClosed}
            isVotingControlsLocked={isVotingControlsLocked}
            outcomesVisible={outcomesVisible}
          />
        )}
      </div>
    </div>
  );
};
