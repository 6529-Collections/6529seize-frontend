"use client";

import { useAuth } from "@/components/auth/Auth";
import { useWaveChainSettings } from "@/components/waves/specs/useWaveChainSettings";
import type { ApiWave } from "@/generated/models/ApiWave";
import { canEditWave } from "@/helpers/waves/waves.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-chain-settings";

/** Show the Network role required for each access change, including when
 * the active profile has site admin rights but cannot sign the change.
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
    | "waves.chainSettings.groupChanges"
    | "waves.chainSettings.notManager"
    | "waves.chainSettings.unknown"
    | null = null;
  if (manager === "yes") {
    key = "waves.chainSettings.groupChanges";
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
