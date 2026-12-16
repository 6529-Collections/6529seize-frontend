"use client";

import { useWaveConfiguration } from "@/hooks/waves/useWaveConfiguration";
import Link from "next/link";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useContext } from "react";
import { AuthContext } from "@/components/auth/Auth";
import WaveHeaderNameEdit from "./WaveHeaderNameEdit";
import { canEditWave } from "@/helpers/waves/waves.helpers";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { getWavePathRoute } from "@/helpers/navigation.helpers";
import WaveParentNavigation from "../WaveParentNavigation";
import { WaveInformationPanelContext } from "@/components/brain/mobile/WaveInformationPanelContext";
import { useWaveChainSettings } from "@/components/waves/specs/useWaveChainSettings";

const NAME_CLASS_NAME =
  "tw-m-0 tw-truncate tw-text-lg tw-font-medium tw-leading-normal tw-tracking-tight tw-text-iron-50";
const INTERACTIVE_NAME_CLASS_NAME = `${NAME_CLASS_NAME} tw-transition tw-duration-300 tw-ease-out desktop-hover:group-hover:tw-text-iron-400`;

export default function WaveHeaderName({
  wave: source,
}: {
  readonly wave: ApiWave;
}) {
  const wave = useWaveConfiguration(source);
  const informationSheet = useContext(WaveInformationPanelContext);
  const { connectedProfile, activeProfileProxy } = useContext(AuthContext);
  const isDirectMessage = wave.chat.scope.group?.is_direct_message ?? false;
  // In a moved wave the name is in the wave's document on the 6529 Network,
  // which its controller or an admin-group member changes there; the
  // network is asked only for someone 6529.io lists as the wave's admin.
  const listedAdmin = canEditWave({
    connectedProfile,
    activeProfileProxy,
    wave,
  });
  const { onChain, canSign } = useWaveChainSettings(wave, {
    ask: listedAdmin,
  });
  const wavesWritesPaused = useWavesWritesPaused("settings");
  // Never while acting as a proxy, in a moved wave as elsewhere.
  const showEdit =
    !wavesWritesPaused &&
    !isDirectMessage &&
    !activeProfileProxy &&
    (onChain ? canSign : listedAdmin);
  const showReadOnlyLink =
    informationSheet && !informationSheet.plainReadOnlyName;
  const readOnlyName = showReadOnlyLink ? (
    <Link
      href={getWavePathRoute(wave.id)}
      className="tw-block tw-min-w-0 tw-flex-1 tw-no-underline"
    >
      <h1 className={INTERACTIVE_NAME_CLASS_NAME}>{wave.name}</h1>
    </Link>
  ) : (
    <h1 className={`${NAME_CLASS_NAME} tw-min-w-0 tw-flex-1`}>{wave.name}</h1>
  );

  return (
    <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col">
      <WaveParentNavigation parentWave={wave.parent_wave} />
      <div className="tw-group tw-flex tw-min-w-0 tw-items-start tw-gap-x-2">
        {showEdit ? (
          <WaveHeaderNameEdit
            wave={wave}
            nameClassName={INTERACTIVE_NAME_CLASS_NAME}
          />
        ) : (
          readOnlyName
        )}
      </div>
    </div>
  );
}
