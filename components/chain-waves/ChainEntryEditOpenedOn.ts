import { createContext } from "react";
import type { Hex } from "viem";

/**
 * The entry version an edit form was filled from, with the drop it is:
 * the panel that opens the Meme card form gives it, so the edit signs
 * nothing once a later version has replaced that one.
 */
export const ChainEntryEditOpenedOn = createContext<{
  readonly dropId: string;
  readonly entryId: Hex;
} | null>(null);
