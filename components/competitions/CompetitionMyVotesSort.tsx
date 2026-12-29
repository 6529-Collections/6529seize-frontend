"use client";

import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck } from "@fortawesome/free-solid-svg-icons";
import { CompactMenu } from "@/components/compact-menu";
import CompactMenuMobileBottomSheet from "@/components/compact-menu/CompactMenuMobileBottomSheet";
import { COMPACT_ACTION_BUTTON_CLASS } from "@/components/utils/button/compactActionButtonStyles";
import {
  getDropdownTriggerClasses,
  DROPDOWN_CHEVRON_CLASSES,
  DROPDOWN_CHECKMARK_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { ApiCompetitionMyVotesSort } from "@/generated/models/ApiCompetitionMyVotesSort";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

export function CompetitionMyVotesSort({
  sort,
  onChange,
  disabled,
}: {
  readonly sort: ApiCompetitionMyVotesSort;
  readonly onChange: (sort: ApiCompetitionMyVotesSort) => void;
  readonly disabled: boolean;
}) {
  const locale = useBrowserLocale();
  const { isCapacitor } = useCapacitor();
  const isMobileViewport = useIsMobileLayoutViewport();
  const labels = {
    [ApiCompetitionMyVotesSort.VoteAmount]: t(
      locale,
      "waves.myVotes.sort.voteAmount"
    ),
    [ApiCompetitionMyVotesSort.Leaderboard]: t(
      locale,
      "waves.myVotes.sort.leaderboard"
    ),
    [ApiCompetitionMyVotesSort.LastVoted]: t(
      locale,
      "waves.myVotes.sort.lastVoted"
    ),
  };

  const isMobile = isCapacitor || isMobileViewport;
  const title = t(locale, "waves.myVotes.sort");
  const ariaLabel = `${title}: ${labels[sort]}`;
  const triggerClassName = `${COMPACT_ACTION_BUTTON_CLASS} tw-max-w-full ${isMobile ? "tw-min-h-11" : ""}`;
  const trigger = (
    <span
      className={`${getDropdownTriggerClasses({ variant: "compact", border: "solid" })} tw-inline-flex tw-min-w-0 tw-max-w-full tw-items-center tw-gap-2 tw-whitespace-nowrap group-focus-visible:tw-outline group-focus-visible:tw-outline-2 group-focus-visible:tw-outline-offset-2 group-focus-visible:tw-outline-primary-400 desktop-hover:group-hover:tw-bg-iron-800`}
    >
      <span className="tw-truncate tw-text-meta">{labels[sort]}</span>
      <ChevronDownIcon
        aria-hidden="true"
        className={DROPDOWN_CHEVRON_CLASSES}
      />
    </span>
  );
  const items = Object.values(ApiCompetitionMyVotesSort).map((value) => ({
    id: value,
    className: isMobile ? "first:tw-mt-3" : undefined,
    active: value === sort,
    label: (
      <span className="tw-flex tw-items-center tw-justify-between tw-gap-x-2">
        <span>{labels[value]}</span>
        {value === sort && (
          <FontAwesomeIcon
            icon={faCheck}
            aria-hidden="true"
            className={`tw-h-3.5 tw-w-3.5 tw-flex-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES}`}
          />
        )}
      </span>
    ),
    onSelect: () => onChange(value),
  }));

  if (isMobile) {
    return (
      <CompactMenuMobileBottomSheet
        title={title}
        ariaLabel={ariaLabel}
        trigger={trigger}
        triggerClassName={triggerClassName}
        items={items}
        disabled={disabled}
      />
    );
  }

  return (
    <CompactMenu
      aria-label={ariaLabel}
      className="tw-min-w-0 tw-max-w-full"
      unstyledTrigger
      triggerClassName={triggerClassName}
      trigger={trigger}
      disabled={disabled}
      anchor="bottom start"
      menuClassName="tailwind-scope"
      menuWidthClassName="tw-w-56 tw-max-w-[calc(100vw-2rem)]"
      autoFocusItem={false}
      activeItemId={sort}
      items={items}
    />
  );
}
