"use client";

import { ChevronDownIcon, ChevronRightIcon } from "@heroicons/react/20/solid";
import { useState } from "react";
import type { ReactNode } from "react";
import {
  dropForgePanelClassName,
  dropForgePanelTitleClassName,
} from "@/components/drop-forge/drop-forge-section-styles";

type SectionTone = "neutral" | "success" | "warning" | "danger";

function toneClass(tone: SectionTone): string {
  if (tone === "success") {
    return "tw-bg-emerald-500/15 tw-text-emerald-300 tw-ring-emerald-400/40";
  }
  if (tone === "warning") {
    return "tw-bg-amber-500/15 tw-text-amber-300 tw-ring-amber-400/40";
  }
  if (tone === "danger") {
    return "tw-bg-rose-500/15 tw-text-rose-300 tw-ring-rose-400/40";
  }
  return "tw-bg-iron-700/30 tw-text-iron-400 tw-ring-iron-500/40";
}

function shouldShowAccordionHeaderRight({
  headerRight,
  showHeaderRightWhenOpen,
  showHeaderRightWhenClosed,
  isOpen,
}: Readonly<{
  headerRight?: ReactNode;
  showHeaderRightWhenOpen: boolean;
  showHeaderRightWhenClosed: boolean;
  isOpen: boolean;
}>): boolean {
  if (!headerRight) {
    return false;
  }
  if (showHeaderRightWhenOpen && showHeaderRightWhenClosed) {
    return true;
  }
  if (showHeaderRightWhenOpen) {
    return isOpen;
  }
  if (showHeaderRightWhenClosed) {
    return !isOpen;
  }
  return true;
}

function useAccordionOpen(
  defaultOpen: boolean,
  disabled: boolean,
  open: boolean | undefined
) {
  const [disclosure, setDisclosure] = useState({
    defaultOpen,
    open: defaultOpen && !disabled,
  });
  const uncontrolledOpen =
    disclosure.defaultOpen === defaultOpen ? disclosure.open : defaultOpen;
  if (disclosure.defaultOpen !== defaultOpen || (disabled && disclosure.open)) {
    setDisclosure({ defaultOpen, open: !disabled && uncontrolledOpen });
  }

  return {
    isOpen: !disabled && (open ?? uncontrolledOpen),
    setUncontrolledOpen: (next: boolean) => {
      if (open === undefined) setDisclosure({ defaultOpen, open: next });
    },
  };
}

export default function DropForgeAccordionSection({
  title,
  subtitle,
  tone = "neutral",
  defaultOpen = false,
  disabled = false,
  onOpen,
  open,
  onOpenChange,
  headerRight,
  showHeaderRightWhenOpen = false,
  showHeaderRightWhenClosed = false,
  stackHeaderOnMobile = false,
  children,
  childrenClassName = "tw-space-y-3",
  className = "",
}: Readonly<{
  title: string;
  subtitle?: string;
  tone?: SectionTone;
  defaultOpen?: boolean;
  disabled?: boolean;
  onOpen?: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  headerRight?: ReactNode;
  showHeaderRightWhenOpen?: boolean;
  showHeaderRightWhenClosed?: boolean;
  stackHeaderOnMobile?: boolean;
  children: ReactNode;
  childrenClassName?: string;
  className?: string;
}>) {
  const { isOpen, setUncontrolledOpen } = useAccordionOpen(
    defaultOpen,
    disabled,
    open
  );
  const showHeaderRight = shouldShowAccordionHeaderRight({
    headerRight,
    showHeaderRightWhenOpen,
    showHeaderRightWhenClosed,
    isOpen,
  });

  const toggleOpen = () => {
    if (disabled) return;
    const next = !isOpen;
    setUncontrolledOpen(next);
    onOpenChange?.(next);
    if (next) onOpen?.();
  };

  return (
    <div className={`${dropForgePanelClassName} ${className}`}>
      <div
        className={`tw-flex tw-min-h-10 tw-w-full tw-gap-2 ${
          stackHeaderOnMobile
            ? "tw-flex-col tw-items-stretch min-[480px]:tw-flex-row min-[480px]:tw-items-center min-[480px]:tw-justify-between"
            : "tw-items-center tw-justify-between"
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          aria-expanded={isOpen}
          aria-disabled={disabled}
          onClick={toggleOpen}
          className={`tw-flex tw-min-h-10 tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-left ${
            disabled ? "tw-!cursor-default" : "tw-cursor-pointer"
          }`}
        >
          <span className="tw-inline-flex tw-min-w-0 tw-items-center tw-gap-2">
            <span className="tw-relative tw-h-5 tw-w-5 tw-flex-shrink-0">
              <ChevronRightIcon
                className={`tw-absolute tw-inset-0 tw-h-5 tw-w-5 tw-transition-all tw-duration-200 ${
                  isOpen
                    ? "tw-rotate-90 tw-opacity-0"
                    : "tw-rotate-0 tw-opacity-100"
                } ${disabled ? "tw-text-iron-400" : "tw-text-white"}`}
              />
              <ChevronDownIcon
                className={`tw-absolute tw-inset-0 tw-h-5 tw-w-5 tw-transition-all tw-duration-200 ${
                  isOpen
                    ? "tw-rotate-0 tw-opacity-100"
                    : "-tw-rotate-90 tw-opacity-0"
                } ${disabled ? "tw-text-iron-400" : "tw-text-white"}`}
              />
            </span>
            <span
              className={`${dropForgePanelTitleClassName} ${
                disabled ? "tw-text-iron-400" : "tw-text-iron-50"
              }`}
            >
              {title}
            </span>
          </span>
          {subtitle ? (
            <span
              className={`tw-inline-flex tw-items-center tw-rounded-full tw-px-3 tw-py-1 tw-text-sm tw-font-medium tw-ring-1 tw-ring-inset ${toneClass(tone)}`}
            >
              {subtitle}
            </span>
          ) : null}
        </button>

        {showHeaderRight ? (
          <span
            className={`tw-inline-flex tw-max-w-full tw-flex-shrink-0 tw-items-center ${
              stackHeaderOnMobile
                ? "tw-ml-7 min-[480px]:tw-ml-auto min-[480px]:tw-min-h-10"
                : "tw-ml-auto tw-min-h-10"
            }`}
          >
            {headerRight}
          </span>
        ) : null}
      </div>

      <div
        className={`tw-grid tw-transition-all tw-duration-200 tw-ease-out ${
          isOpen
            ? "tw-mt-5 tw-grid-rows-[1fr] tw-opacity-100"
            : "tw-mt-0 tw-grid-rows-[0fr] tw-opacity-0"
        }`}
      >
        <div
          aria-hidden={!isOpen}
          inert={!isOpen}
          tabIndex={isOpen ? undefined : -1}
          className={`${childrenClassName} ${
            isOpen ? "tw-overflow-visible" : "tw-overflow-hidden"
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
