import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthContext } from "@/components/auth/Auth";
import {
  ratingSavedToast,
  refreshRatings,
  useChainRatingWriter,
} from "@/components/chain-identity/useChainRatingWriter";
import { useGrantRepWrite } from "@/components/user/rep/new-rep/useGrantRepWrite";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";

jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  ...jest.requireActual("@/components/chain-identity/useChainRatingWriter"),
  useChainRatingWriter: jest.fn(),
}));
jest.mock("@/lib/chain-waves/optimistic", () => ({
  scheduleIndexRefresh: jest.fn(),
}));

const NOTE = "In a block, not final yet";
const profile = { id: "p1", handle: "rated_one", query: "rated_one" };
const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthContext.Provider value={{ requestAuth: jest.fn() } as never}>
    {children}
  </AuthContext.Provider>
);

beforeEach(() => jest.clearAllMocks());

describe("a REP or NIC rating on the 6529 Network", () => {
  it("says it is updated, without claiming finality", () => {
    expect(ratingSavedToast("en-US", "NIC updated.", true)).toEqual({
      type: "success",
      title: "NIC updated.",
      description: NOTE,
    });
    // 6529.io's own write: as before.
    expect(ratingSavedToast("en-US", "NIC updated.", false)).toEqual({
      type: "success",
      message: "NIC updated.",
    });
  });

  it("refreshes network and site ratings immediately", async () => {
    const refresh = jest.fn(async () => undefined);
    await refreshRatings(true, refresh);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(scheduleIndexRefresh).not.toHaveBeenCalled();
    await refreshRatings(false, refresh);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("limits draft guidance to the open form before submission", () => {
    jest.mocked(useChainRatingWriter).mockReturnValue(jest.fn());
    const { result } = renderHook(() => useGrantRepWrite(profile as never), {
      wrapper,
    });
    const describeFailure = result.current.failureDescription;
    const missing = new ChainOperationError(
      "signer_mismatch",
      "Missing wallet",
      "NO_WALLET"
    );
    expect(describeFailure(missing, "inline")).toContain("Your REP draft");
    expect(describeFailure(missing, "toast")).not.toContain("draft");
    expect(describeFailure(new Error("NO_WALLET"), "inline")).not.toContain(
      "draft"
    );
    const pending = new ChainOperationError("timeout", "Waiting for finality");
    expect(describeFailure(pending, "inline")).toContain(
      "The change was sent but isn't final yet."
    );
    expect(describeFailure(pending, "inline")).not.toMatch(
      /nothing changed|draft|try again/i
    );
  });

  it("shows only sanitized site validation messages on save failure", () => {
    jest.mocked(useChainRatingWriter).mockReturnValue(null);
    const { result } = renderHook(() => useGrantRepWrite(profile as never), {
      wrapper,
    });
    const describeFailure = (error: unknown) =>
      result.current.failureDescription(error, "inline");
    expect(
      describeFailure({
        status: 400,
        response: { body: { message: "Check your rating." } },
      })
    ).toBe("Check your rating.");
    expect(
      describeFailure({
        status: 400,
        response: { body: { error: "Check this category." } },
      })
    ).toBe("Check this category.");
    expect(
      describeFailure({
        status: 400,
        response: { body: { error: "secret value" } },
      })
    ).not.toContain("secret value");
    expect(describeFailure(new Error("Server internals"))).toBe(
      "We couldn’t confirm the save. Check your REP rating before trying again."
    );
  });

  it.each([
    [401, "Log in to continue."],
    [403, "You don’t have permission to update this REP rating."],
    [429, "Too many requests. Wait a moment before saving."],
    [
      503,
      "We couldn’t confirm the save. Check your REP rating before trying again.",
    ],
  ] as const)("gives safe site guidance for %i", (status, expected) => {
    jest.mocked(useChainRatingWriter).mockReturnValue(null);
    const { result } = renderHook(() => useGrantRepWrite(profile as never), {
      wrapper,
    });
    const response = { body: { error: "Server internals" } };
    for (const surface of ["toast", "inline"] as const) {
      expect(
        result.current.failureDescription({ status, response }, surface)
      ).toBe(expected);
    }
  });

  it("gives the grant REP form the same toast and refresh", async () => {
    (useChainRatingWriter as jest.Mock).mockReturnValue(jest.fn());
    const { result } = renderHook(() => useGrantRepWrite(profile as never), {
      wrapper,
    });
    expect(result.current.savedToast("REP updated.")).toEqual({
      type: "success",
      title: "REP updated.",
      description: NOTE,
    });
    const refresh = jest.fn(async () => undefined);
    await result.current.refresh(refresh);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(scheduleIndexRefresh).not.toHaveBeenCalled();
  });
});
