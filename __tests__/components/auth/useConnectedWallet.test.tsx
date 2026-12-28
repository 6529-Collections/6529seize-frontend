import { renderHook } from "@testing-library/react";
import { useAccount } from "wagmi";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useConnectedWallet } from "@/components/auth/useConnectedWallet";

jest.mock("wagmi", () => ({ useAccount: jest.fn() }));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));

const SAFE = "0xdd19000000000000000000000000000000c0c045";

it.each([
  ["the live wallet, not the active profile's", SAFE, false, SAFE, false],
  ["a known wallet as settled", SAFE, true, SAFE, false],
  ["a pending connection", undefined, true, undefined, true],
  ["no wallet", undefined, false, undefined, false],
] as const)("reports %s", (_name, address, pending, wallet, isPending) => {
  jest.mocked(useAccount).mockReturnValue({ address } as never);
  jest.mocked(useSeizeConnectContext).mockReturnValue({
    address: "0xbf6c000000000000000000000000000000002be0",
    isWalletConnectionPending: pending,
  } as never);
  const { result } = renderHook(() => useConnectedWallet());
  expect(result.current).toEqual({ wallet, isPending });
});
