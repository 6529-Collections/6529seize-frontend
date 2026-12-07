import { act, renderHook, waitFor } from "@testing-library/react";
import { getDesktopWallet } from "@/helpers/desktop-shell";
import { useDesktopWalletTrades } from "@/hooks/desktop/useDesktopWalletTrades";
import {
  __resetDesktopTradesForTests,
  loadDesktopTrades,
} from "@/lib/desktop/wallet-market/capability";
import { __resetLateReportsForTests } from "@/lib/desktop/wallet-market/late";
import { walletMarketHash } from "@/lib/desktop/wallet-market/table";
import {
  desktopWalletTrades,
  setDesktopTradeActions,
} from "@/lib/desktop/wallet-market/trades";

jest.mock("@/helpers/desktop-shell", () => ({ getDesktopWallet: jest.fn() }));

const capabilities = jest.fn();
const onLateTransaction = jest.fn(() => () => undefined);

describe("the trades this 6529 Desktop forwards", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __resetDesktopTradesForTests();
    __resetLateReportsForTests();
    jest
      .mocked(getDesktopWallet)
      .mockReturnValue({ capabilities, onLateTransaction } as never);
  });

  it("forwards trades only with this website's market table, and starts keeping late reports", async () => {
    capabilities.mockResolvedValue({
      version: 1,
      methods: ["personal_sign", "eth_sendTransaction"],
      marketOrders: walletMarketHash(),
    });
    expect(desktopWalletTrades("buy")).toBe(false);
    await loadDesktopTrades();
    expect(desktopWalletTrades("buy")).toBe(true);
    expect(onLateTransaction).toHaveBeenCalledTimes(1);
    // Read once.
    await loadDesktopTrades();
    expect(capabilities).toHaveBeenCalledTimes(1);
  });

  it("forwards none with another table, and reads again after a failure", async () => {
    capabilities.mockResolvedValueOnce({
      version: 1,
      methods: ["eth_sendTransaction"],
      marketOrders: "0".repeat(64),
    });
    await loadDesktopTrades();
    expect(desktopWalletTrades("buy")).toBe(false);

    __resetDesktopTradesForTests();
    capabilities.mockRejectedValueOnce(new Error("shell"));
    await loadDesktopTrades();
    capabilities.mockResolvedValueOnce({
      version: 1,
      methods: ["eth_sendTransaction"],
      marketOrders: walletMarketHash(),
    });
    await loadDesktopTrades();
    expect(desktopWalletTrades("buy")).toBe(true);
  });

  it("gives a trade sheet the current trades and loads them when enabled", async () => {
    capabilities.mockResolvedValue({
      version: 1,
      methods: ["eth_sendTransaction"],
      marketOrders: walletMarketHash(),
    });
    const { result, rerender } = renderHook(
      ({ enabled }) => useDesktopWalletTrades(enabled),
      { initialProps: { enabled: false } }
    );
    expect(result.current).toEqual([]);
    expect(capabilities).not.toHaveBeenCalled();
    rerender({ enabled: true });
    await waitFor(() => expect(result.current).toContain("buy"));
    act(() => setDesktopTradeActions([]));
    expect(result.current).toEqual([]);
  });
});
