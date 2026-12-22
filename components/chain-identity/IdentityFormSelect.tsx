"use client";

import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import CommonDropdownItem from "@/components/utils/select/dropdown/CommonDropdownItem";
import CommonDropdownItemsWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsWrapper";
import { useDropdownMenuFocus } from "@/components/utils/select/dropdown/useDropdownMenuFocus";
import { LABEL, SELECT } from "./IdentityFormPanel";

interface Option {
  readonly value: string;
  readonly label: string;
}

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
  const [isOpen, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  // Unlocking after a fee review must not reopen the previous menu.
  if (disabled && isOpen) setOpen(false);
  const {
    buttonRef,
    menuId,
    close,
    onTriggerClick,
    onTriggerKeyDown,
    onItemKeyDown,
  } = useDropdownMenuFocus({
    isOpen,
    isMobile,
    setOpen,
    hasItemChildren: false,
  });
  const selected =
    options.find((option) => option.value === value) ?? options[0];
  const choose = (next: string) => {
    onChange(next);
    close();
  };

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
        aria-haspopup={isMobile ? "dialog" : "menu"}
        aria-expanded={isOpen}
        aria-controls={isOpen && !isMobile ? menuId : undefined}
        onClick={onTriggerClick}
        onKeyDown={onTriggerKeyDown}
      >
        <span id={`${id}-value`} className="tw-block tw-truncate">
          {selected?.label}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className={`tw-absolute tw-right-3.5 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-text-iron-400 tw-transition-transform motion-reduce:tw-transition-none ${isOpen ? "tw-rotate-180" : ""}`}
        />
      </button>
      <CommonDropdownItemsWrapper
        isOpen={isOpen}
        buttonRef={buttonRef}
        menuId={menuId}
        menuLabelledBy={`${id}-label`}
        filterLabel={label}
        setOpen={setOpen}
        onIsMobile={setIsMobile}
      >
        {options.map((option, index) => (
          <CommonDropdownItem
            key={option.value}
            item={{ ...option, key: option.value }}
            itemIdx={index}
            totalItems={options.length}
            activeItem={selected?.value ?? value}
            ariaCurrent={option === selected || undefined}
            isMobile={isMobile}
            setSelected={choose}
            onKeyDown={isMobile ? undefined : onItemKeyDown}
          />
        ))}
      </CommonDropdownItemsWrapper>
    </div>
  );
}
