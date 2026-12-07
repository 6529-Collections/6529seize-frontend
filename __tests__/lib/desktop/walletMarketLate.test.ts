import {
  DESKTOP_LATE_TRANSACTIONS_KEY,
  keepLateTransaction,
} from "@/lib/desktop/wallet-market/late";

const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;
const kept = (): { hash: string; chainId: number; at: number }[] =>
  JSON.parse(localStorage.getItem(DESKTOP_LATE_TRANSACTIONS_KEY) ?? "[]");

describe("keepLateTransaction", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a report with its time", () => {
    keepLateTransaction({ hash: hash(1), chainId: 1 }, 1_000);
    expect(kept()).toEqual([{ hash: hash(1), chainId: 1, at: 1_000 }]);
  });

  it("keeps at most 16 reports, the newest", () => {
    for (let n = 0; n < 20; n++) {
      keepLateTransaction({ hash: hash(n), chainId: 1 }, 1_000 + n);
    }
    const list = kept();
    expect(list).toHaveLength(16);
    expect(list[0]?.hash).toBe(hash(4));
    expect(list[15]?.hash).toBe(hash(19));
  });

  it("drops reports older than a day and unreadable entries", () => {
    const day = 24 * 60 * 60 * 1000;
    localStorage.setItem(
      DESKTOP_LATE_TRANSACTIONS_KEY,
      JSON.stringify([
        { hash: hash(1), chainId: 1, at: 0 },
        { hash: hash(2), chainId: 1 },
        "junk",
        { hash: hash(3), chainId: 1, at: day },
      ])
    );
    keepLateTransaction({ hash: hash(4), chainId: 1 }, day + 10);
    expect(kept().map((item) => item.hash)).toEqual([hash(3), hash(4)]);
  });

  it("starts again when storage holds something unreadable", () => {
    localStorage.setItem(DESKTOP_LATE_TRANSACTIONS_KEY, "{not json");
    keepLateTransaction({ hash: hash(5), chainId: 1 }, 5);
    expect(kept()).toEqual([{ hash: hash(5), chainId: 1, at: 5 }]);
  });
});
