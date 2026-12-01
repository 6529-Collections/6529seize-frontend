"use client";

import React, { useState } from "react";
import type { CompactMenuItem } from "@/components/compact-menu";
import { LockClosedIcon } from "@heroicons/react/24/outline";
import { HeaderDropActionButton } from "@/components/header/PhoneWaveHeaderActions";
import WaveSubmissionHelpDialog from "@/components/waves/header/WaveSubmissionHelpDialog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { t } from "@/i18n/messages";
import { getMemesSubmissionHelp } from "./memesSubmissionHelp";
import { useWave, SubmissionStatus } from "@/hooks/useWave";
import { createBreakpoint } from "react-use";
import { useContentTab } from "@/components/brain/ContentTabContext";
import MemesArtSubmissionModal from "@/components/waves/memes/LazyMemesArtSubmissionModal";
import type { ApiWave } from "@/generated/models/ApiWave";
import MyStreamWaveDesktopTabs from "../MyStreamWaveDesktopTabs";
import MyStreamWaveCreateActionsMenu, {
  useWaveCreateMenuActions,
} from "./MyStreamWaveCreateActionsMenu";
import MyStreamWaveTabsHeader, {
  type MyStreamWaveTabsHeaderActionContext,
} from "./MyStreamWaveTabsHeader";
import MyStreamWaveTabsMemeSubmit from "./MyStreamWaveTabsMemeSubmit";
import { getMemesHeaderDropActionState } from "../waveDropAction.helpers";

const useBreakpoint = createBreakpoint({ LG: 1024, MD: 768, S: 0 });

interface MyStreamWaveTabsMemeProps {
  readonly wave: ApiWave;
  readonly activeCurationId: string | null;
  readonly onSelectCuration: (curationId: string | null) => void;
}

const MyStreamWaveTabsMeme: React.FC<MyStreamWaveTabsMemeProps> = ({
  wave,
  activeCurationId,
  onSelectCuration,
}) => {
  const { activeContentTab, setActiveContentTab } = useContentTab();
  const { items: createItems, dialogs: createDialogs } =
    useWaveCreateMenuActions({
      wave,
      onCreated: onSelectCuration,
      mobile: true,
      includeCuration: false,
    });
  const [isMemesModalOpen, setIsMemesModalOpen] = useState(false);
  const [isSubmissionHelpOpen, setIsSubmissionHelpOpen] = useState(false);
  const { participation } = useWave(wave);
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const submissionHelp = isSubmissionHelpOpen
    ? getMemesSubmissionHelp(participation, zone, locale)
    : null;
  if (isSubmissionHelpOpen && !submissionHelp) setIsSubmissionHelpOpen(false);
  const hasSubmissionHelp =
    participation.status === SubmissionStatus.ACTIVE &&
    participation.isEligible === false;
  const breakpoint = useBreakpoint();
  const isCompact = breakpoint === "S";
  const showExternalCreateCurationAction = breakpoint === "LG";
  const showBackButton = breakpoint !== "LG";
  const headerActionsTooltipId = `my-stream-wave-meme-header-actions-${wave.id}`;

  const handleMemesSubmit = () => {
    setIsMemesModalOpen(true);
  };

  const phoneSubmitAction =
    participation.canSubmitNow
      ? {
          ...getMemesHeaderDropActionState({
            participationState: participation,
            isApprovalVotingControlsLocked: false,
            zone,
          }),
          waveId: wave.id,
          submissionEndTime: participation.endTime,
          onOpen: handleMemesSubmit,
        }
      : null;

  const renderHeaderTrailingActions = ({
    isCondensed,
    isNarrow,
    selectPhoneAction,
  }: MyStreamWaveTabsHeaderActionContext) =>
    isNarrow && hasSubmissionHelp ? null : (
      <MyStreamWaveTabsMemeSubmit
        handleMemesSubmit={
          selectPhoneAction
            ? () => selectPhoneAction(handleMemesSubmit)
            : handleMemesSubmit
        }
        wave={wave}
        iconOnly={isCondensed}
        phoneMenu={selectPhoneAction !== undefined}
        onShowSubmissionHelp={
          selectPhoneAction
            ? () => selectPhoneAction(() => setIsSubmissionHelpOpen(true))
            : undefined
        }
      />
    );

  const renderHeaderOverflowMenuItems = ({
    isNarrow,
    isPhoneWave,
  }: MyStreamWaveTabsHeaderActionContext): CompactMenuItem[] => [
    ...(isNarrow && hasSubmissionHelp
      ? [
          {
            id: "submission-help",
            label: t(locale, "waves.dropEligibility.howToSubmit"),
            icon: <LockClosedIcon className="tw-size-4" />,
            onSelect: () => setIsSubmissionHelpOpen(true),
            deferUntilClosed: true,
          },
        ]
      : []),
    ...(isPhoneWave ? createItems : []),
  ];

  return (
    <>
      <div className="tw-flex tw-w-full tw-flex-col tw-bg-iron-950 tw-@container/phone-wave-actions">
        <MyStreamWaveTabsHeader
          wave={wave}
          activeContentTab={activeContentTab}
          isCompact={isCompact}
          showBackButton={showBackButton}
          headerActionsTooltipId={headerActionsTooltipId}
          headerClassName="tw-flex tw-items-center tw-justify-between tw-gap-x-2 tw-overflow-x-hidden tw-px-2 tw-py-3 md:tw-py-2.5 sm:tw-gap-x-4 sm:tw-px-4"
          actionsClassName="tw-flex tw-flex-shrink-0 tw-self-start tw-items-center tw-gap-x-2 tw-pt-0.5 md:tw-shrink-0"
          phoneActionBesideJoin={
            phoneSubmitAction && (
              <HeaderDropActionButton
                compactSubmit
                action={phoneSubmitAction}
              />
            )
          }
          renderTrailingActions={renderHeaderTrailingActions}
          renderOverflowMenuItems={renderHeaderOverflowMenuItems}
        />
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/[0.06]">
          <div className="tw-min-w-0 tw-flex-1">
            <MyStreamWaveDesktopTabs
              activeTab={activeContentTab}
              wave={wave}
              setActiveTab={setActiveContentTab}
              activeCurationId={activeCurationId}
              onSelectCuration={onSelectCuration}
              showCreateActionsMenu={!showExternalCreateCurationAction}
            />
          </div>
          {showExternalCreateCurationAction && (
            <div className="tw-flex tw-flex-shrink-0 tw-items-center tw-pr-2 sm:tw-pr-4">
              <MyStreamWaveCreateActionsMenu
                wave={wave}
                onCreated={onSelectCuration}
              />
            </div>
          )}
        </div>
      </div>
      {createDialogs}
      <MemesArtSubmissionModal
        isOpen={isMemesModalOpen}
        wave={wave}
        onClose={() => setIsMemesModalOpen(false)}
      />
      {submissionHelp && (
        <WaveSubmissionHelpDialog
          action={submissionHelp}
          onClose={() => setIsSubmissionHelpOpen(false)}
        />
      )}
    </>
  );
};

export default MyStreamWaveTabsMeme;
