import type { OpFamily } from "./types";

/**
 * An identity's delegations and control: delegations and their managers,
 * a change of who controls an account, and keeping or leaving an identity
 * (ACCOUNT_CONTROL_CHANGE, IDENTITY_KEEP and IDENTITY_LEAVE). The
 * identity's other changes are in identity.ts.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/identity-delegation.ts.
 */
export const IDENTITY_DELEGATION_FAMILY = {
  ops: {},
} as const satisfies OpFamily;
