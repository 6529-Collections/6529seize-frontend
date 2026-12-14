import type { OpFamily } from "./types";

/**
 * Waves: groups, roles, wave settings, decisions, entries, polls and
 * settlements. Private groups are in votes-private-groups.ts.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/votes.ts.
 */
export const VOTES_FAMILY = { ops: {} } as const satisfies OpFamily;
