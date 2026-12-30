"use client";

import type { ApiCompetitionCapability } from "@/generated/models/ApiCompetitionCapability";
import React, { useMemo } from "react";
import type { ComponentType } from "react";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import {
  resolveWaveParticipationVariant,
  competitionParticipationVariant,
  type WaveParticipationVariant,
} from "@/helpers/waves/wave-participation-presentation.helpers";
import { MemesLeaderboardDrop } from "@/components/memes/drops/MemesLeaderboardDrop";
import { DefaultWaveSmallLeaderboardDrop } from "@/components/waves/small-leaderboard/DefaultWaveSmallLeaderboardDrop";
import { MemesWaveSmallLeaderboardDrop } from "@/components/waves/small-leaderboard/MemesWaveSmallLeaderboardDrop";
import { QuorumWaveSmallLeaderboardDrop } from "@/components/waves/small-leaderboard/QuorumWaveSmallLeaderboardDrop";
import { DefaultWaveLeaderboardDrop } from "./drops/DefaultWaveLeaderboardDrop";
import { QuorumWaveLeaderboardDrop } from "./drops/QuorumWaveLeaderboardDrop";
import { useWaveProposalCardPresentation } from "@/hooks/waves/useWaveProposalCardPresentation";
import ContentModerationDropGate from "@/components/content-moderation/ContentModerationDropGate";

interface WaveLeaderboardDropRendererProps {
  readonly drop: ExtendedDrop;
  readonly wave: ApiWave;
  readonly onDropClick: (drop: ExtendedDrop) => void;
  readonly onDropContentClick?: ((drop: ExtendedDrop) => void) | undefined;
  readonly onOpenDrop?: (() => void) | undefined;
  readonly onVoteClick?: ((drop: ExtendedDrop) => void) | undefined;
  readonly onSourceDropDeleted?: (() => void) | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
  readonly winningThreshold?: number | null | undefined;
  readonly winningThresholdMinDurationMs?: number | null | undefined;
}

interface WaveSmallLeaderboardDropRendererProps {
  readonly drop: ExtendedDrop;
  readonly isApproveWave?: boolean | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
  readonly outcomesVisible?: boolean | undefined;
  readonly onDropClick: () => void;
}

interface WaveLeaderboardRendererSet {
  readonly LeaderboardDrop: ComponentType<WaveLeaderboardDropRendererProps>;
  readonly SmallLeaderboardDrop: ComponentType<WaveSmallLeaderboardDropRendererProps>;
}

interface ResolvedWaveLeaderboardRendererSet extends WaveLeaderboardRendererSet {
  readonly variant: WaveParticipationVariant;
}

const withContentModerationGate = <
  Props extends { readonly drop: ExtendedDrop },
>(
  Renderer: ComponentType<Props>,
  compact = false
): ComponentType<Props> => {
  const ModeratedRenderer = (props: Props) => (
    <ContentModerationDropGate drop={props.drop} compact={compact}>
      <Renderer {...props} />
    </ContentModerationDropGate>
  );
  ModeratedRenderer.displayName = "ModeratedLeaderboardDropRenderer";
  return ModeratedRenderer;
};

const WAVE_LEADERBOARD_VARIANT_OVERRIDES: Readonly<
  Partial<Record<string, WaveParticipationVariant>>
> = {};

const DefaultLeaderboardDropRenderer: React.FC<
  WaveLeaderboardDropRendererProps
> = ({
  drop,
  onDropClick,
  onDropContentClick,
  onOpenDrop,
  onVoteClick,
  isVotingClosed,
  isVotingControlsLocked,
  winningThreshold,
  winningThresholdMinDurationMs,
}) => {
  return (
    <DefaultWaveLeaderboardDrop
      drop={drop}
      onDropClick={onDropClick}
      onDropContentClick={onDropContentClick}
      onOpenDrop={onOpenDrop}
      onVoteClick={onVoteClick}
      isVotingClosed={isVotingClosed}
      isVotingControlsLocked={isVotingControlsLocked}
      winningThreshold={winningThreshold}
      winningThresholdMinDurationMs={winningThresholdMinDurationMs}
      mediaContainerHeightClassName="tw-h-96"
    />
  );
};

const ProposalCardLeaderboardDropRenderer: React.FC<
  WaveLeaderboardDropRendererProps
> = ({
  drop,
  onDropClick,
  onDropContentClick,
  onOpenDrop,
  onVoteClick,
  isVotingClosed,
  isVotingControlsLocked,
  winningThreshold,
  winningThresholdMinDurationMs,
}) => {
  return (
    <DefaultWaveLeaderboardDrop
      drop={drop}
      onDropClick={onDropClick}
      onDropContentClick={onDropContentClick}
      onOpenDrop={onOpenDrop}
      onVoteClick={onVoteClick}
      isVotingClosed={isVotingClosed}
      isVotingControlsLocked={isVotingControlsLocked}
      winningThreshold={winningThreshold}
      winningThresholdMinDurationMs={winningThresholdMinDurationMs}
      mediaContainerHeightClassName="tw-h-96"
      contentPresentation="proposalCard"
    />
  );
};

