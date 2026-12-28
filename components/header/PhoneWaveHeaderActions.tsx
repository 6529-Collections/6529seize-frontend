"use client";

import { useId, useState } from "react";
import {
  ClockIcon,
  InformationCircleIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import {
  getMemesSubmissionDeadlineMessage,
  getMemesSubmissionUrgency,
  MEMES_SUBMISSION_CLOCK_CLASSES,
} from "@/components/brain/my-stream/waveDropAction.helpers";
import CompactWaveActions, {
  COMPACT_WAVE_ACTION_CLASSES,
} from "@/components/brain/my-stream/tabs/CompactWaveActions";
import MainStageNominationPopover from "@/components/brain/my-stream/tabs/MainStageNominationPopover";
import { useWaveCreateMenuActions } from "@/components/brain/my-stream/tabs/MyStreamWaveCreateActionsMenu";
import type { CompactMenuItem } from "@/components/compact-menu";
import { useDisplayTimeZoneMenuItem } from "@/components/display-time-zone/DisplayTimeZoneSwitch";
import WaveSubmissionHelpDialog from "@/components/waves/header/WaveSubmissionHelpDialog";
import Button from "@/components/utils/button/Button";
import { COMPACT_ACTION_TOUCH_TARGET_CLASS } from "@/components/utils/button/compactActionButtonStyles";
import WaveHeaderRestrictionButton, {
  WAVE_HEADER_RESTRICTION_SURFACE_CLASS,
} from "@/components/waves/header/WaveHeaderRestrictionButton";
import type { HeaderWaveDropAction } from "@/contexts/HeaderContext";
import { useWaveInformation } from "@/contexts/WaveInformationContext";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useCountdownState } from "@/hooks/useCountdown";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import "@/i18n/namespaces/waves-right-panel";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import HeaderSearchButton from "./header-search/HeaderSearchButton";
import { getBoostedDropsDisplayPreferenceMenuItems } from "@/components/waves/boosted-drops/BoostedDropsDisplayPreference";
import { useBoostedDropsDisplayPreference } from "@/hooks/useBoostedDropsDisplayPreference";

const HEADER_RESTRICTION_BUTTON_CLASS = `${COMPACT_ACTION_TOUCH_TARGET_CLASS} ${WAVE_HEADER_RESTRICTION_SURFACE_CLASS} tw-size-9 tw-min-w-9`;
const PHONE_HEADER_BUTTON_CLASS = `${COMPACT_ACTION_TOUCH_TARGET_CLASS} tw-h-8 tw-max-w-[10rem] tw-px-1.5 tw-text-xs !tw-gap-x-1 @[24rem]/phone-wave-actions:tw-pl-3 @[24rem]/phone-wave-actions:tw-pr-3.5`;
const PHONE_HEADER_ICON_CLASS =
  "tw-hidden tw-size-4 tw-flex-shrink-0 @[24rem]/phone-wave-actions:tw-block";

function CompactHeaderSubmitButton({
  action,
}: {
  readonly action: HeaderWaveDropAction;
}) {
  const locale = useBrowserLocale();
  const deadlineDescriptionId = useId();
  const endTime = action.submissionEndTime ?? null;
  const { now } = useCountdownState(endTime);
  const zone = useDisplayTimeZone();
  const urgency = getMemesSubmissionUrgency(endTime, now);
  const deadlineMessage =
    urgency && endTime !== null
      ? getMemesSubmissionDeadlineMessage(urgency, endTime, zone, locale)
      : undefined;
  return (
    <Button
      onClick={action.onOpen}
      variant="primary"
      size={null}
      title={deadlineMessage ?? action.label}
      aria-describedby={deadlineMessage ? deadlineDescriptionId : undefined}
      aria-label={action.compactLabel}
      className={PHONE_HEADER_BUTTON_CLASS}
    >
      {urgency ? (
        <ClockIcon
          aria-hidden="true"
          className={`${PHONE_HEADER_ICON_CLASS} ${MEMES_SUBMISSION_CLOCK_CLASSES[urgency]}`}
        />
      ) : (
        <PlusIcon aria-hidden="true" className={PHONE_HEADER_ICON_CLASS} />
      )}
      <span className="tw-truncate">{action.compactLabel}</span>
      {deadlineMessage && (
        <span id={deadlineDescriptionId} className="tw-sr-only">
          {deadlineMessage}
        </span>
      )}
    </Button>
  );
}

