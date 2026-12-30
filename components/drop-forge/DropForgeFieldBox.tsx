"use client";

import type { ReactNode } from "react";

export default function DropForgeFieldBox({
  label,
  htmlFor,
  className = "",
  labelClassName = "",
  contentClassName = "",
  children,
}: Readonly<{
  label: string;
  htmlFor?: string;
  className?: string;
  labelClassName?: string;
  contentClassName?: string;
  children: ReactNode;
}>) {
  const labelClasses = `tw-absolute tw-left-3 tw-top-[-0.7rem] tw-rounded-full tw-bg-iron-950 tw-px-2 tw-py-[1px] tw-text-sm tw-text-iron-400 tw-ring-1 tw-ring-inset tw-ring-iron-800 ${labelClassName}`;

  return (
    <div
      className={`tw-relative tw-min-h-12 tw-rounded-md tw-bg-iron-950 tw-px-3 tw-py-3 tw-ring-1 tw-ring-inset tw-ring-iron-800 ${className}`}
    >
      {htmlFor ? (
        <label htmlFor={htmlFor} className={labelClasses}>
          {label}
        </label>
      ) : (
        <span className={`tw-pointer-events-none ${labelClasses}`}>
          {label}
        </span>
      )}
      <div
        className={`tw-mt-[2px] tw-flex tw-h-full tw-items-center tw-text-white ${contentClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
