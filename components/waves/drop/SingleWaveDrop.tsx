"use client";

import React from "react";
import { useWaveSingleWaveDropRendererSet } from "./singleWaveDropRendererRegistry";
import type { SingleWaveDropProps } from "../drops/participation/participationRenderer.types";
import { useCompetitionDrop } from "@/hooks/competitions/useCompetitionDrop";
import { useWaveMoveForWrites } from "@/hooks/useWaveMoveForWrites";
import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import { withStaysOnSite } from "@/lib/waves-move/scope";

// The drop's controls follow its wave's part in the move to the 6529
// Network, wherever the drop opens (a wave, notifications, a profile). The
// page opens outside the wave's own scope, and 6529.io's v2 wave objects
// don't say it, so the drop's decision says it, or the wave is read before a
// vote or withdrawal goes anywhere.
export const SingleWaveDrop: React.FC<SingleWaveDropProps> = (props) => {
  const drop = useCompetitionDrop(props.drop, { loadDetail: true });
  const competition = drop.competition_context?.data.competition;
  const { source, writeCheck } = useWaveMoveForWrites(drop.wave.id, [
    drop.wave,
    competition?.wave_id === drop.wave.id ? competition : null,
  ]);
  return (
    <WavesMoveScope
      wave={withStaysOnSite(drop.wave, source)}
      waveId={drop.wave.id}
      dropId={drop.id}
      writeCheck={writeCheck}
    >
      <SingleWaveDropContent {...props} drop={drop} />
    </WavesMoveScope>
  );
};

const SingleWaveDropContent: React.FC<SingleWaveDropProps> = ({
  drop: initialDrop,
  onClose,
}) => {
  const { SingleWaveDrop: SingleWaveDropRenderer } =
    useWaveSingleWaveDropRendererSet(
      initialDrop.wave.id,
      initialDrop.competition_context?.data.competition?.capabilities
    );

  return <SingleWaveDropRenderer drop={initialDrop} onClose={onClose} />;
};
