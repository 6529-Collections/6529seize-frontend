import {
  forwardedTransactionHash,
  isForwardedSendNeverAsked,
  isMarketSendRejected,
} from "@/components/collect/market-send-attempt";

const HASH = `0x${"ab".repeat(32)}`;

/** A forwarded send's failure as the connector throws it, wrapped as viem does. */
function forwarded(code: string, reason?: string, transactionHash?: string) {
  const inner = Object.assign(new Error("forwarded"), {
    code: code === "rejected" || code === "cancelled" ? 4001 : -32603,
    desktopForwarding: {
      code,
      ...(reason === undefined ? {} : { reason }),
      ...(transactionHash === undefined ? {} : { transactionHash }),
    },
  });
  return Object.assign(new Error("TransactionExecutionError"), {
    cause: Object.assign(new Error("RpcError"), { cause: inner }),
  });
}

describe("6529 Desktop forwarded market sends", () => {
  it.each([
    ["rejected", "answered-in-browser"],
    ["wrong-account", "answered-in-browser"],
    ["refused", "answered-in-browser"],
    ["refused", "app-refused"],
    ["unsupported", "app-refused"],
    ["invalid", "invalid-params"],
    ["busy", "request-in-flight"],
    ["wrong-chain", "wrong-chain"],
    ["not-signed-in", "app-refused"],
    ["not-signed-in", "no-session"],
    ["not-signed-in", "not-active-address"],
    ["failed", "browser-not-opened"],
  ])("%s / %s proves nothing was sent", (code, reason) => {
    expect(isMarketSendRejected(forwarded(code, reason))).toBe(true);
  });

  it.each([
    ["cancelled", "cancelled-in-app"],
    ["cancelled", "page-changed"],
    ["cancelled", "profile-changed"],
    ["expired", "timed-out"],
    // Signed out while the browser page could still send.
    ["not-signed-in", "signed-out"],
    ["failed", "answered-in-browser"],
    ["failed", "unverified-signature"],
    ["unverified", "transaction-not-visible"],
    // A decline the browser page did not answer itself proves nothing.
    ["rejected", undefined],
  ])("%s / %s may have been sent", (code, reason) => {
    expect(isMarketSendRejected(forwarded(code, reason))).toBe(false);
  });

  it("reports refusals before the browser as never asked, not as a user rejection", () => {
    expect(isForwardedSendNeverAsked(forwarded("refused", "app-refused"))).toBe(
      true
    );
    expect(
      isForwardedSendNeverAsked(forwarded("not-signed-in", "no-session"))
    ).toBe(true);
    expect(
      isForwardedSendNeverAsked(forwarded("busy", "request-in-flight"))
    ).toBe(true);
    expect(
      isForwardedSendNeverAsked(forwarded("rejected", "answered-in-browser"))
    ).toBe(false);
    expect(
      isForwardedSendNeverAsked(forwarded("refused", "answered-in-browser"))
    ).toBe(false);
    expect(
      isForwardedSendNeverAsked(forwarded("not-signed-in", "signed-out"))
    ).toBe(false);
  });

  it("keeps only a hash 6529 Desktop could not see yet", () => {
    expect(
      forwardedTransactionHash(
        forwarded("unverified", "transaction-not-visible", HASH)
      )
    ).toBe(HASH);
    expect(
      forwardedTransactionHash(
        forwarded("failed", "transaction-mismatch", HASH)
      )
    ).toBeUndefined();
    expect(
      forwardedTransactionHash(forwarded("unverified", "rpc-unavailable"))
    ).toBeUndefined();
  });

  it("leaves other wallets' errors to the EIP-1193 rejection code", () => {
    expect(
      isMarketSendRejected(Object.assign(new Error("no"), { code: 4001 }))
    ).toBe(true);
    expect(
      isMarketSendRejected(Object.assign(new Error("rpc"), { code: -32603 }))
    ).toBe(false);
  });
});
