"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/waves-right-panel";
import { t } from "@/i18n/messages";
import { useWaveConfiguration } from "@/hooks/waves/useWaveConfiguration";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import WaveAdminDropDeletion from "@/components/waves/specs/WaveAdminDropDeletion";
import WaveChatReplies from "@/components/waves/specs/WaveChatReplies";
import WaveChatStatus from "@/components/waves/specs/WaveChatStatus";
import WaveDisableLinks from "@/components/waves/specs/WaveDisableLinks";
import WaveSlowMode from "@/components/waves/specs/WaveSlowMode";
import WaveAccessGroups from "./WaveAccessGroups";
import WaveChainSettingsNote from "./WaveChainSettingsNote";
import WaveConfigurationAdminSettings from "./WaveConfigurationAdminSettings";
import WaveConfigurationDeleteChatHistory from "./WaveConfigurationDeleteChatHistory";
import WaveConfigurationPersonalDisplay from "./WaveConfigurationPersonalDisplay";
import WaveConfigurationRules from "./WaveConfigurationRules";
import WavePanelSection from "./WavePanelSection";

interface WaveConfigurationSectionsProps {
  readonly wave: ApiWave;
}

export default function WaveConfigurationSections({
  wave: source,
}: WaveConfigurationSectionsProps) {
  const locale = useBrowserLocale();

  const wave = useWaveConfiguration(source);
  const showChatStatus = source.wave.type !== ApiWaveType.Chat;
  const showChatSettings = wave.chat.enabled;
  const showChatSection = showChatStatus || showChatSettings;

  return (
    <div className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-pb-4">
      <WavePanelSection
        title={t(locale, "waves.sidebar.rightPanel.settings.access")}
      >
        <WaveAccessGroups wave={wave} includeCompetition={false} />
        <WaveAdminDropDeletion wave={wave} />
        <WaveChainSettingsNote wave={wave} />
      </WavePanelSection>

      {showChatSection && (
        <WavePanelSection
          title={t(locale, "waves.sidebar.rightPanel.settings.chat")}
        >
          <div>
            {showChatStatus && (
              <WaveChatStatus wave={wave} display="configuration" />
            )}
            {showChatSettings && (
              <>
                <WaveDisableLinks wave={wave} display="configuration" />
                <WaveSlowMode wave={wave} display="configuration" />
                <WaveChatReplies wave={wave} />
              </>
            )}
          </div>
        </WavePanelSection>
      )}

      {wave.wave.type === ApiWaveType.Chat && (
        <WaveConfigurationRules wave={wave} />
      )}
      <WaveConfigurationAdminSettings wave={wave} />
      <WaveConfigurationDeleteChatHistory wave={wave} />
      {showChatSettings && <WaveConfigurationPersonalDisplay />}
    </div>
  );
}