const ProposalCardSmallLeaderboardDropRenderer: React.FC<
  WaveSmallLeaderboardDropRendererProps
> = (props) => (
  <DefaultWaveSmallLeaderboardDrop
    {...props}
    contentPresentation="proposalCard"
  />
);

const QuorumLeaderboardDropRenderer: React.FC<
  WaveLeaderboardDropRendererProps
> = ({
  drop,
  onDropClick,
  onDropContentClick,
  onOpenDrop,
  onVoteClick,
  isVotingClosed,
  isVotingControlsLocked,
  winningThreshold,
  winningThresholdMinDurationMs,
}) => {
  return (
    <QuorumWaveLeaderboardDrop
      drop={drop}
      onDropClick={onDropClick}
      onDropContentClick={onDropContentClick}
      onOpenDrop={onOpenDrop}
      onVoteClick={onVoteClick}
      isVotingClosed={isVotingClosed}
      isVotingControlsLocked={isVotingControlsLocked}
      winningThreshold={winningThreshold}
      winningThresholdMinDurationMs={winningThresholdMinDurationMs}
    />
  );
};

const MemesLeaderboardDropRenderer: React.FC<
  WaveLeaderboardDropRendererProps
> = ({
  drop,
  wave,
  onDropClick,
  onVoteClick,
  onSourceDropDeleted,
  isVotingClosed,
  isVotingControlsLocked,
}) => {
  return (
    <MemesLeaderboardDrop
      isVotingClosed={isVotingClosed}
      isVotingControlsLocked={isVotingControlsLocked}
      drop={drop}
      wave={wave}
      onDropClick={onDropClick}
      onVoteClick={onVoteClick}
      onSourceDropDeleted={onSourceDropDeleted}
    />
  );
};

const ModeratedDefaultLeaderboardDropRenderer = withContentModerationGate(
  DefaultLeaderboardDropRenderer
);
const ModeratedDefaultSmallLeaderboardDrop = withContentModerationGate(
  DefaultWaveSmallLeaderboardDrop,
  true
);
const ModeratedMemesLeaderboardDropRenderer = withContentModerationGate(
  MemesLeaderboardDropRenderer
);
const ModeratedMemesSmallLeaderboardDrop = withContentModerationGate(
  MemesWaveSmallLeaderboardDrop,
  true
);
const ModeratedQuorumLeaderboardDropRenderer = withContentModerationGate(
  QuorumLeaderboardDropRenderer
);
const ModeratedQuorumSmallLeaderboardDrop = withContentModerationGate(
  QuorumWaveSmallLeaderboardDrop,
  true
);
const ModeratedProposalCardLeaderboardDropRenderer = withContentModerationGate(
  ProposalCardLeaderboardDropRenderer
);
const ModeratedProposalCardSmallLeaderboardDropRenderer =
  withContentModerationGate(ProposalCardSmallLeaderboardDropRenderer, true);

const WAVE_LEADERBOARD_RENDERERS: Readonly<
  Record<WaveParticipationVariant, WaveLeaderboardRendererSet>
> = {
  default: {
    LeaderboardDrop: ModeratedDefaultLeaderboardDropRenderer,
    SmallLeaderboardDrop: ModeratedDefaultSmallLeaderboardDrop,
  },
  memes: {
    LeaderboardDrop: ModeratedMemesLeaderboardDropRenderer,
    SmallLeaderboardDrop: ModeratedMemesSmallLeaderboardDrop,
  },
  curation: {
    LeaderboardDrop: ModeratedDefaultLeaderboardDropRenderer,
    SmallLeaderboardDrop: ModeratedDefaultSmallLeaderboardDrop,
  },
  quorum: {
    LeaderboardDrop: ModeratedQuorumLeaderboardDropRenderer,
    SmallLeaderboardDrop: ModeratedQuorumSmallLeaderboardDrop,
  },
};

export const useWaveLeaderboardRendererSet = (
  waveId: string | null | undefined,
  capabilities?: readonly ApiCompetitionCapability[]
): ResolvedWaveLeaderboardRendererSet => {
  const { isMemesWave, isCurationWave, isQuorumWave } = useSeizeSettings();
  const proposalCardPresentation = useWaveProposalCardPresentation(waveId);

  return useMemo(() => {
    const variant = capabilities
      ? competitionParticipationVariant(capabilities)
      : resolveWaveParticipationVariant({
          waveId,
          overrides: WAVE_LEADERBOARD_VARIANT_OVERRIDES,
          isMemesWave,
          isCurationWave,
          isQuorumWave,
        });

    const rendererSet = WAVE_LEADERBOARD_RENDERERS[variant];

    if (variant === "default" && proposalCardPresentation === "proposalCard") {
      return {
        variant,
        LeaderboardDrop: ModeratedProposalCardLeaderboardDropRenderer,
        SmallLeaderboardDrop: ModeratedProposalCardSmallLeaderboardDropRenderer,
      };
    }

    return {
      variant,
      ...rendererSet,
    };
  }, [
    capabilities,
    isCurationWave,
    isMemesWave,
    isQuorumWave,
    proposalCardPresentation,
    waveId,
  ]);
};
