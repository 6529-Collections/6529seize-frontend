import type {
  ChainDraft,
  ChainDraftRequest,
} from "@/lib/chain-identity/gateway";

/**
 * What a write needs of this browser's nonces loads with the first write,
 * and the rating writer with the first rating. The profile pages carry the
 * rating button, and with it ratings.ts, operation.ts and the rating writer
 * hook, which only read until someone rates. Each test loads modules in a
 * registry of its own. The watched modules below are the real ones, and
 * say when they load. Nothing here imports a module that could load them
 * outside a test's own registry.
 */

/** The watched modules loaded so far, by file name. */
const mockLoaded = new Set<string>();

jest.mock("@/lib/chain-identity/nonceRecord", () => {
  mockLoaded.add("nonceRecord");
  return jest.requireActual("@/lib/chain-identity/nonceRecord");
});
jest.mock("@/lib/chain-identity/nonceTurn", () => {
  mockLoaded.add("nonceTurn");
  return jest.requireActual("@/lib/chain-identity/nonceTurn");
});
jest.mock("@/lib/chain-identity/nonceWrites", () => {
  mockLoaded.add("nonceWrites");
  return jest.requireActual("@/lib/chain-identity/nonceWrites");
});
jest.mock("@/lib/chain-identity/ratingWriter", () => {
  mockLoaded.add("ratingWriter");
  return jest.requireActual("@/lib/chain-identity/ratingWriter");
});
jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));

const NONCE_MODULES = ["nonceRecord", "nonceTurn", "nonceWrites"];

const REQUEST = {
  opType: "RATING_SET",
  principal: `0x${"0a".repeat(32)}`,
  signer: `0x${"aa".repeat(20)}`,
  body: {},
} as ChainDraftRequest;

beforeEach(() => mockLoaded.clear());

describe("the modules a write needs of this browser's nonces", () => {
  it("don't load with the rating pages' modules, nor does the rating writer", async () => {
    await jest.isolateModulesAsync(async () => {
      await import("@/lib/chain-identity/operation");
      await import("@/lib/chain-identity/ratings");
      await import("@/lib/chain-waves/signing");
      await import("@/components/chain-identity/useChainRatingWriter");
    });
    expect([...mockLoaded]).toEqual([]);
  });

  it("load with a write's first draft", async () => {
    await jest.isolateModulesAsync(async () => {
      const { draftAskingNonce } =
        await import("@/lib/chain-identity/operation");
      expect([...mockLoaded]).toEqual([]);
      const drafter = jest.fn(async () => ({}) as ChainDraft);
      await draftAskingNonce(REQUEST, drafter);
      expect(drafter).toHaveBeenCalledWith(REQUEST, undefined);
    });
    expect([...mockLoaded].sort()).toEqual(NONCE_MODULES);
  });
});
