import {
  appRefusedTransactionError,
  forwardedTransactionError,
  forwardWalletRequest,
  refuseForwardedTransaction,
} from "@/services/desktop/forwardedTransactionFailures";
import {
  runDesktopWalletRequest,
  showDesktopWalletTransactionRefusal,
} from "@/services/desktop/desktopBrowserWallet";

jest.mock("@/services/desktop/desktopBrowserWallet", () => ({
  runDesktopWalletRequest: jest.fn(),
  showDesktopWalletTransactionRefusal: jest.fn(),
}));

const HASH = `0x${"cd".repeat(32)}` as const;
const ADDRESS = "0x1111111111111111111111111111111111111111";
const TRANSACTION = {
  method: "eth_sendTransaction",
  params: [{ from: ADDRESS, to: ADDRESS, data: "0x", value: "0x1" }],
  address: ADDRESS,
  chainId: 1,
} as const;
const SIGNATURE = {
  method: "personal_sign",
  params: ["0x01", ADDRESS],
  address: ADDRESS,
  chainId: 1,
} as const;

describe("forwarded transaction failures", () => {
  beforeEach(() => jest.clearAllMocks());

  it("passes the shell's code and reason with a failure (signed out while the page was open)", async () => {
    jest.mocked(runDesktopWalletRequest).mockResolvedValue({
      ok: false,
      code: "not-signed-in",
      reason: "signed-out",
    });
    await expect(
      forwardWalletRequest(TRANSACTION as never, null)
    ).rejects.toMatchObject({
      code: 4100,
      desktopForwarding: { code: "not-signed-in", reason: "signed-out" },
    });
  });

  it("passes a hash the shell could not confirm with its code", async () => {
    jest.mocked(runDesktopWalletRequest).mockResolvedValue({
      ok: false,
      code: "unverified",
      reason: "transaction-not-visible",
      transactionHash: HASH,
    });
    await expect(
      forwardWalletRequest(TRANSACTION as never, null)
    ).rejects.toMatchObject({
      code: -32603,
      desktopForwarding: {
        code: "unverified",
        reason: "transaction-not-visible",
        transactionHash: HASH,
      },
    });
  });

  it.each(["cancelled", "expired"])(
    "never calls a transaction %s in the app a user rejection",
    async (code) => {
      jest
        .mocked(runDesktopWalletRequest)
        .mockResolvedValue({ ok: false, code } as never);
      await expect(
        forwardWalletRequest(TRANSACTION as never, null)
      ).rejects.toMatchObject({ code: -32603, desktopForwarding: { code } });
    }
  );

  it("keeps the browser page's own decline a user rejection", async () => {
    jest.mocked(runDesktopWalletRequest).mockResolvedValue({
      ok: false,
      code: "rejected",
      reason: "answered-in-browser",
    });
    await expect(
      forwardWalletRequest(TRANSACTION as never, null)
    ).rejects.toMatchObject({ code: 4001 });
  });

  it("words a host market-rule refusal of a transaction as a transaction refusal", async () => {
    jest.mocked(runDesktopWalletRequest).mockResolvedValue({
      ok: false,
      code: "refused",
      reason: "market-rule",
    });
    await expect(
      forwardWalletRequest(TRANSACTION as never, null)
    ).rejects.toMatchObject({ desktopForwarding: { reason: "market-rule" } });
    expect(showDesktopWalletTransactionRefusal).toHaveBeenCalledTimes(1);
  });

  it("answers signatures and sent transactions as before", async () => {
    const refused = { ok: false, code: "refused", reason: "market-rule" };
    jest.mocked(runDesktopWalletRequest).mockResolvedValue(refused as never);
    await expect(forwardWalletRequest(SIGNATURE as never, "ab12")).resolves.toBe(
      refused
    );
    expect(runDesktopWalletRequest).toHaveBeenCalledWith(SIGNATURE, "ab12");
    expect(showDesktopWalletTransactionRefusal).not.toHaveBeenCalled();
    const sent = { ok: true, value: HASH };
    jest.mocked(runDesktopWalletRequest).mockResolvedValue(sent as never);
    await expect(forwardWalletRequest(TRANSACTION as never, null)).resolves.toBe(
      sent
    );
  });

  it("marks refusals that never reached the shell", () => {
    expect(() => refuseForwardedTransaction()).toThrow(
      expect.objectContaining({
        desktopForwarding: { code: "unsupported", reason: "app-refused" },
      })
    );
    expect(showDesktopWalletTransactionRefusal).toHaveBeenCalledTimes(1);
    expect(appRefusedTransactionError("refused")).toMatchObject({
      desktopForwarding: { code: "refused", reason: "app-refused" },
    });
    expect(forwardedTransactionError({ code: "busy" })).toMatchObject({
      code: -32603,
    });
  });
});
