"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useLayout } from "../layout/LayoutContext";
import { useWave } from "@/hooks/useWave";
import type { ApiWave } from "@/generated/models/ApiWave";
import { MyStreamWaveSearch } from "./MyStreamWaveSearch";
import MyStreamWaveTabsMeme from "./MyStreamWaveTabsMeme";
import MyStreamWaveTabsDefault from "./MyStreamWaveTabsDefault";
import { WaveSectionsOpenProvider } from "./PhoneWaveTabs";
import useDeviceInfo from "../../../../hooks/useDeviceInfo";
import type { WaveViewMode } from "@/hooks/useWaveViewMode";
import type { ChatSubmitDropAction } from "../chatSubmitDrop.types";

interface MyStreamWaveTabsProps {
  readonly wave: ApiWave;
  readonly competitionSubmissionReady?: boolean | undefined;
  readonly viewMode: WaveViewMode;
  readonly onToggleViewMode: () => void;
  readonly showGalleryToggle: boolean;
  readonly activeCurationId?: string | null | undefined;
  readonly onSelectCuration?: ((curationId: string | null) => void) | undefined;
  readonly chatSubmitDropAction?: ChatSubmitDropAction | null | undefined;
}

export const MyStreamWaveTabs: React.FC<MyStreamWaveTabsProps> = ({
  wave,
  viewMode,
  onToggleViewMode,
  showGalleryToggle,
  activeCurationId = null,
  onSelectCuration = () => {},
  chatSubmitDropAction = null,
  competitionSubmissionReady = false,
}) => {
  const { isMemesWave } = useWave(wave);
  const { registerRef } = useLayout();
  const { isApp } = useDeviceInfo();

  // Reference to store tabs element for local measurements
  const tabsElementRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isApp) {
      registerRef("tabs", null);
    }
  }, [isApp, registerRef]);

  // Callback function to set tabs element reference
  const setTabsRef = useCallback(
    (element: HTMLDivElement | null) => {
      // Update local ref
      tabsElementRef.current = element;

      // Register with LayoutContext
      registerRef("tabs", element);
    },
    [registerRef]
  );

  if (isApp) {
    return null;
  }

  return (
    <MyStreamWaveSearch
      key={wave.id}
      wave={wave}
      onSelectCuration={onSelectCuration}
    >
      {/* Above the swap below, and reset with each wave: a phone's open
          "Wave sections" sheet stays open when the competition row
          replaces the default one. */}
      <WaveSectionsOpenProvider>
        <div className="tw-flex-shrink-0" ref={setTabsRef} id="tabs-container">
          <div className="tw-w-full tw-bg-iron-950">
            <div className="tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-3">
              {competitionSubmissionReady && isMemesWave ? (
                <MyStreamWaveTabsMeme
                  wave={wave}
                  activeCurationId={activeCurationId}
                  onSelectCuration={onSelectCuration}
                />
              ) : (
                <MyStreamWaveTabsDefault
                  wave={wave}
                  viewMode={viewMode}
                  onToggleViewMode={onToggleViewMode}
                  showGalleryToggle={showGalleryToggle}
                  activeCurationId={activeCurationId}
                  onSelectCuration={onSelectCuration}
                  chatSubmitDropAction={chatSubmitDropAction}
                />
              )}
            </div>
          </div>
        </div>
      </WaveSectionsOpenProvider>
    </MyStreamWaveSearch>
  );
};
