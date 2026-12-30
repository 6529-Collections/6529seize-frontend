import "@/i18n/namespaces/wave-creation-settings";
import {
  DROPDOWN_CHECKMARK_CLASSES,
  getDropdownOptionStateClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { CheckIcon } from "@heroicons/react/24/outline";
import { AnimatePresence, LazyMotion, domAnimation, m } from "framer-motion";
import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { isChainGroupNamePending } from "@/lib/waves-move/chainGroupName";

export type CreateWaveGroupSearchResultsLayout = "popover" | "inline";

type HighlightedTextPart = {
  readonly isMatch: boolean;
  readonly startIndex: number;
  readonly value: string;
};

function getHighlightedTextParts(
  text: string,
  query: string
): readonly HighlightedTextPart[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [{ isMatch: false, startIndex: 0, value: text }];
  }

  const parts: HighlightedTextPart[] = [];
  const lowerQuery = trimmed.toLowerCase();
  let partStartIndex = 0;
  let searchIndex = 0;

  while (searchIndex <= text.length - trimmed.length) {
    const candidate = text.slice(searchIndex, searchIndex + trimmed.length);
    if (candidate.toLowerCase() !== lowerQuery) {
      searchIndex += 1;
      continue;
    }

    if (partStartIndex < searchIndex) {
      parts.push({
        isMatch: false,
        startIndex: partStartIndex,
        value: text.slice(partStartIndex, searchIndex),
      });
    }
    parts.push({ isMatch: true, startIndex: searchIndex, value: candidate });

    searchIndex += trimmed.length;
    partStartIndex = searchIndex;
  }

  if (partStartIndex < text.length) {
    parts.push({
      isMatch: false,
      startIndex: partStartIndex,
      value: text.slice(partStartIndex),
    });
  }

  return parts.length
    ? parts
    : [{ isMatch: false, startIndex: 0, value: text }];
}

function HighlightedText({
  text,
  query,
}: {
  readonly text: string;
  readonly query: string;
}) {
  const trimmed = query.trim();
  if (!trimmed) {
    return <>{text}</>;
  }

  const parts = getHighlightedTextParts(text, trimmed);

  return (
    <>
      {parts.map((part) => (
        <span
          key={`${part.startIndex}-${part.value.length}-${
            part.isMatch ? "match" : "text"
          }`}
          className={part.isMatch ? "tw-text-primary-300" : "tw-text-inherit"}
        >
          {part.value}
        </span>
      ))}
    </>
  );
}

function CreateWaveGroupSearchResultOption({
  group,
  index,
  listboxId,
  searchCriteria,
  isActive,
  isSelected,
  onHover,
  onSelect,
}: {
  readonly group: ApiGroupDetails;
  readonly index: number;
  readonly listboxId: string;
  readonly searchCriteria: string;
  readonly isActive: boolean;
  readonly isSelected: boolean;
  readonly onHover: (index: number) => void;
  readonly onSelect: (group: ApiGroupDetails) => void;
}) {
  const locale = useBrowserLocale();
  const optionStateClasses = getDropdownOptionStateClasses(
    isActive || isSelected
  );

  return (
    <li
      id={`${listboxId}-option-${index}`}
      role="option"
      aria-selected={isSelected}
      className={`tw-relative tw-flex tw-w-full tw-select-none tw-items-center tw-justify-between tw-rounded-lg tw-px-2 tw-py-2 tw-text-sm tw-font-medium ${optionStateClasses} ${isActive ? "tw-ring-2 tw-ring-inset tw-ring-iron-500" : ""}`}
      onMouseEnter={() => onHover(index)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onSelect(group)}
    >
      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-y-1">
        <span className="tw-truncate tw-text-sm tw-font-semibold tw-text-iron-50">
          <HighlightedText text={group.name} query={searchCriteria} />
        </span>
        {isChainGroupNamePending(group) && (
          <span className="tw-text-xs tw-font-normal tw-text-iron-400">
            {t(locale, "wavesMove.groupNamePending")}
          </span>
        )}
        <span className="tw-truncate tw-text-xs tw-text-iron-400">
          <HighlightedText
            text={`@${group.created_by?.handle ?? "unknown"}`}
            query={searchCriteria}
          />
        </span>
      </div>
      {isSelected && (
        <CheckIcon
          aria-hidden="true"
          className={`tw-ml-2 tw-size-4 tw-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES}`}
        />
      )}
    </li>
  );
}

