"use client";

import { createContext, useContext } from "react";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";

/** Opens the edit form for an entry in a stable owner, not in its card. */
type OpenEntryEditForm = (target: {
  readonly drop: ExtendedDrop;
  readonly wave: ApiWave;
}) => void;

export const EntryEditFormOwnerContext =
  createContext<OpenEntryEditForm | null>(null);

/**
 * The surrounding owner of edit forms, if any. A leaderboard keys its rows by
 * position, so a card can remount when a save moves it; its form must live
 * above the rows.
 */
export function useEntryEditFormOwner(): OpenEntryEditForm | null {
  return useContext(EntryEditFormOwnerContext);
}
