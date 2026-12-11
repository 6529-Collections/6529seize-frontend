import { act, renderHook } from "@testing-library/react";
import {
  __resetWalletAskedMemoryForTests,
  markWalletAsked,
  markWalletErrored,
  markWalletRefused,
  markWalletSent,
  readWalletAskedMarker,
  useWalletAskedMarker,
  walletMayHaveSent,
} from "@/components/desktop/walletAskedMarker";

const ID = "request-id-one";
const PREFIX = "6529-wallet-asked:";

/** A new page load: storage stays, this tab's memory is gone. */
const reload = () => __resetWalletAskedMemoryForTests();

describe("wallet asked marker", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    reload();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("holds while a prompt is open, and frees it only on a refusal", () => {
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(false);
    markWalletAsked(ID, "a");
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
    markWalletRefused(ID, "a");
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(false);
  });

  it("stays after a wallet error or a sent transaction", () => {
    markWalletAsked(ID, "a");
    markWalletErrored(ID);
    markWalletRefused(ID, "a");
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
    reload();
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);

    localStorage.clear();
    reload();
    markWalletAsked(ID, "b");
    markWalletSent(ID, "b");
    reload();
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
  });

  it("keeps one prompt open when another tab's prompt is refused", () => {
    markWalletAsked(ID, "first-tab");
    markWalletAsked(ID, "second-tab");
    markWalletRefused(ID, "second-tab");
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
  });

  it("follows another tab's writes", () => {
    const { result } = renderHook(() => useWalletAskedMarker(ID));
    expect(walletMayHaveSent(result.current)).toBe(false);
    act(() => {
      markWalletAsked(ID, "other-tab");
      reload();
      globalThis.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(walletMayHaveSent(result.current)).toBe(true);
  });

  it("treats an unreadable marker as possibly sent", () => {
    markWalletAsked(ID, "a");
    const key = Object.keys(localStorage).find((item) =>
      item.startsWith(PREFIX)
    )!;
    localStorage.setItem(key, "{not json");
    reload();
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
  });

  it("keeps holding in this tab when storage throws", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(false);
    markWalletAsked(ID, "a");
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
    markWalletErrored(ID);
    markWalletRefused(ID, "a");
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
  });

  it("leaves the older marker for other tabs when a localStorage write fails", () => {
    markWalletAsked(ID, "a");
    const setItem = Storage.prototype.setItem;
    jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, key: string, value: string) {
        if (this === localStorage) throw new DOMException("full", "QuotaExceededError");
        setItem.call(this, key, value);
      });
    markWalletErrored(ID);
    jest.restoreAllMocks();
    // Another tab: its own sessionStorage and memory, the same localStorage.
    sessionStorage.clear();
    reload();
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
  });

  it("keeps this tab's newer prompt over an older shared marker after a reload", () => {
    const now = Date.now();
    const clock = jest.spyOn(Date, "now").mockReturnValue(now);
    markWalletAsked(ID, "a");
    markWalletRefused(ID, "a");
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(false);
    const setItem = Storage.prototype.setItem;
    jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, key: string, value: string) {
        if (this === localStorage) throw new DOMException("full", "QuotaExceededError");
        setItem.call(this, key, value);
      });
    clock.mockReturnValue(now + 1000);
    markWalletAsked(ID, "b");
    jest.restoreAllMocks();
    // The same tab reloads while prompt b is open: memory is gone, the
    // session copy is not, and the shared copy still says "refused".
    reload();
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
    const shared = Object.keys(localStorage).find((key) => key.startsWith(PREFIX));
    expect(JSON.parse(localStorage.getItem(shared ?? "") ?? "{}")).toMatchObject({
      open: ["b"],
    });
  });

  it("keeps another tab's later prompt when the clock stepped back before it", () => {
    const now = Date.now();
    const clock = jest.spyOn(Date, "now").mockReturnValue(now);
    markWalletAsked(ID, "a");
    markWalletRefused(ID, "a");
    const key = Object.keys(sessionStorage).find((item) => item.startsWith(PREFIX)) ?? "";
    const firstTab = sessionStorage.getItem(key) ?? "";
    // Another tab opens prompt b after the clock stepped back a minute, so
    // its shared marker is dated before the first tab's refusal.
    sessionStorage.clear();
    reload();
    clock.mockReturnValue(now - 60_000);
    markWalletAsked(ID, "b");
    // The first tab reloads with its own copy, which now looks newer.
    sessionStorage.setItem(key, firstTab);
    reload();
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
    expect(JSON.parse(localStorage.getItem(key) ?? "{}")).toMatchObject({
      open: ["b"],
      at: now,
    });
  });

  it("keeps holding in this tab when another tab clears storage", () => {
    markWalletAsked(ID, "a");
    localStorage.clear();
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
  });

  it("removes other requests' markers older than a day when writing", () => {
    const day = 24 * 60 * 60 * 1000;
    localStorage.setItem(
      `${PREFIX}old`,
      JSON.stringify({ open: [], errored: true, sent: false, at: 0 })
    );
    localStorage.setItem(
      `${PREFIX}recent`,
      JSON.stringify({ open: ["x"], errored: false, sent: false, at: day })
    );
    jest.spyOn(Date, "now").mockReturnValue(day + 10);
    markWalletAsked(ID, "a");
    expect(localStorage.getItem(`${PREFIX}old`)).toBeNull();
    expect(localStorage.getItem(`${PREFIX}recent`)).not.toBeNull();
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
  });
});
