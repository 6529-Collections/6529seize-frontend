import { AI_FIXTURES } from "./ai";
import { ASSETS_FIXTURES } from "./assets";
import { ASSETS_CONTENT_FIXTURES } from "./assets-content";
import { IDENTITY_FIXTURES } from "./identity";
import { IDENTITY_DELEGATION_FIXTURES } from "./identity-delegation";
import { MONEY_FIXTURES } from "./money";
import { TDH_FIXTURES } from "./tdh";
import { VALIDATORS_FIXTURES } from "./validators";
import { VOTES_FIXTURES } from "./votes";
import { VOTES_PRIVATE_GROUPS_FIXTURES } from "./votes-private-groups";
import { WALLET_FIXTURES } from "./wallet";
import type { FamilyFixtures } from "./types";

const ALL: readonly FamilyFixtures[] = [
  IDENTITY_FIXTURES,
  IDENTITY_DELEGATION_FIXTURES,
  TDH_FIXTURES,
  MONEY_FIXTURES,
  WALLET_FIXTURES,
  ASSETS_FIXTURES,
  ASSETS_CONTENT_FIXTURES,
  AI_FIXTURES,
  VALIDATORS_FIXTURES,
  VOTES_FIXTURES,
  VOTES_PRIVATE_GROUPS_FIXTURES,
];

/** Every family's asks, lanes, vectors and examples, for checkedDraft.test.ts. */
export const FAMILY_FIXTURES: FamilyFixtures = {
  asks: ALL.flatMap((f) => f.asks),
  lanes: Object.fromEntries(ALL.flatMap((f) => Object.entries(f.lanes))),
  vectors: Object.fromEntries(ALL.flatMap((f) => Object.entries(f.vectors))),
  examples: Object.fromEntries(ALL.flatMap((f) => Object.entries(f.examples))),
};
