import type { ReactNode } from "react";

// Half a row minus half the gap. A button's intrinsic minimum pushes the
// pair onto separate full rows if the longer label needs more space.
export function SecurityActions({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-flex tw-w-full tw-max-w-full tw-flex-wrap tw-justify-end tw-gap-2 empty:tw-hidden @[42rem]/preferences:tw-w-auto [&>button]:tw-h-auto [&>button]:tw-min-h-10 [&>button]:tw-max-w-full [&>button]:tw-grow [&>button]:tw-basis-[calc(50%_-_0.25rem)] [&>button]:tw-px-1 [&>button]:tw-py-1.5 @[22rem]/preferences:[&>button]:tw-px-2 @[42rem]/preferences:[&>button]:tw-min-h-9 @[42rem]/preferences:[&>button]:tw-flex-none @[42rem]/preferences:[&>button]:tw-px-3">
      {children}
    </div>
  );
}
