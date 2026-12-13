import type { OpFamily } from "./types";

/**
 * Money: escrow, awards, fee sponsors and held payments.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/money.ts.
 */
export const MONEY_FAMILY = { ops: {} } as const satisfies OpFamily;
