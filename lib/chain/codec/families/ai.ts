import type { OpFamily } from "./types";

/**
 * AI: champions, models, providers, channels and serving.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/ai.ts.
 *
 * No variant body, for now (types.ts `FamilyOp`): SERVING_GRANT's two
 * cases can't be added here until the draft check takes them.
 */
export const AI_FAMILY = { ops: {} } as const satisfies OpFamily;
