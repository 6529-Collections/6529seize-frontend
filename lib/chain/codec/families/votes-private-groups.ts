import type { OpFamily } from "./types";

/**
 * Waves' private groups and their keys: PRIVATE_GROUP_CREATE,
 * PRIVATE_GROUP_RESTART, PRIVATE_GROUP_PAYER_SET, KEY_EPOCH_COMMIT,
 * KEY_EPOCH_PROPOSAL and KEY_EPOCH_REPAIR. The other wave changes are in
 * votes.ts.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/votes-private-groups.ts.
 */
export const VOTES_PRIVATE_GROUPS_FAMILY = {
  ops: {},
} as const satisfies OpFamily;
