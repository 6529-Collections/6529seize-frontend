import type { OpFamily } from "./types";

/**
 * Works and their content: WORK_CREATE, CONTENT_SET, CONTENT_ACCEPT,
 * POWER_RENOUNCE and POWER_CANCEL. The other assets are in assets.ts.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/assets-content.ts.
 */
export const ASSETS_CONTENT_FAMILY = { ops: {} } as const satisfies OpFamily;
