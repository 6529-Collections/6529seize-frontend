import type { OpFamily } from "./types";

/**
 * A wallet's own rules: shared wallets and their proposals, signing
 * rules, recovery, locks and permissions.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/wallet.ts.
 *
 * POLICY_SET 2, RECOVERY_START 2 and PROPOSAL_EXECUTE 3 are added at their
 * versions. PROPOSAL_CREATE 2 and PROPOSAL_APPROVE 3, whose primary type
 * the action in their body picks, can't be added here until the draft
 * check takes variant bodies (types.ts `FamilyOp`).
 */
export const WALLET_FAMILY = { ops: {} } as const satisfies OpFamily;
