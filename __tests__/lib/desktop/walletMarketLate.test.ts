import { getDesktopWallet } from "@/helpers/desktop-shell";
import {
  __resetLateReportsForTests,
  DESKTOP_LATE_TRANSACTION_EVENT,
  DESKTOP_LATE_TRANSACTIONS_KEY,
  keepLateTransaction,
  watchLateReports,
} from "@/lib/desktop/wallet-market/late";

jest.mock("@/helpers/desktop-shell", () => ({ getDesktopWallet: jest.fn() }));

const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;
const kept = (): { hash: string; chainId: number; at: number }[] =>
  JSON.parse(localStorage.getItem(DESKTOP_LATE_TRANSACTIONS_KEY) ?? "[]");

describe("keepLateTransaction", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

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

  it("keeps one entry per hash", () => {
    keepLateTransaction({ hash: hash(1), chainId: 1 }, 1_000);
    keepLateTransaction({ hash: hash(2), chainId: 1 }, 1_001);
    keepLateTransaction({ hash: hash(1), chainId: 1 }, 1_002);
    expect(kept()).toEqual([
      { hash: hash(2), chainId: 1, at: 1_001 },
      { hash: hash(1), chainId: 1, at: 1_002 },
    ]);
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

describe("keeping through a cleared localStorage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("keeps reports in this tab and writes them back for the others", () => {
    keepLateTransaction({ hash: hash(1), chainId: 1 }, 1_000);
    localStorage.clear();
    keepLateTransaction({ hash: hash(2), chainId: 1 }, 1_001);
    expect(kept().map((item) => item.hash)).toEqual([hash(1), hash(2)]);
  });
});

describe("watchLateReports", () => {
  let deliver: ((value: unknown) => void) | null = null;
  const stop = jest.fn();

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    __resetLateReportsForTests();
    stop.mockClear();
    jest.mocked(getDesktopWallet).mockReturnValue({
      onLateTransaction: jest.fn((callback: (value: unknown) => void) => {
        deliver = callback;
        return stop;
      }),
    } as never);
  });

  it("keeps each late report and passes it to open trade sheets", () => {
    const events: unknown[] = [];
    const listener = (event: Event) => {
      events.push((event as CustomEvent<unknown>).detail);
    };
    globalThis.addEventListener(DESKTOP_LATE_TRANSACTION_EVENT, listener);
    watchLateReports();
    watchLateReports();
    expect(getDesktopWallet()?.onLateTransaction).toHaveBeenCalledTimes(1);
    const sent = `0x${"AB".repeat(32)}`;
    deliver?.({ ok: true, value: sent, chainId: 1 });
    deliver?.({ ok: false, transactionHash: hash(9), chainId: 11_155_111 });
    globalThis.removeEventListener(DESKTOP_LATE_TRANSACTION_EVENT, listener);
    expect(events).toEqual([
      { hash: sent.toLowerCase(), chainId: 1 },
      { hash: hash(9), chainId: 11_155_111 },
    ]);
    expect(kept().map((item) => item.hash)).toEqual([
      sent.toLowerCase(),
      hash(9),
    ]);
  });

  it("ignores malformed reports", () => {
    watchLateReports();
    for (const value of [
      null,
      { ok: true, value: "0x12", chainId: 1 },
      { ok: true, value: hash(1) },
      { ok: true, value: hash(1), chainId: 5 },
    ]) {
      deliver?.(value);
    }
    expect(kept()).toEqual([]);
  });

  it("does nothing without the shell's late channel", () => {
    jest.mocked(getDesktopWallet).mockReturnValue(null);
    expect(() => watchLateReports()).not.toThrow();
  });
});
