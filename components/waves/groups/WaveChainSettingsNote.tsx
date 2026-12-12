"use client";

import { useAuth } from "@/components/auth/Auth";
import { useWaveChainSettings } from "@/components/waves/specs/useWaveChainSettings";
import type { ApiWave } from "@/generated/models/ApiWave";
import { canEditWave } from "@/helpers/waves/waves.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-chain-settings";

/**
 * In a moved wave, the line at the Access settings that says what this site
 * can change there: for the wave's managers on the 6529 Network, that its
 * groups and chat status can't be changed here yet; for someone 6529.io
 * lists as an admin whom the chain doesn't let sign, who can.
 */
export default function WaveChainSettingsNote({
  wave,
}: {
  readonly wave: ApiWave;
}) {
  const { connectedProfile, activeProfileProxy } = useAuth();
  const locale = useBrowserLocale();
  const { onChain, manager } = useWaveChainSettings(wave);
  if (!onChain || activeProfileProxy || !connectedProfile) {
    return null;
  }
  let key:
    | "waves.chainSettings.accessNotYet"
    | "waves.chainSettings.notManager"
    | "waves.chainSettings.unknown"
    | null = null;
  if (manager === "yes") {
    key = "waves.chainSettings.accessNotYet";
  } else if (
    (manager === "no" || manager === "unknown") &&
    canEditWave({ connectedProfile, activeProfileProxy, wave })
  ) {
    key =
      manager === "no"
        ? "waves.chainSettings.notManager"
        : "waves.chainSettings.unknown";
  }
  if (key === null) {
    return null;
  }
  return (
    <p className="tw-mb-0 tw-px-2 tw-pt-2 tw-text-xs tw-leading-5 tw-text-iron-400">
      {t(locale, key)}
    </p>
  );
}
