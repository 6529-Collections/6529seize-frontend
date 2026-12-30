"use client";

import type { ReactNode, RefObject } from "react";
import { useMinWidth } from "@/hooks/useMinWidth";
import FilterGridDropdownDesktopWrapper from "./FilterGridDropdownDesktopWrapper";
import FilterGridDropdownMobileWrapper from "./FilterGridDropdownMobileWrapper";

function getGridColumnClassName(itemCount: number): string {
  if (itemCount <= 1) {
    return "tw-grid-cols-1";
  }

  if (itemCount <= 4) {
    return "tw-grid-cols-2";
  }

  if (itemCount <= 6) {
    return "tw-grid-cols-3";
  }

  return "tw-grid-cols-4";
}

export default function FilterGridDropdownItemsWrapper({
  isOpen,
  filterLabel,
  buttonRef,
  setOpen,
  itemCount,
  children,
}: {
  readonly isOpen: boolean;
  readonly filterLabel: string;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly setOpen: (isOpen: boolean) => void;
  readonly itemCount: number;
  readonly children: ReactNode;
}) {
  const isMobile = !useMinWidth(1024);
  const gridColumnClassName = getGridColumnClassName(itemCount);

  return (
    <>
      {isMobile ? (
        <FilterGridDropdownMobileWrapper
          isOpen={isOpen}
          label={filterLabel}
          setOpen={setOpen}
          gridColumnClassName={gridColumnClassName}
        >
          {children}
        </FilterGridDropdownMobileWrapper>
      ) : (
        <FilterGridDropdownDesktopWrapper
          isOpen={isOpen}
          setOpen={setOpen}
          buttonRef={buttonRef}
          gridColumnClassName={gridColumnClassName}
        >
          {children}
        </FilterGridDropdownDesktopWrapper>
      )}
    </>
  );
}