/** Keep an unavailable drop action interactive so its restriction is readable. */
export const HeaderDropActionButton = ({
  action,
  inMenu = false,
  compactSubmit = false,
}: {
  readonly action: HeaderWaveDropAction | null;
  readonly inMenu?: boolean | undefined;
  readonly compactSubmit?: boolean | undefined;
}) => {
  if (!action) {
    return null;
  }

  if (compactSubmit && action.canOpen) {
    return <CompactHeaderSubmitButton action={action} />;
  }

  if (action.canOpen) {
    return (
      <Button
        onClick={action.onOpen}
        size={null}
        title={action.restrictionMessage ?? action.label}
        aria-label={action.label}
        className="tw-size-9 tw-min-w-9 tw-p-0"
      >
        <PlusIcon className="tw-size-5 tw-flex-shrink-0" />
        <span className="tw-sr-only">{action.compactLabel}</span>
      </Button>
    );
  }

  if (action.restrictionKind === "memes-nomination") {
    return (
      <MainStageNominationPopover>
        <button
          type="button"
          aria-label={action.label}
          aria-haspopup="dialog"
          className={`tw-flex tw-cursor-pointer tw-items-center tw-justify-center tw-transition tw-duration-150 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 ${COMPACT_ACTION_TOUCH_TARGET_CLASS} tw-size-9 tw-min-w-9 tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-300 desktop-hover:hover:tw-text-white`}
        >
          <LockClosedIcon className="tw-size-4 tw-flex-shrink-0" />
          <span className="tw-sr-only">{action.compactLabel}</span>
        </button>
      </MainStageNominationPopover>
    );
  }

  const buttonClass = inMenu
    ? `${COMPACT_WAVE_ACTION_CLASSES} !tw-justify-start tw-text-iron-300`
    : HEADER_RESTRICTION_BUTTON_CLASS;

  return (
    <WaveHeaderRestrictionButton
      label={action.label}
      reason={action.restrictionMessage ?? action.label}
      accessWave={action.accessWave}
      onViewRules={action.onViewRules}
      className={buttonClass}
    >
      <LockClosedIcon className="tw-size-4 tw-flex-shrink-0" />
      {inMenu ? (
        <span>{action.label}</span>
      ) : (
        <span className="tw-sr-only">{action.compactLabel}</span>
      )}
    </WaveHeaderRestrictionButton>
  );
};

export default function PhoneWaveHeaderActions({
  wave,
  dropAction,
  items,
  showBoostedDropsOptions,
  showActions = true,
}: {
  readonly wave: ApiWave;
  readonly dropAction: HeaderWaveDropAction | null;
  readonly items: readonly CompactMenuItem[];
  readonly showBoostedDropsOptions: boolean;
  readonly showActions?: boolean;
}) {
  const information = useWaveInformation();
  const locale = useBrowserLocale();
  const timeZone = useDisplayTimeZoneMenuItem({ checkable: true });
  const [isSubmissionHelpOpen, setIsSubmissionHelpOpen] = useState(false);
  const [boostedPreference, setBoostedPreference] =
    useBoostedDropsDisplayPreference();
  const boostedItems = showBoostedDropsOptions
    ? getBoostedDropsDisplayPreferenceMenuItems({
        locale,
        preference: boostedPreference,
        setPreference: setBoostedPreference,
      })
    : [];
  const { items: createItems, dialogs } = useWaveCreateMenuActions({
    wave,
    mobile: true,
    includeCuration: false,
  });
  const waveDetails: CompactMenuItem = {
    id: "wave-details",
    label: t(locale, "waves.sidebar.rightPanel.controls.openDetails"),
    icon: <InformationCircleIcon className="tw-size-4" aria-hidden="true" />,
    onSelect: () => information?.open(wave.id),
    deferUntilClosed: true,
  };
  const submitActions: CompactMenuItem[] = dropAction
    ? [
        {
          id: dropAction.canOpen ? "submit-work" : "submission-help",
          label: dropAction.canOpen
            ? dropAction.label
            : t(locale, "waves.dropEligibility.howToSubmit"),
          icon: !dropAction.canOpen ? (
            <LockClosedIcon className="tw-size-4" aria-hidden="true" />
          ) : (
            <PlusIcon className="tw-size-4" aria-hidden="true" />
          ),
          onSelect: dropAction.canOpen
            ? dropAction.onOpen
            : () => setIsSubmissionHelpOpen(true),
          deferUntilClosed: true,
        },
      ]
    : [];

  return (
    <>
      {showActions && (
        <HeaderSearchButton
          wave={wave}
          renderTrigger={({ open }) => (
            <CompactWaveActions
              phone
              items={[
                waveDetails,
                {
                  id: "search-messages",
                  label: t(locale, "waves.drops.searchModal.title"),
                  icon: (
                    <MagnifyingGlassIcon
                      className="tw-size-4"
                      aria-hidden="true"
                    />
                  ),
                  onSelect: open,
                  deferUntilClosed: true,
                },
                ...submitActions,
                timeZone,
                ...items,
                ...boostedItems,
                ...createItems,
              ]}
            />
          )}
        />
      )}
      {dialogs}
      {isSubmissionHelpOpen && dropAction && (
        <WaveSubmissionHelpDialog
          action={dropAction}
          onClose={() => setIsSubmissionHelpOpen(false)}
        />
      )}
    </>
  );
}
