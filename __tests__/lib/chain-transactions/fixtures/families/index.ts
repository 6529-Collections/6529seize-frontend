import { AI_FIXTURES } from "./ai";
import { ASSETS_FIXTURES } from "./assets";
import { IDENTITY_FIXTURES } from "./identity";
import { MONEY_FIXTURES } from "./money";
import { TDH_FIXTURES } from "./tdh";
import { VALIDATORS_FIXTURES } from "./validators";
import { VOTES_FIXTURES } from "./votes";
import { WALLET_FIXTURES } from "./wallet";
import type { FamilyFixtures } from "./types";

const ALL: readonly FamilyFixtures[] = [
  IDENTITY_FIXTURES,
  TDH_FIXTURES,
  MONEY_FIXTURES,
  WALLET_FIXTURES,
  ASSETS_FIXTURES,
  AI_FIXTURES,
  VALIDATORS_FIXTURES,
  VOTES_FIXTURES,
];

/** Every family's asks, lanes and vectors, for checkedDraft.test.ts. */
export const FAMILY_FIXTURES: FamilyFixtures = {
  asks: ALL.flatMap((f) => f.asks),
  lanes: Object.fromEntries(ALL.flatMap((f) => Object.entries(f.lanes))),
  vectors: Object.fromEntries(ALL.flatMap((f) => Object.entries(f.vectors))),
};
