import {
  useNetworkWavePicker,
  isNetworkWaveGroup,
  holderIssue,
  ownershipRules,
  matchesNetworkGroup,
} from "./networkWaveGroups";
import {
  type Dispatch,
  useCallback,
  useId,
  useState,
  type KeyboardEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useClickAway, useDebounce, useKeyPressEvent } from "react-use";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { GroupsRequestParams } from "@/entities/IGroup";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { ApiGroupFull } from "@/generated/models/ApiGroupFull";
import type { Mutable, NonNullableNotRequired } from "@/helpers/Types";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import { commonApiFetch } from "@/services/api/common-api";

const MAX_RESULTS = 7;
const DEBOUNCE_MS = 200;

type CreateWaveGroupSearchParams = {
  readonly defaultLabel: string;
  readonly disabled: boolean;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly selectedGroup: ApiGroupDetails | null;
  readonly allowClear: boolean;
  readonly onSelect: (group: ApiGroupDetails | null) => void;
  readonly wrapperRef: RefObject<HTMLDivElement | null>;
};

type CreateWaveGroupSearchState = {
  readonly selectedGroupKey: string | null;
  readonly inputValue: string;
  readonly searchCriteria: string;
  readonly activeIndex: number;
};

function getSelectedGroupKey(group: ApiGroupDetails | null): string | null {
  if (!group) {
    return null;
  }

  return JSON.stringify([group.id, group.name]);
}

function createSearchState({
  selectedGroupKey,
  selectedGroupName,
}: {
  readonly selectedGroupKey: string | null;
  readonly selectedGroupName: string;
}): CreateWaveGroupSearchState {
  return {
    selectedGroupKey,
    inputValue: selectedGroupName,
    searchCriteria: selectedGroupName,
    activeIndex: -1,
  };
}

function getEffectiveSearchState({
  searchState,
  selectedGroupKey,
  selectedGroupName,
}: {
  readonly searchState: CreateWaveGroupSearchState;
  readonly selectedGroupKey: string | null;
  readonly selectedGroupName: string;
}): CreateWaveGroupSearchState {
  if (searchState.selectedGroupKey === selectedGroupKey) {
    return searchState;
  }

  return createSearchState({ selectedGroupKey, selectedGroupName });
}

function useCreateWaveGroupSuggestions({
  debouncedValue,
  disabled,
  isOpen,
}: {
  readonly debouncedValue: string;
  readonly disabled: boolean;
  readonly isOpen: boolean;
}) {
  const savedOnly = useNetworkWavePicker();
  const { data, isFetching, isError } = useQuery<ApiGroupFull[]>({
    queryKey: [QueryKey.GROUPS, { group_name: debouncedValue || null }],
    queryFn: async () => {
      const params: Mutable<NonNullableNotRequired<GroupsRequestParams>> = {};
      if (debouncedValue) {
        params.group_name = debouncedValue;
      }

      return await commonApiFetch<
        ApiGroupFull[],
        NonNullableNotRequired<GroupsRequestParams>
      >({
        endpoint: "groups",
        params,
      });
    },
    enabled: isOpen && !disabled,
    ...(savedOnly ? {} : { placeholderData: keepPreviousData }),
  });

  const unavailable = savedOnly && isOpen && isError;
  const groups = unavailable ? [] : (data ?? []);
  const skipped =
    savedOnly && isOpen && !isFetching && debouncedValue
      ? groups.find(
          (group) =>
            matchesNetworkGroup(group) && Boolean(ownershipRules(group)?.length)
        )
      : undefined;
  const holderReason = skipped ? holderIssue(skipped) : null;
  return {
    isFetching,
    skippedReason: unavailable
      ? "waves.create.groups.searchFailed"
      : holderReason,
    suggestions: (savedOnly ? groups.filter(isNetworkWaveGroup) : groups).slice(
      0,
      MAX_RESULTS
    ),
  } as const;
}

function useCreateWaveGroupKeyboardNavigation({
  activeIndex,
  closeSearch,
  isOpen,
  onOptionSelect,
  setActiveIndex,
  setIsOpen,
  suggestions,
}: {
  readonly activeIndex: number;
  readonly closeSearch: () => void;
  readonly isOpen: boolean;
  readonly onOptionSelect: (group: ApiGroupDetails) => void;
  readonly setActiveIndex: Dispatch<SetStateAction<number>>;
  readonly setIsOpen: Dispatch<SetStateAction<boolean>>;
  readonly suggestions: readonly ApiGroupDetails[];
}) {
  return useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (!isOpen) {
        if (event.key === "ArrowDown") {
          setIsOpen(true);
          setActiveIndex(0);
          event.preventDefault();
        }
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => {
          const nextIndex = prev + 1;
          if (nextIndex >= suggestions.length) {
            return suggestions.length ? 0 : -1;
          }
          return nextIndex;
        });
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prev) => {
          if (suggestions.length === 0) {
            return -1;
          }
          if (prev <= 0) {
            return suggestions.length - 1;
          }
          return prev - 1;
        });
      } else if (event.key === "Enter") {
        if (activeIndex >= 0 && activeIndex < suggestions.length) {
          event.preventDefault();
          onOptionSelect(suggestions[activeIndex]!);
        }
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeSearch();
      }
    },
    [
      activeIndex,
      closeSearch,
      isOpen,
      onOptionSelect,
      setActiveIndex,
      setIsOpen,
      suggestions,
    ]
  );
}