function CreateWaveGroupSearchResultsList({
  isFetching,
  suggestions,
  selectedGroupId,
  activeIndex,
  listboxId,
  searchCriteria,
  showNoResults,
  helperText,
  onActiveIndexChange,
  onOptionSelect,
}: {
  readonly isFetching: boolean;
  readonly suggestions: readonly ApiGroupDetails[];
  readonly selectedGroupId: string | null;
  readonly activeIndex: number;
  readonly listboxId: string;
  readonly searchCriteria: string;
  readonly showNoResults: boolean;
  readonly helperText: string;
  readonly onActiveIndexChange: (index: number) => void;
  readonly onOptionSelect: (group: ApiGroupDetails) => void;
}) {
  const locale = useBrowserLocale();
  if (isFetching) {
    return (
      <li
        role="option"
        aria-selected={false}
        aria-disabled="true"
        className="tw-flex tw-items-center tw-justify-center tw-py-4"
      >
        <div role="status" aria-live="polite">
          <span className="tw-sr-only">
            {t(locale, "waves.creationSettings.groups.loading")}
          </span>
          <CircleLoader size={CircleLoaderSize.SMALL} />
        </div>
      </li>
    );
  }

  if (suggestions.length > 0) {
    return (
      <>
        {suggestions.map((group, index) => (
          <CreateWaveGroupSearchResultOption
            key={group.id}
            group={group}
            index={index}
            listboxId={listboxId}
            searchCriteria={searchCriteria}
            isActive={index === activeIndex}
            isSelected={selectedGroupId === group.id}
            onHover={onActiveIndexChange}
            onSelect={onOptionSelect}
          />
        ))}
      </>
    );
  }

  return (
    <li
      role="option"
      aria-selected={false}
      aria-disabled="true"
      className="tw-relative tw-w-full tw-select-none tw-rounded-lg tw-px-4 tw-py-2 tw-text-sm tw-font-medium tw-text-white"
    >
      {showNoResults
        ? t(locale, "waveCreationSettings.noGroupsFound")
        : helperText}
    </li>
  );
}

export default function CreateWaveGroupSearchResults({
  isOpen,
  disabled,
  layout = "popover",
  listboxId,
  isFetching,
  suggestions,
  selectedGroup,
  activeIndex,
  searchCriteria,
  showNoResults,
  helperText,
  onActiveIndexChange,
  onOptionSelect,
}: {
  readonly isOpen: boolean;
  readonly disabled: boolean;
  readonly layout?: CreateWaveGroupSearchResultsLayout;
  readonly listboxId: string;
  readonly isFetching: boolean;
  readonly suggestions: readonly ApiGroupDetails[];
  readonly selectedGroup: ApiGroupDetails | null;
  readonly activeIndex: number;
  readonly searchCriteria: string;
  readonly showNoResults: boolean;
  readonly helperText: string;
  readonly onActiveIndexChange: (index: number) => void;
  readonly onOptionSelect: (group: ApiGroupDetails) => void;
}) {
  const wrapperClasses =
    layout === "inline"
      ? "tw-mt-1.5 tw-w-full tw-rounded-lg tw-bg-iron-900 tw-shadow-xl tw-ring-1 tw-ring-black tw-ring-opacity-5"
      : "tw-absolute tw-z-50 tw-mt-1.5 tw-w-full tw-rounded-lg tw-bg-iron-900 tw-shadow-xl tw-ring-1 tw-ring-black tw-ring-opacity-5";
  const panelClasses =
    layout === "inline"
      ? "tw-w-full tw-overflow-hidden tw-rounded-md tw-bg-iron-900 tw-shadow-2xl tw-ring-1 tw-ring-white/10"
      : "tw-absolute tw-w-full tw-overflow-hidden tw-rounded-md tw-bg-iron-900 tw-shadow-2xl tw-ring-1 tw-ring-white/10";

  return (
    <LazyMotion features={domAnimation}>
      <AnimatePresence mode="wait" initial={false}>
        {isOpen && !disabled && (
          <m.div
            className={wrapperClasses}
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2 }}
          >
            <div className={panelClasses}>
              <div className="tw-flow-root tw-max-h-64 tw-overflow-y-auto tw-overflow-x-hidden tw-py-1">
                <ul
                  id={listboxId}
                  role="listbox"
                  className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-y-1 tw-px-2"
                >
                  <CreateWaveGroupSearchResultsList
                    isFetching={isFetching}
                    suggestions={suggestions}
                    selectedGroupId={selectedGroup?.id ?? null}
                    activeIndex={activeIndex}
                    listboxId={listboxId}
                    searchCriteria={searchCriteria}
                    showNoResults={showNoResults}
                    helperText={helperText}
                    onActiveIndexChange={onActiveIndexChange}
                    onOptionSelect={onOptionSelect}
                  />
                </ul>
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>
  );
}
