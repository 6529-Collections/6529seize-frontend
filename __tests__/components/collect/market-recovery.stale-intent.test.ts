import { fetchRecoverableMarketOperation } from "@/components/collect/market-recovery";
import { createMarketSendAttempt } from "@/components/collect/market-send-attempt";
import type { ApiMarketOperation } from "@/generated/models/ApiMarketOperation";
import type { ApiMarketPrepareRequest } from "@/generated/models/ApiMarketPrepareRequest";
import type { ApiMarketTransaction } from "@/generated/models/ApiMarketTransaction";
import { ApiMarketTransactionPurposeEnum } from "@/generated/models/ApiMarketTransaction";

// Real intent storage; only the API and the lock are stubbed.
const mockFetch = jest.fn();
const mockReject = jest.fn();
jest.mock("@/services/api/market-api", () => ({
  fetchMarketOperation: (...args: unknown[]) => mockFetch(...args),
  submitMarketTransaction: jest.fn(),
  beginMarketTransactionAttempt: jest.fn(),
  rejectMarketTransactionAttempt: (...args: unknown[]) => mockReject(...args),
}));
jest.mock("@/components/collect/market-operation-lock", () => ({
  withMarketOperationLock: (_id: string, run: () => Promise<unknown>) => run(),
}));

const wallet = "0x1111111111111111111111111111111111111111";
const request = {
  profile_id: "profile",
  wallet,
  recipient: wallet,
  currency: "0x0000000000000000000000000000000000000000",
  kind: "BUY",
  quantity: "1",
  asset_key: "1:nft:1",
  amount_wei: "1",
  acknowledge_external_recipient: false,
} as ApiMarketPrepareRequest;
const transaction: ApiMarketTransaction = {
  chain_id: 1,
  sender: wallet,
  to: wallet,
  value: "1",
  data: "0x1234",
  purpose: ApiMarketTransactionPurposeEnum.Fulfill,
};
const attempt = createMarketSendAttempt(transaction, 100, "revision");
const active = {
  id: "operation",
  profile_id: "profile",
  wallet,
  revision: "revision",
  state: "UNKNOWN",
  send_attempt: {
    attempt_id: attempt.id,
    purpose: "TRANSACTION",
    status: "ACTIVE",
    transaction_digest: attempt.digest,
    transaction,
    snapshot_block: 100,
    transaction_hash: null,
  },
} as unknown as ApiMarketOperation;

describe("market recovery after a wiped localStorage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockFetch.mockResolvedValue(active);
  });

  it("never reports 'wallet not asked' from an older copy of the intent", async () => {
    // An older copy from before the wallet was asked, as a tab mirror (or
    // another tab's copy) would hold it; localStorage itself was wiped.
    sessionStorage.setItem(
      "6529-market:profile:operation",
      JSON.stringify({
        request,
        sendAttempt: { ...attempt, walletRequested: false },
      })
    );
    const recovered = await fetchRecoverableMarketOperation(
      "operation",
      "profile"
    );
    expect(mockReject).not.toHaveBeenCalled();
    expect(recovered.send_attempt?.status).toBe("ACTIVE");
    expect(localStorage.getItem("6529-market:profile:operation")).toBeNull();
  });
});
