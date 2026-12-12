import type { DoEntry } from "../entry";

import { AI_ENTRIES } from "./ai";
import { ASSETS_ENTRIES } from "./assets";
import { ASSETS_CONTENT_ENTRIES } from "./assets-content";
import { IDENTITY_ENTRIES } from "./identity";
import { IDENTITY_DELEGATION_ENTRIES } from "./identity-delegation";
import { MONEY_ENTRIES } from "./money";
import { TDH_ENTRIES } from "./tdh";
import { VALIDATORS_ENTRIES } from "./validators";
import { VOTES_ENTRIES } from "./votes";
import { VOTES_PRIVATE_GROUPS_ENTRIES } from "./votes-private-groups";
import { WALLET_ENTRIES } from "./wallet";

/**
 * Every /transactions/do screen, one file per group of the Transactions
 * page (rows.ts) or per part of a group, so that each adds its screens in
 * its own file.
 */
export const DO_ENTRIES: readonly DoEntry[] = [
  ...IDENTITY_ENTRIES,
  ...IDENTITY_DELEGATION_ENTRIES,
  ...TDH_ENTRIES,
  ...MONEY_ENTRIES,
  ...WALLET_ENTRIES,
  ...ASSETS_ENTRIES,
  ...ASSETS_CONTENT_ENTRIES,
  ...AI_ENTRIES,
  ...VALIDATORS_ENTRIES,
  ...VOTES_ENTRIES,
  ...VOTES_PRIVATE_GROUPS_ENTRIES,
];
