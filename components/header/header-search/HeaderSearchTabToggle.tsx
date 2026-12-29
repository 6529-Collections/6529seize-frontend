import React from "react";
import { ExclamationCircleIcon } from "@heroicons/react/24/outline";
import { formatInteger } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { CATEGORY } from "./header-search-modal/constants";

interface HeaderSearchTabOption {
  readonly key: CATEGORY;
  readonly label: string;
  readonly hasIndicator?: boolean | undefined;
  readonly panelId: string;
  readonly count?: number | undefined;
  readonly isLoading?: boolean | undefined;
  readonly hasError?: boolean | undefined;
}

interface HeaderSearchTabToggleProps {
  readonly locale: MessageLocale;
  readonly options: readonly HeaderSearchTabOption[];
  readonly activeKey: CATEGORY;
  readonly onSelect: (key: CATEGORY) => void;
  readonly fullWidth?: boolean | undefined;
  readonly orientation?: "horizontal" | "vertical" | undefined;
}

export const HeaderSearchTabToggle: React.FC<HeaderSearchTabToggleProps> = ({
  locale,
  options,
  activeKey,
  onSelect,
  fullWidth = false,
  orientation = "horizontal",
}) => {
  const isVertical = orientation === "vertical";
  const tabListId = React.useId();
  const activeTabRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    const tab = activeTabRef.current;
    if (!isVertical && tab !== null && tab.getClientRects().length > 0) {
      tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [activeKey, isVertical, options]);
  const baseClasses = "tw-flex tw-min-w-0";
  const directionClasses = isVertical
    ? "tw-flex-col tw-gap-y-1"
    : "tw-gap-1 tw-overflow-x-auto tw-scrollbar-none";
  const activeLabelClasses = isVertical
    ? "tw-font-semibold"
    : "tw-font-semibold tw-underline tw-underline-offset-4";
  let widthClasses;
  if (isVertical) {
    widthClasses = "";
  } else if (fullWidth) {
    widthClasses = "tw-w-full";
  } else {
    widthClasses = "tw-w-auto";
  }
  const containerClasses =
    `${baseClasses} ${directionClasses} ${widthClasses}`.trim();

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    const previousKey = isVertical ? "ArrowUp" : "ArrowLeft";
    const nextKey = isVertical ? "ArrowDown" : "ArrowRight";
    let nextIndex: number | null = null;

    if (event.key === previousKey) {
      nextIndex = index === 0 ? options.length - 1 : index - 1;
    } else if (event.key === nextKey) {
      nextIndex = index === options.length - 1 ? 0 : index + 1;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const tabList = event.currentTarget.parentElement;
    const nextOption = options[nextIndex];
    if (!nextOption) return;
    onSelect(nextOption.key);
    globalThis.requestAnimationFrame(() => {
      const tabButtons = tabList?.querySelectorAll<HTMLElement>('[role="tab"]');
      Array.from(tabButtons ?? [])
        .find((button) => button.dataset["tabKey"] === nextOption.key)
        ?.focus();
    });
  };

  return (
    <div
      className={containerClasses}
      role="tablist"
      aria-label={t(locale, "headerSearch.scopeLabel")}
      aria-orientation={orientation}
    >
      {options.map((option, index) => {
        const descriptionId = `${tabListId}-${option.key}-state`;
        let description: string | undefined;
        let metadata: React.ReactNode = null;
        if (option.isLoading) {
          description =
            option.key === CATEGORY.ALL
              ? t(locale, "headerSearch.loading")
              : t(locale, "headerSearch.category.loading", {
                  category: option.label,
                });
          metadata = (
            <span
              className="tw-size-3 tw-shrink-0 tw-rounded-full tw-border tw-border-solid tw-border-iron-500 tw-border-t-primary-300 motion-safe:tw-animate-spin"
              aria-hidden="true"
            />
          );
        } else if (option.hasError) {
          description = t(locale, "headerSearch.category.error");
          metadata = (
            <ExclamationCircleIcon
              className="tw-size-4 tw-shrink-0 tw-text-error"
              aria-hidden="true"
            />
          );
        } else if (typeof option.count === "number") {
          metadata = (
            <span
              className={`tw-min-w-5 tw-rounded-full tw-px-1.5 tw-py-0.5 tw-text-center tw-text-[10px] tw-leading-4 ${
                activeKey === option.key
                  ? "tw-bg-primary-400/20 tw-text-iron-50"
                  : "tw-bg-iron-800 tw-text-iron-400"
              }`}
            >
              {formatInteger(locale, option.count)}
            </span>
          );
        }

        return (
          <button
            key={option.key}
            ref={activeKey === option.key ? activeTabRef : undefined}
            type="button"
            onClick={() => onSelect(option.key)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            role="tab"
            aria-selected={activeKey === option.key}
            aria-controls={option.panelId}
            aria-describedby={description ? descriptionId : undefined}
            data-tab-key={option.key}
            tabIndex={activeKey === option.key ? 0 : -1}
            className={`tw-relative tw-inline-flex tw-min-h-10 tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-text-sm tw-font-medium tw-transition-colors tw-duration-150 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none ${
              isVertical
                ? "tw-w-full tw-justify-between tw-break-words tw-px-3 tw-py-2 tw-text-left"
                : "tw-flex-none tw-justify-center tw-whitespace-nowrap tw-px-3 tw-py-2"
            } ${
              activeKey === option.key
                ? "tw-border-primary-400 tw-bg-primary-500/15 tw-text-iron-50"
                : "tw-border-transparent tw-bg-transparent tw-text-iron-300 hover:tw-border-iron-700 hover:tw-bg-iron-900 hover:tw-text-white"
            }`}
          >
            <span
              className={
                activeKey === option.key ? activeLabelClasses : undefined
              }
            >
              {option.label}
            </span>
            {metadata}
            {description && (
              <span id={descriptionId} hidden>
                {description}
              </span>
            )}
            {option.hasIndicator && (
              <span className="tw-absolute -tw-right-1 tw-top-1 tw-size-2 tw-rounded-full tw-bg-red" />
            )}
          </button>
        );
      })}
    </div>
  );
};
