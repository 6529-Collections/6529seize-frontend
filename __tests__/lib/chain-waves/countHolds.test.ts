import type { Hex } from "viem";
import type * as CountHoldsModule from "@/lib/chain-waves/countHolds";
import {
  countHeldUntil,
  countHoldsSnapshot,
  holdCount,
  releaseCount,
  SETTLE_WINDOW_MS,
  subscribeCountHolds,
} from "@/lib/chain-waves/countHolds";
import type { ChainSettlement } from "@/lib/chain-waves/settlement";

const NOW = 1_800_000_000_000;
const UNTIL = NOW + 600_000;
const DECISION: Hex = `0x${"db".repeat(32)}`;
const OTHER: Hex = `0x${"dc".repeat(32)}`;

const settlement = (
  overrides: Partial<ChainSettlement> = {}
): ChainSettlement => ({
  decisionId: DECISION,
  counted: true,
  due: true,
  occurrence: 2,
  resultTime: NOW - 60_000,
  activeEntries: 40,
  scored: 12,
  perRequest: 20,
  ...overrides,
});

beforeEach(() => {
  localStorage.clear();
  jest.restoreAllMocks();
});

describe("count holds", () => {
  it("holds a signed count of a result until its time passes", () => {
    holdCount(settlement(), UNTIL, NOW);
    expect(countHeldUntil(settlement(), NOW)).toBe(UNTIL);
    expect(countHeldUntil(settlement(), UNTIL - 1)).toBe(UNTIL);
    expect(countHeldUntil(settlement(), UNTIL)).toBeNull();
  });

  it("holds no longer than a count's window from now", () => {
    // Signed while this computer's clock was a day ahead.
    const signedAt = NOW + 86_400_000;
    holdCount(settlement(), signedAt + SETTLE_WINDOW_MS, signedAt);
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
    expect(countHeldUntil(settlement(), signedAt)).toBe(
      signedAt + SETTLE_WINDOW_MS
    );
  });

  it("holds only that decision's result", () => {
    holdCount(settlement(), UNTIL, NOW);
    expect(countHeldUntil(settlement({ decisionId: OTHER }), NOW)).toBeNull();
    expect(countHeldUntil(settlement({ occurrence: 3 }), NOW)).toBeNull();
    expect(countHeldUntil(null, NOW)).toBeNull();
  });

  it("names the decision the same way in any case", () => {
    holdCount(
      settlement({ decisionId: DECISION.toUpperCase() as Hex }),
      UNTIL,
      NOW
    );
    expect(countHeldUntil(settlement(), NOW)).toBe(UNTIL);
  });

  it("lets it go once the head has moved on: more scored, or the result closed", () => {
    holdCount(settlement(), UNTIL, NOW);
    expect(countHeldUntil(settlement({ scored: 13 }), NOW)).toBeNull();
    expect(countHeldUntil(settlement({ due: false }), NOW)).toBeNull();
    expect(countHeldUntil(settlement({ scored: 12 }), NOW)).toBe(UNTIL);
  });

  it("lets it go when the count ended", () => {
    holdCount(settlement(), UNTIL, NOW);
    holdCount(settlement({ decisionId: OTHER }), UNTIL, NOW);
    releaseCount(settlement(), UNTIL, NOW);
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
    expect(countHeldUntil(settlement({ decisionId: OTHER }), NOW)).toBe(UNTIL);
  });

  it("lets go only the hold the ended count set", () => {
    holdCount(settlement(), UNTIL, NOW);
    releaseCount(settlement(), UNTIL - 1, NOW);
    expect(countHeldUntil(settlement(), NOW)).toBe(UNTIL);
    releaseCount(settlement(), UNTIL, NOW);
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
  });

  it("keeps the hold for a reload of the page", () => {
    holdCount(settlement(), UNTIL, NOW);
    let afterReload: number | null = null;
    jest.isolateModules(() => {
      const fresh =
        require("@/lib/chain-waves/countHolds") as typeof CountHoldsModule;
      afterReload = fresh.countHeldUntil(settlement(), NOW);
    });
    expect(afterReload).toBe(UNTIL);
  });

  it("drops holds whose time passed when it keeps a new one", () => {
    holdCount(settlement({ decisionId: OTHER }), NOW + 5, NOW);
    holdCount(settlement(), UNTIL, NOW + 10);
    const kept: unknown = JSON.parse(countHoldsSnapshot() ?? "[]");
    expect(kept).toEqual([
      {
        decisionId: DECISION,
        occurrence: 2,
        scored: 12,
        expiresAt: UNTIL,
      },
    ]);
  });

  it("reads nothing from a stored value it can't read", () => {
    localStorage.setItem("6529.chainWaves.countHolds.v1", "not json");
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
    localStorage.setItem(
      "6529.chainWaves.countHolds.v1",
      JSON.stringify([{ decisionId: DECISION, occurrence: "2" }])
    );
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
  });

  it("keeps the hold in this tab when storage refuses it", () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    holdCount(settlement(), UNTIL, NOW);
    expect(countHeldUntil(settlement(), NOW)).toBe(UNTIL);
    releaseCount(settlement(), UNTIL, NOW);
    expect(countHeldUntil(settlement(), NOW)).toBeNull();
  });

  it("keeps the hold in this tab when storage can't be reached at all", () => {
    const getter = jest.spyOn(globalThis, "localStorage", "get");
    getter.mockImplementation(() => {
      throw new DOMException("Access denied", "SecurityError");
    });
    try {
      // A fresh copy of the module, so what it keeps in memory stays here.
      jest.isolateModules(() => {
        const blocked =
          require("@/lib/chain-waves/countHolds") as typeof CountHoldsModule;
        expect(blocked.countHoldsSnapshot()).toBeNull();
        blocked.holdCount(settlement(), UNTIL, NOW);
        expect(blocked.countHeldUntil(settlement(), NOW)).toBe(UNTIL);
        blocked.releaseCount(settlement(), UNTIL, NOW);
        expect(blocked.countHeldUntil(settlement(), NOW)).toBeNull();
      });
    } finally {
      getter.mockRestore();
    }
  });

  it("tells the pages each change, and another tab's", () => {
    const heard = jest.fn();
    const stop = subscribeCountHolds(heard);
    holdCount(settlement(), UNTIL, NOW);
    releaseCount(settlement(), UNTIL, NOW);
    globalThis.dispatchEvent(
      new StorageEvent("storage", { key: "6529.chainWaves.countHolds.v1" })
    );
    globalThis.dispatchEvent(
      new StorageEvent("storage", { key: "another.key" })
    );
    expect(heard).toHaveBeenCalledTimes(3);
    stop();
    holdCount(settlement(), UNTIL, NOW);
    expect(heard).toHaveBeenCalledTimes(3);
  });
});
