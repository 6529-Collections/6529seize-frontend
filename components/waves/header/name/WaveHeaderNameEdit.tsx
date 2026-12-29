"use client";

import { createPortal } from "react-dom";
import type { MouseEvent } from "react";
import {
  useWaveInformationPanel,
  WAVE_NAME_EDIT_VIEW,
} from "@/components/brain/mobile/WaveInformationPanelContext";
import type { ApiWave } from "@/generated/models/ApiWave";
import PencilIcon, {
  PencilIconSize,
} from "@/components/utils/icons/PencilIcon";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import IconButton from "@/components/utils/button/IconButton";
import WaveHeaderNameEditModal from "./WaveHeaderNameEditModal";

export default function WaveHeaderNameEdit({
  wave,
  nameClassName,
}: {
  readonly wave: ApiWave;
  readonly nameClassName: string;
}) {
  const locale = useBrowserLocale();
  const editLabel = t(locale, "waves.header.nameEditLabel");
  const panel = useWaveInformationPanel(
    t(locale, "waves.header.nameEditTitle"),
    WAVE_NAME_EDIT_VIEW,
    "modal"
  );
  const triggerProps = {
    "aria-expanded": panel.isOpen,
    "aria-controls": panel.isInSheet ? panel.contentId : undefined,
    "aria-haspopup": panel.isInSheet ? undefined : ("dialog" as const),
    onClick: (event: MouseEvent<HTMLButtonElement>) =>
      panel.open(event.currentTarget),
  };
  const editor = (
    <WaveHeaderNameEditModal
      isOpen={panel.isOpen}
      wave={wave}
      onClose={panel.close}
      embedded={panel.isInSheet}
      phoneSheet={panel.isPhone && !panel.isInSheet}
    />
  );

  return (
    <>
      <h1 className="tw-m-0 tw-min-w-0 tw-flex-1">
        <button
          {...triggerProps}
          type="button"
          title={editLabel}
          className={`${nameClassName} tw-block tw-w-full tw-cursor-pointer tw-rounded tw-border-0 tw-bg-transparent tw-p-0 tw-text-left focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400`}
        >
          {wave.name}
        </button>
      </h1>
      <div className="tw-mt-[7px] tw-size-4 tw-shrink-0">
        {/* Keep the pencil reachable through hover, focus and touch alike. */}
        <IconButton
          {...triggerProps}
          type="button"
          layout="edit-wave-name"
          aria-label={editLabel}
        >
          <PencilIcon size={PencilIconSize.SMALL} />
        </IconButton>
      </div>
      {panel.isInSheet
        ? panel.isOpen &&
          panel.container &&
          createPortal(editor, panel.container)
        : editor}
    </>
  );
}
