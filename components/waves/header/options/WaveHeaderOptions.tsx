"use client";

import IconButton from "@/components/utils/button/IconButton";

import CommonDropdownItemsDefaultWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsDefaultWrapper";
import CommonDropdownItemsMobileWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsMobileWrapper";
import {
  useWaveInformationPanel,
  WAVE_OPTIONS_VIEW,
} from "@/components/brain/mobile/WaveInformationPanelContext";
import { useMobileFormHistory } from "@/components/mobile-navigation/useMobileFormHistory";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { EllipsisVerticalIcon } from "@heroicons/react/24/outline";
import { useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import WaveDelete from "./delete/WaveDelete";
import { useWaveDeleteFlow } from "./delete/WaveDeleteFlowContext";
import WaveProfileWaveAction from "./profile-wave/WaveProfileWaveAction";

export default function WaveHeaderOptions({
  wave,
  showOwnerActions,
}: {
  readonly wave: ApiWave;
  readonly showOwnerActions: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const locale = useBrowserLocale();
  const panel = useWaveInformationPanel(
    t(locale, "waves.header.ownerOptionsTitle"),
    WAVE_OPTIONS_VIEW,
    "modal"
  );
  const {
    isOpen: isOptionsOpen,
    open: openOptions,
    close: closeOptions,
  } = panel;
  const isMobileLayoutViewport = useIsMobileLayoutViewport();
  const useMobileOptions = panel.isPhone || isMobileLayoutViewport;
  const useSheetActions = panel.isInSheet || useMobileOptions;
  const popupRole = useMobileOptions ? "dialog" : "menu";
  useMobileFormHistory(
    showOwnerActions && isOptionsOpen && panel.isPhone && !panel.isInSheet,
    closeOptions
  );
  const { requestDelete, completeMobileOptionsLeave } = useWaveDeleteFlow();
  // Closing a wave moves to the 6529 Network with its other settings. Direct
  // messages stay on this site.
  const isDirectMessage = wave.chat.scope.group?.is_direct_message ?? false;
  const wavesWritesPaused = useWavesWritesPaused() && !isDirectMessage;
  const keepOptionsOpenOnDelete = panel.isInSheet || panel.isPhone;

  if (!showOwnerActions) {
    return null;
  }

  const handleDeleteRequest = () => {
    if (!keepOptionsOpenOnDelete) closeOptions();
    requestDelete(wave);
    if (keepOptionsOpenOnDelete) completeMobileOptionsLeave();
  };

  const setOptionsOpen = (isOpen: boolean) => {
    if (isOpen) openOptions(buttonRef.current);
    else closeOptions();
  };

  const actions = (
    <li className="tw-list-none">
      <div
        className={
          useSheetActions
            ? "tw-grid tw-grid-cols-1 tw-gap-y-2 tw-pb-4"
            : "tw-flex tw-flex-col tw-gap-y-0.5 tw-py-1"
        }
      >
        <WaveProfileWaveAction
          wave={wave}
          isMobile={useSheetActions}
          onSuccess={closeOptions}
        />
        {!wavesWritesPaused && (
          <WaveDelete
            isMobile={useSheetActions}
            onDeleteRequest={handleDeleteRequest}
          />
        )}
      </div>
    </li>
  );

  let optionsSurface: ReactNode = null;
  if (panel.isInSheet) {
    if (isOptionsOpen && panel.container)
      optionsSurface = createPortal(
        <ul className="tw-m-0 tw-list-none tw-px-4">{actions}</ul>,
        panel.container
      );
  } else if (useMobileOptions) {
    optionsSurface = (
      <CommonDropdownItemsMobileWrapper
        isOpen={isOptionsOpen}
        setOpen={setOptionsOpen}
        label={t(locale, "waves.header.ownerOptionsTitle")}
        hideOnDesktopHover={false}
        zIndexClassName={panel.isPhone ? "tw-z-[1010]" : undefined}
        onAfterLeave={
          keepOptionsOpenOnDelete ? undefined : completeMobileOptionsLeave
        }
      >
        {actions}
      </CommonDropdownItemsMobileWrapper>
    );
  } else {
    optionsSurface = (
      <CommonDropdownItemsDefaultWrapper
        isOpen={isOptionsOpen}
        setOpen={setOptionsOpen}
        buttonRef={buttonRef}
        menuId="wave-header-options-menu"
        menuLabelledBy="options-menu-0-button"
      >
        {actions}
      </CommonDropdownItemsDefaultWrapper>
    );
  }

  return (
    <>
      <div className="tw-relative tw-z-20 tw-flex tw-h-8 tw-items-center">
        <IconButton
          ref={buttonRef}
          type="button"
          layout="toolbar"
          aria-label={t(locale, "waves.header.ownerOptionsOpenLabel")}
          id="options-menu-0-button"
          aria-expanded={isOptionsOpen}
          aria-controls={panel.isInSheet ? panel.contentId : undefined}
          aria-haspopup={panel.isInSheet ? undefined : popupRole}
          onClick={(e) => {
            e.stopPropagation();
            setOptionsOpen(!isOptionsOpen);
          }}
        >
          <span className="tw-sr-only">
            {t(locale, "waves.header.ownerOptionsOpenLabel")}
          </span>

          <EllipsisVerticalIcon
            className="tw-size-5 tw-flex-shrink-0"
            aria-hidden="true"
          />
        </IconButton>
        {optionsSurface}
      </div>
    </>
  );
}