function useCreateWaveGroupSearchState({
  selectedGroupKey,
  selectedGroupName,
}: {
  readonly selectedGroupKey: string | null;
  readonly selectedGroupName: string;
}) {
  const [searchState, setSearchState] = useState<CreateWaveGroupSearchState>(
    () => createSearchState({ selectedGroupKey, selectedGroupName })
  );
  const [debouncedValue, setDebouncedValue] =
    useState<string>(selectedGroupName);
  const effectiveSearchState = getEffectiveSearchState({
    searchState,
    selectedGroupKey,
    selectedGroupName,
  });
  const { activeIndex, inputValue, searchCriteria } = effectiveSearchState;

  const updateSearchState = useCallback(
    (
      getNextState: (
        current: CreateWaveGroupSearchState
      ) => CreateWaveGroupSearchState
    ) => {
      setSearchState((current) => {
        const effectiveCurrent = getEffectiveSearchState({
          searchState: current,
          selectedGroupKey,
          selectedGroupName,
        });

        return getNextState(effectiveCurrent);
      });
    },
    [selectedGroupKey, selectedGroupName]
  );

  const setActiveIndex = useCallback<Dispatch<SetStateAction<number>>>(
    (nextActiveIndex) => {
      updateSearchState((current) => ({
        ...current,
        activeIndex:
          typeof nextActiveIndex === "function"
            ? nextActiveIndex(current.activeIndex)
            : nextActiveIndex,
      }));
    },
    [updateSearchState]
  );

  useDebounce(
    () => {
      setDebouncedValue(searchCriteria.trim());
    },
    DEBOUNCE_MS,
    [searchCriteria]
  );

  return {
    activeIndex,
    debouncedValue,
    inputValue,
    searchCriteria,
    setActiveIndex,
    setSearchState,
  };
}

export function useCreateWaveGroupSearch({
  defaultLabel,
  disabled,
  inputRef,
  selectedGroup,
  allowClear,
  onSelect,
  wrapperRef,
}: CreateWaveGroupSearchParams) {
  const locale = useBrowserLocale();
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const listboxId = `${baseId}-listbox`;
  const selectedGroupKey = getSelectedGroupKey(selectedGroup);
  const selectedGroupName = selectedGroup?.name ?? "";
  const [isOpen, setIsOpen] = useState(false);
  const {
    activeIndex,
    debouncedValue,
    inputValue,
    searchCriteria,
    setActiveIndex,
    setSearchState,
  } = useCreateWaveGroupSearchState({
    selectedGroupKey,
    selectedGroupName,
  });

  const { isFetching, suggestions, skippedReason } =
    useCreateWaveGroupSuggestions({
      debouncedValue,
      disabled,
      isOpen,
    });

  const closeSearch = useCallback(() => {
    setIsOpen(false);
    setActiveIndex(-1);
  }, [setActiveIndex]);

  const dismissSearch = useCallback(() => {
    setIsOpen(false);
    setSearchState(
      createSearchState({
        selectedGroupKey,
        selectedGroupName,
      })
    );
  }, [selectedGroupKey, selectedGroupName, setSearchState]);

  const clearSelection = useCallback(() => {
    if (!allowClear || disabled) {
      return;
    }

    setSearchState({
      selectedGroupKey: null,
      inputValue: "",
      searchCriteria: "",
      activeIndex: -1,
    });
    onSelect(null);
    setIsOpen(true);
    inputRef.current?.focus();
  }, [allowClear, disabled, inputRef, onSelect, setSearchState]);

  useClickAway(wrapperRef, () => {
    if (!isOpen) {
      return;
    }
    dismissSearch();
  });

  useKeyPressEvent("Escape", () => {
    if (!isOpen) {
      return;
    }
    dismissSearch();
  });

  const onInputFocus = () => {
    if (disabled) {
      return;
    }
    setIsOpen(true);
    setActiveIndex(-1);
  };

  const handleInputChange = (value: string) => {
    setSearchState({
      selectedGroupKey,
      inputValue: value,
      searchCriteria: value,
      activeIndex: -1,
    });
    setIsOpen(true);
  };

  const onOptionSelect = useCallback(
    (group: ApiGroupDetails) => {
      setSearchState({
        selectedGroupKey,
        inputValue: group.name,
        searchCriteria: group.name,
        activeIndex: -1,
      });
      onSelect(group);
      closeSearch();
      inputRef.current?.focus();
    },
    [closeSearch, inputRef, onSelect, selectedGroupKey, setSearchState]
  );

  const handleKeyDown = useCreateWaveGroupKeyboardNavigation({
    activeIndex,
    closeSearch: dismissSearch,
    isOpen,
    onOptionSelect,
    setActiveIndex,
    setIsOpen,
    suggestions,
  });

  const hasValue = inputValue.trim().length > 0;
  const helperText = selectedGroup
    ? t(locale, "waves.create.groups.currentGroupWithName", {
        name: selectedGroup.name,
      })
    : defaultLabel;
  const showClearButton =
    allowClear && (hasValue || !!selectedGroup) && !disabled;
  const showNoResults = !isFetching && isOpen && suggestions.length === 0;
  const activeOptionId =
    activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined;

  return {
    activeIndex,
    activeOptionId,
    clearSelection,
    handleInputChange,
    handleKeyDown,
    hasValue,
    helperText,
    skippedReason: skippedReason ? t(locale, skippedReason) : null,
    inputId,
    inputValue,
    isFetching,
    isOpen,
    listboxId,
    onInputFocus,
    onOptionSelect,
    searchCriteria,
    setActiveIndex,
    showClearButton,
    showNoResults,
    suggestions,
  };
}
