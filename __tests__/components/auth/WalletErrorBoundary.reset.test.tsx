import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WalletErrorBoundary } from "@/components/auth/error-boundary/WalletErrorBoundary";
import {
  readForwardedSend,
  readKeptLateTransactions,
  readReleasedForwardedSends,
  recordForwardedSend,
  recordReleasedForwardedSend,
} from "@/components/collect/market-forwarded-send";
import {
  readPersistedMarketIntent,
  saveMarketIntent,
} from "@/components/collect/market-operation-storage";
import {
  __resetWalletAskedMemoryForTests,
  markWalletAsked,
  readWalletAskedMarker,
  walletMayHaveSent,
} from "@/components/desktop/walletAskedMarker";
import type { ApiMarketPrepareRequest } from "@/generated/models/ApiMarketPrepareRequest";
import {
  DESKTOP_LATE_TRANSACTIONS_KEY,
  keepLateTransaction,
} from "@/lib/desktop/wallet-market/late";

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

const WALLET = "0x1111111111111111111111111111111111111111";
// The test providers' wagmi config rehydrates from localStorage and writes
// its store back on its own schedule, also after a wipe: only that key may
// be there again.
const WAGMI_STORE = "wagmi.store";
const keysLeft = (): (string | null)[] =>
  Array.from({ length: localStorage.length }, (_, index) =>
    localStorage.key(index)
  ).filter((key) => key !== WAGMI_STORE);
const HASH = `0x${"cd".repeat(32)}`;
const attempt = {
  id: "attempt-1",
  purpose: "TRANSACTION",
  digest: "a".repeat(64),
  snapshotBlock: 100,
  walletRequested: true,
  expectedRevision: "r1",
} as const;
const request = {
  profile_id: "profile",
  wallet: WALLET,
  recipient: WALLET,
  currency: "0x0000000000000000000000000000000000000000",
  kind: "BUY",
  quantity: "1",
  asset_key: "1:nft:1",
  amount_wei: "1",
  acknowledge_external_recipient: false,
} as ApiMarketPrepareRequest;

describe("WalletErrorBoundary reset", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    __resetWalletAskedMemoryForTests();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("clears storage, yet the reloaded tab keeps its wallet prompts and forwarded-send records", async () => {
    markWalletAsked("request-1", "prompt");
    keepLateTransaction({ hash: HASH, chainId: 1 });
    recordReleasedForwardedSend({
      operationId: "operation-1",
      wallet: WALLET,
      orderHash: null,
      attempt,
      releasedAt: Date.now(),
    });
    recordForwardedSend("attempt-1", { nonce: 7, startedAt: 1 });
    saveMarketIntent("profile", "operation-1", { request });
    localStorage.setItem("another-app-key", "{}");
    expect(keysLeft().length).toBeGreaterThan(1);

    render(
      <WalletErrorBoundary>
        <Broken />
      </WalletErrorBoundary>
    );
    fireEvent.click(screen.getByText("Clear Storage & Reload"));
    await waitFor(() => expect(keysLeft()).toEqual([]));
    expect(mockClearAllWalletAuth).toHaveBeenCalled();

    // The same tab after the reload: its memory is gone, its session is not.
    __resetWalletAskedMemoryForTests();
    expect(walletMayHaveSent(readWalletAskedMarker("request-1"))).toBe(true);
    expect(
      readKeptLateTransactions(DESKTOP_LATE_TRANSACTIONS_KEY).map(
        (item) => item.hash
      )
    ).toEqual([HASH]);
    expect(readReleasedForwardedSends()).toHaveLength(1);
    expect(readForwardedSend("attempt-1")).toEqual({ nonce: 7, startedAt: 1 });
    // Market intents are main's: not mirrored, so an older copy can never
    // come back (an attempt without one stays an unknown outcome).
    expect(readPersistedMarketIntent("profile", "operation-1")).toBeNull();
  });
});
