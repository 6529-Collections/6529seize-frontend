"use client";

import dynamic from "next/dynamic";
import type { SettleResultSlotProps } from "./SettleResultSlot";

/** When the check itself doesn't load, nothing is known to be due. */
const Nothing = () => null;

/**
 * Where a wave's due results can be settled, loaded apart from the page:
 * it checks whether a result is due and only then loads the panel.
 */
export const LazySettleResult = dynamic<SettleResultSlotProps>(
  () =>
    import("./SettleResultSlot").then(
      (module) => module.default,
      () => Nothing
    ),
  { ssr: false }
);
