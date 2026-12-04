import { act, render, screen, waitFor } from "@testing-library/react";
import { getAddress } from "viem";
import BrowserWalletTransactionView from "@/components/desktop/BrowserWalletTransactionView";
import type { WalletRequest } from "@/lib/desktop/wallet-forwarding";
import { checkWalletTransaction } from "@/lib/desktop/wallet-transactions";
import { describeWalletTransaction } from "@/lib/desktop/wallet-transactions/describe";
import { buildWalletTransactionVectors } from "@/__tests__/fixtures/desktop-wallet-transactions/vectors";

type TransactionRequest = Extract<
  WalletRequest,
  { readonly method: "eth_sendTransaction" }
>;

const OK = "Checked: this transaction would go through now.";
const CHECKING = "Checking that this transaction would go through…";

const call = jest.fn();
const readContract = jest.fn();
let clientUid = "public-config-client";
const handedOut: object[] = [];

// Like wagmi's usePublicClient: every call returns a new object (wagmi
// extends the config's client on each read) carrying that client's `uid`.
jest.mock("wagmi", () => ({
  usePublicClient: () => {
    const client = { uid: clientUid, call, readContract };
    handedOut.push(client);
    return client;
  },
}));

const vector = buildWalletTransactionVectors().find(
  (item) => item.name === "subscriptions.topUp accepts"
)!;
const value = BigInt(vector.transaction.value);
const checked = checkWalletTransaction(
  { ...vector.transaction, value },
  vector.chainId
);
if (!checked.ok) throw new Error("the top-up vector is refused");
const description = describeWalletTransaction(
  checked,
  vector.transaction.from,
  value
);
const request: TransactionRequest = {
  method: "eth_sendTransaction",
  address: getAddress(vector.transaction.from),
  chainId: vector.chainId,
  transaction: vector.transaction,
};

describe("BrowserWalletTransactionView: the read client", () => {
  let expiresAt = 0;
  const view = () => (
    <BrowserWalletTransactionView
      locale="en-US"
      request={request}
      description={description}
      expiresAt={expiresAt}
    >
      {(canSend) => (
        <button type="button" disabled={!canSend}>
          Send
        </button>
      )}
    </BrowserWalletTransactionView>
  );

  beforeEach(() => {
    jest.clearAllMocks();
    clientUid = "public-config-client";
    handedOut.length = 0;
    expiresAt = Date.now() + 300_000;
    call.mockResolvedValue({ data: "0x" });
  });

  it("settles when each render gets a new object for the same client", async () => {
    const { rerender } = render(view());
    expect(await screen.findByText(OK)).toBeInTheDocument();
    for (let index = 0; index < 5; index += 1) rerender(view());
    expect(screen.getByText(OK)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    expect(call).toHaveBeenCalledTimes(1);
    // The mock did hand out a new object on every read.
    expect(handedOut.length).toBeGreaterThan(5);
    expect(new Set(handedOut).size).toBe(handedOut.length);
  });

  it("checks once more for a new client while mounted, then settles", async () => {
    const { rerender } = render(view());
    expect(await screen.findByText(OK)).toBeInTheDocument();
    expect(call).toHaveBeenCalledTimes(1);

    // The wallet adapter's config replaces the public one: another client.
    let release: () => void = () => undefined;
    call.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ data: "0x" });
        })
    );
    clientUid = "adapter-config-client";
    rerender(view());
    expect(screen.getByText(CHECKING)).toBeInTheDocument();
    expect(screen.queryByText(OK)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await waitFor(() => expect(call).toHaveBeenCalledTimes(2));
    await act(async () => release());
    expect(screen.getByText(OK)).toBeInTheDocument();

    for (let index = 0; index < 5; index += 1) rerender(view());
    expect(screen.getByText(OK)).toBeInTheDocument();
    expect(call).toHaveBeenCalledTimes(2);
  });
});
