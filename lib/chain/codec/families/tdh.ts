import type { OpFamily } from "./types";

/**
 * Proxy TDH: grants, their end dates and ratings under them.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/tdh.ts.
 */
export const TDH_FAMILY = { ops: {} } as const satisfies OpFamily;
