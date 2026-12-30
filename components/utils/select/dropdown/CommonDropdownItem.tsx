"use client";

import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_SELECTED_OPTION_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import {
  cloneElement,
  isValidElement,
  useEffect,
  useState,
  type ReactNode,
  type KeyboardEventHandler,
  type MouseEvent,
} from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck } from "@fortawesome/free-solid-svg-icons";
import CommonTableSortIcon from "@/components/user/utils/icons/CommonTableSortIcon";
import type { CommonSelectItemProps } from "../CommonSelect";
import { SortDirection } from "@/entities/ISort";

export default function CommonDropdownItem<T, U = unknown>(
  props: Readonly<
    CommonSelectItemProps<T, U> & {
      readonly leadingIcon?: ReactNode;
      ariaCurrent?: boolean | undefined;
      onKeyDown?: KeyboardEventHandler<HTMLButtonElement> | undefined;
    }
  >
) {
  const { item, activeItem, setSelected, sortDirection, children, isMobile } =
    props;

  const [isActive, setIsActive] = useState<boolean>(item.value === activeItem);

  useEffect(() => {
    setIsActive(item.value === activeItem);
  }, [activeItem]);

  const [shouldRotate, setShouldRotate] = useState<boolean>(false);

  const onSelected = (event: MouseEvent<HTMLButtonElement>) => {
    props.onItemSelection?.(item.value, event.currentTarget, event.isTrusted);
    setSelected(item.value);
    setShouldRotate(false);
  };

  const getLabel = (): string => item.mobileLabel ?? item.label;

  const [label, setLabel] = useState<string>(getLabel());

  const onCopy = () => {
    setLabel("Copied!");
    setTimeout(() => {
      setLabel(getLabel());
    }, 1000);
  };

  return (
    <li className="tw-h-full" role="none">
      <button
        type="button"
        className={`${
          isMobile ? "tw-px-4 tw-py-3" : "tw-px-3 tw-py-2"
        } tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-2 tw-rounded-md tw-border-0 tw-text-left tw-text-sm tw-font-medium tw-transition tw-duration-200 tw-ease-out hover:tw-bg-iron-800 focus:tw-ring-1 focus:tw-ring-primary-400 ${
          props.onKeyDown
            ? "focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300"
            : "focus:tw-outline-none"
        } ${
          isActive
            ? DROPDOWN_SELECTED_OPTION_CLASSES
            : "tw-bg-transparent tw-text-iron-200"
        }`}
        role="menuitem"
        tabIndex={props.onKeyDown && !children ? -1 : undefined}
        aria-current={props.ariaCurrent}
        onClick={onSelected}
        onKeyDown={props.onKeyDown}
        onMouseEnter={() => setShouldRotate(true)}
        onMouseLeave={() => setShouldRotate(false)}
      >
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-x-2">
          {props.leadingIcon}
          <span className="tw-truncate tw-text-sm tw-font-medium">{label}</span>
          {sortDirection !== undefined && (
            <span className="tw-flex tw-shrink-0 tw-items-center">
              <CommonTableSortIcon
                direction={isActive ? sortDirection : SortDirection.DESC}
                isActive={isActive}
                shouldRotate={isActive && shouldRotate}
              />
            </span>
          )}
        </div>
        {isValidElement(children) &&
          cloneElement(children, {
            onCopy,
          })}
        {item.value === activeItem && (
          <FontAwesomeIcon
            icon={faCheck}
            className={`tw-h-3.5 tw-w-3.5 tw-flex-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES} tw-transition tw-duration-200 tw-ease-out`}
            aria-hidden="true"
          />
        )}
      </button>
    </li>
  );
}
