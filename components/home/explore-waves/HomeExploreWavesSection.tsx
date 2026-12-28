"use client";

import { MobileDiscoverWaves } from "@/components/waves/discovery/MobileDiscoverWaves";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { t } from "@/i18n/messages";
import { ExploreWavesSection } from "./ExploreWavesSection";

export default function HomeExploreWavesSection() {
  const phone = useMediaQuery("(max-width: 639px)");
  const locale = useBrowserLocale();
  return (
    <ExploreWavesSection
      renderMobileResults={
        phone
          ? (waves) => (
              <MobileDiscoverWaves
                home
                title={t(locale, "waves.discovery.activeDiscussions")}
                waves={waves}
              />
            )
          : undefined
      }
    />
  );
}
