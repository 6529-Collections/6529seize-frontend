import type { OpFamily } from "./types";

/**
 * An identity: its wallets, handle, statements, merges and exits. Its
 * delegations and control are in identity-delegation.ts.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/identity.ts.
 */
export const IDENTITY_FAMILY = { ops: {} } as const satisfies OpFamily;
