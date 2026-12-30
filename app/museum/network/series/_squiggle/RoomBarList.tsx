import type { ReactNode } from "react";

/** Keep all ten destinations in normal reading order as text grows. */
export function RoomBarList({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ol className="tw-relative tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-2 tw-p-0">
      {children}
    </ol>
  );
}
