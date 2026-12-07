import { renderHook } from "@testing-library/react";
import { useChainViewer } from "@/components/chain-waves/useChainViewer";

let mockAddress: string | undefined;
let mockProxy: unknown = null;
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: mockAddress }),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ activeProfileProxy: mockProxy }),
}));

describe("whose waves writes a page holds and shows", () => {
  beforeEach(() => {
    mockAddress = undefined;
    mockProxy = null;
  });

  it("is the connected wallet, lowercase", () => {
    mockAddress = "0xAbCd";
    expect(renderHook(() => useChainViewer()).result.current).toBe("0xabcd");
  });

  it("is no one with no wallet connected", () => {
    expect(renderHook(() => useChainViewer()).result.current).toBeNull();
  });

  it("is no one while acting as a proxy", () => {
    mockAddress = "0xAbCd";
    mockProxy = { id: "proxy" };
    expect(renderHook(() => useChainViewer()).result.current).toBeNull();
  });
});
