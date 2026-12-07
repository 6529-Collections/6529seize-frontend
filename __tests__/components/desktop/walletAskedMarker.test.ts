import { act, renderHook } from "@testing-library/react";
import {
  markWalletAsked,
  markWalletErrored,
  markWalletRefused,
  markWalletSent,
  readWalletAskedMarker,
  useWalletAskedMarker,
  walletMayHaveSent,
} from "@/components/desktop/walletAskedMarker";

const ID = "request-id-one";

describe("wallet asked marker", () => {
  beforeEach(() => localStorage.clear());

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
    localStorage.clear();
    markWalletAsked(ID, "b");
    markWalletSent(ID, "b");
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
      globalThis.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(walletMayHaveSent(result.current)).toBe(true);
  });

  it("treats an unreadable marker as possibly sent", () => {
    markWalletAsked(ID, "a");
    const key = Object.keys(localStorage).find((item) =>
      item.startsWith("6529-wallet-asked:")
    )!;
    localStorage.setItem(key, "{not json");
    expect(walletMayHaveSent(readWalletAskedMarker(ID))).toBe(true);
  });
});
