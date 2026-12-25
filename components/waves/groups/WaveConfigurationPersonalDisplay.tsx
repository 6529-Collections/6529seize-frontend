"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import TooltipIconButton from "@/components/common/TooltipIconButton";
import BoostedDropsDisplayPreference from "@/components/waves/boosted-drops/BoostedDropsDisplayPreference";
import { t } from "@/i18n/messages";
import { faInfoCircle } from "@fortawesome/free-solid-svg-icons";
import WavePanelSection from "./WavePanelSection";

export default function WaveConfigurationPersonalDisplay() {
  const locale = useBrowserLocale();
  const tooltipText = t(
    locale,
    "waveChat.boostedDrops.display.personalTooltip"
  );

  return (
    <WavePanelSection
      title={t(locale, "waveChat.boostedDrops.display.sectionTitle")}
      titleAccessory={
        <TooltipIconButton
          aria-label={t(
            locale,
            "waveChat.boostedDrops.display.personalTooltipAriaLabel"
          )}
          icon={faInfoCircle}
          tooltipPosition="left"
          tooltipText={tooltipText}
          tooltipWidth="tw-w-64"
        />
      }
    >
      <BoostedDropsDisplayPreference />
    </WavePanelSection>
  );
}
