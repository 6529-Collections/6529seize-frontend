import type { DoEntry } from "../entry";

import { AI_ENTRIES } from "./ai";
import { ASSETS_ENTRIES } from "./assets";
import { IDENTITY_ENTRIES } from "./identity";
import { MONEY_ENTRIES } from "./money";
import { TDH_ENTRIES } from "./tdh";
import { VALIDATORS_ENTRIES } from "./validators";
import { VOTES_ENTRIES } from "./votes";
import { WALLET_ENTRIES } from "./wallet";

/**
 * Every /transactions/do screen, one file per group of the Transactions
 * page (rows.ts), so that each group adds its screens in its own file.
 */
export const DO_ENTRIES: readonly DoEntry[] = [
  ...IDENTITY_ENTRIES,
  ...TDH_ENTRIES,
  ...MONEY_ENTRIES,
  ...WALLET_ENTRIES,
  ...ASSETS_ENTRIES,
  ...AI_ENTRIES,
  ...VALIDATORS_ENTRIES,
  ...VOTES_ENTRIES,
];
