import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WalletErrorBoundary } from "@/components/auth/error-boundary/WalletErrorBoundary";

const mockClearAllWalletAuth = jest.fn(async () => undefined);

jest.mock("@/services/auth/auth.utils", () => ({
  clearAllWalletAuth: () => mockClearAllWalletAuth(),
}));
jest.mock("@/utils/security-logger", () => ({
  logError: jest.fn(),
  sanitizeErrorMessage: (message: string) => message,
}));

// Some jsdom versions expose window.location as non-configurable.
try {
  Object.defineProperty(window, "location", {
    writable: true,
    value: { reload: jest.fn() },
  });
} catch {
  // The reset still runs; only the reload is not observed.
}

function Broken(): never {
  throw new Error("render failed");
}

describe("WalletErrorBoundary reset", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("clears storage but keeps trades in flight, wallet prompts and late reports", async () => {
    const kept = {
      "6529-wallet-asked:abc": '{"open":["t"],"errored":false,"sent":false}',
      "6529-market:profile-1:operation-1": "{}",
      "6529-market-batch:profile-1:batch-1": "{}",
      "6529-market-forwarded:attempt-1": '{"nonce":3,"startedAt":1}',
      "6529-market-forwarded-released": "[]",
      "6529-desktop-late-transactions": "[]",
    };
    for (const [key, value] of Object.entries(kept)) {
      localStorage.setItem(key, value);
    }
    localStorage.setItem("wagmi.store", "{}");
    localStorage.setItem("some-other-key", "1");

    render(
      <WalletErrorBoundary>
        <Broken />
      </WalletErrorBoundary>
    );
    fireEvent.click(screen.getByText("Clear Storage & Reload"));

    await waitFor(() => expect(localStorage.getItem("wagmi.store")).toBeNull());
    expect(mockClearAllWalletAuth).toHaveBeenCalled();
    expect(localStorage.getItem("some-other-key")).toBeNull();
    for (const [key, value] of Object.entries(kept)) {
      expect(localStorage.getItem(key)).toBe(value);
    }
  });
});
