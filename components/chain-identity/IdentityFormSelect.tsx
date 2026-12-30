"use client";

import { ChevronDownIcon } from "@heroicons/react/24/outline";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import { createPortal } from "react-dom";
import CommonDropdownItem from "@/components/utils/select/dropdown/CommonDropdownItem";
import CommonDropdownItemsDefaultWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsDefaultWrapper";
import CommonDropdownItemsWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsWrapper";
import { useDropdownMenuFocus } from "@/components/utils/select/dropdown/useDropdownMenuFocus";
import { LABEL, SELECT } from "./IdentityFormPanel";

interface Option {
  readonly value: string;
  readonly label: string;
  readonly category?: string;
  readonly icon?: ReactNode;
}

export interface IdentityPicker {
  readonly title: string;
  readonly trigger: HTMLButtonElement;
}

// The standalone form uses the shared dropdown's own responsive behavior.
export const IdentityPickerContext = createContext<
  | {
      readonly target: HTMLDivElement;
      readonly active: IdentityPicker | null;
      readonly show: (picker: IdentityPicker | null) => void;
    }
  | "modal"
  | null
>(null);

export default function IdentityFormSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly options: readonly Option[];
  readonly onChange: (value: string) => void;
  readonly disabled: boolean;
}) {
  const editor = useContext(IdentityPickerContext);
  const page = editor === "modal" ? null : editor;
  const Menu =
    editor === "modal"
      ? CommonDropdownItemsDefaultWrapper
      : CommonDropdownItemsWrapper;
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileDropdown, setMobileDropdown] = useState(false);
  const standaloneSheet = editor === null && mobileDropdown;
  const showingPage = page?.active?.trigger.id === id;
  const isOpen = page ? showingPage : dropdownOpen;
  // Unlocking after a fee review must not reopen the previous menu.
  if ((disabled || page) && dropdownOpen) setDropdownOpen(false);
  // A background read can lock the fieldset. Its portalled menu sits outside it.
  useLayoutEffect(() => {
    if (disabled && showingPage) page.show(null);
  }, [disabled, showingPage, page]);
  const {
    buttonRef,
    menuId,
    close,
    onTriggerClick,
    onTriggerKeyDown,
    onItemKeyDown,
  } = useDropdownMenuFocus({
    isOpen,
    isMobile: standaloneSheet,
    setOpen(open): void {
      if (!page) {
        setDropdownOpen(open);
        return;
      }
      const trigger = buttonRef.current;
      page.show(open && trigger ? { title: label, trigger } : null);
    },
    hasItemChildren: false,
  });
  useLayoutEffect(() => {
    if (
      showingPage &&
      !disabled &&
      !page.target.contains(document.activeElement)
    ) {
      page.target
        .querySelector<HTMLButtonElement>('[aria-current="true"]')
        ?.focus();
    }
  }, [disabled, page, showingPage]);
  // The floating menu lives outside the scrolling dialog. Scrolling the
  // menu itself should leave it open.
  useEffect(() => {
    if (editor !== "modal" || !isOpen) return;
    const onScroll = ({ target }: Event) => {
      if (target instanceof Element && target.contains(buttonRef.current)) {
        close();
      }
    };
    document.addEventListener("scroll", onScroll, true);
    return () => document.removeEventListener("scroll", onScroll, true);
  }, [editor, isOpen, buttonRef, close]);
  const selected =
    options.find((option) => option.value === value) ?? options[0];
  const choose = (next: string) => {
    onChange(next);
    if (page) page.show(null);
    else close();
  };
  const groups = new Map<string | undefined, ReactElement[]>();
  for (const [index, option] of options.entries()) {
    const entries = groups.get(option.category) ?? [];
    entries.push(
      <CommonDropdownItem
        key={option.value}
        leadingIcon={option.icon}
        item={{ value: option.value, label: option.label, key: option.value }}
        itemIdx={index}
        totalItems={options.length}
        activeItem={selected?.value ?? value}
        ariaCurrent={option === selected || undefined}
        isMobile={standaloneSheet || !!page}
        setSelected={choose}
        onKeyDown={standaloneSheet ? undefined : onItemKeyDown}
      />
    );
    groups.set(option.category, entries);
  }
  const items = Array.from(groups).flatMap(([category, entries]) =>
    category ? (
      <li key={category} role="none">
        <div
          aria-hidden="true"
          className="tw-px-3 tw-pb-1 tw-pt-3 tw-text-[11px] tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-400"
        >
          {category}
        </div>
        <ul
          role="group"
          aria-label={category}
          className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-0.5 tw-p-0"
        >
          {entries}
        </ul>
      </li>
    ) : (
      entries
    )
  );

  return (
    <div className="tw-min-w-0">
      <label id={`${id}-label`} htmlFor={id} className={LABEL}>
        {label}
      </label>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        disabled={disabled}
        className={SELECT}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup={standaloneSheet ? "dialog" : "menu"}
        aria-expanded={isOpen}
        aria-controls={isOpen && !standaloneSheet ? menuId : undefined}
        onClick={onTriggerClick}
        onKeyDown={(event) => {
          if (editor === "modal" && isOpen && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
            return;
          }
          onTriggerKeyDown(event);
        }}
      >
        <ChevronDownIcon
          aria-hidden="true"
          className={`tw-absolute tw-end-3.5 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-text-iron-400 tw-transition-transform motion-reduce:tw-transition-none ${isOpen ? "tw-rotate-180" : ""}`}
        />
        <span
          id={`${id}-value`}
          className="tw-flex tw-min-w-0 tw-items-center tw-gap-2"
        >
          {selected?.icon}
          <span className="tw-truncate">{selected?.label}</span>
        </span>
      </button>
      {page ? (
        isOpen &&
        createPortal(
          <ul
            id={menuId}
            role="menu"
            aria-label={label}
            className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-0.5 tw-px-3 tw-pb-5 tw-pt-2"
          >
            {items}
          </ul>,
          page.target
        )
      ) : (
        <Menu
          isOpen={isOpen}
          buttonRef={buttonRef}
          menuId={menuId}
          menuLabelledBy={`${id}-label`}
          filterLabel={label}
          setOpen={setDropdownOpen}
          onIsMobile={setMobileDropdown}
        >
          {items}
        </Menu>
      )}
    </div>
  );
}
