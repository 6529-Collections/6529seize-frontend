"use client";

import { ChevronDownIcon } from "@heroicons/react/20/solid";
import { useId, useState, type ReactNode } from "react";

/**
 * A card's versions and scores: folded behind a button on a phone, open
 * from 640 px, where the button goes away.
 */
export default function AiModelFold({
  show,
  hide,
  modelName,
  className,
  children,
}: {
  readonly modelName: string;
  readonly show: string;
  readonly hide: string;
  /** Classes for the folded part, which shows from 640 px. */
  readonly className: string;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="tw-inline-flex tw-min-h-11 tw-items-center tw-gap-1.5 tw-justify-self-start tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-medium tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 sm:tw-hidden"
      >
        {open ? hide : show}
        <span className="tw-sr-only"> {modelName}</span>
        <ChevronDownIcon
          aria-hidden="true"
          className={`tw-size-4 tw-transition-transform motion-reduce:tw-transition-none ${open ? "tw-rotate-180" : ""}`}
        />
      </button>
      <div id={id} className={`${className} ${open ? "" : "max-sm:tw-hidden"}`}>
        {children}
      </div>
    </>
  );
}
