import { renderHook } from "@testing-library/react";
import {
  useArchiveGuard,
  useDecisionAdminCheck,
} from "@/components/desktop/useDecisionAdminCheck";
import type { NetworkSignature } from "@/lib/desktop/wallet-network/check";
import * as decisionAdminChecks from "@/lib/desktop/wallet-network/decisionAdmin";

const ARCHIVE = {
  action: "archive",
  decisionId: `0x${"da".repeat(32)}`,
  expectedConfigVersion: 4,
} as const;

/** A signature with only the fields the hook reads. */
const signature = (
  over: Partial<Record<"decisionAdmin" | "principal" | "expiresAtMs", unknown>>
): NetworkSignature =>
  ({
    decisionAdmin: ARCHIVE,
    principal: `0x${"11".repeat(32)}`,
    expiresAtMs: 1_800_000_600_000n,
    ...over,
  }) as unknown as NetworkSignature;

afterEach(() => jest.restoreAllMocks());

describe("useArchiveGuard", () => {
  it("invalidates a fresh read when the connected account changes", async () => {
    const { result, rerender } = renderHook(
      (address: string) =>
        useArchiveGuard(async () => true, "request", address, 1),
      { initialProps: "account-A" }
    );
    const ready = result.current?.(Date.now() + 60_000);
    rerender("account-B");
    await expect(ready).resolves.toBe(false);
  });

  it("stops a request that expired during the read", async () => {
    const { result } = renderHook(() =>
      useArchiveGuard(async () => true, "request", "account", 1)
    );
    await expect(result.current?.(Date.now())).resolves.toBe(false);
  });
});

describe("useDecisionAdminCheck", () => {
  it("reads nothing for another change", () => {
    const read = jest.spyOn(decisionAdminChecks, "readDecisionAdminCheck");
    const { result } = renderHook(() =>
      useDecisionAdminCheck(signature({ decisionAdmin: null }))
    );
    expect(result.current.state).toBe("none");
    expect(read).not.toHaveBeenCalled();
  });

  it.each([
    ["principal", { principal: null }],
    ["expiry", { expiresAtMs: null }],
  ])("offers nothing for a decision change without a %s", (_name, over) => {
    const read = jest.spyOn(decisionAdminChecks, "readDecisionAdminCheck");
    const network = signature(over);
    const { result } = renderHook(() => useDecisionAdminCheck(network));
    expect(result.current.state).toBe("unavailable");
    expect(result.current.check).toEqual({ kind: "unavailable" });
    expect(read).not.toHaveBeenCalled();
  });
});
