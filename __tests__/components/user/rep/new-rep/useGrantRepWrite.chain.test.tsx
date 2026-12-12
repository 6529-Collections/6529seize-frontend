import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthContext } from "@/components/auth/Auth";
import {
  ratingSavedToast,
  refreshRatings,
  useChainRatingWriter,
} from "@/components/chain-identity/useChainRatingWriter";
import { useGrantRepWrite } from "@/components/user/rep/new-rep/useGrantRepWrite";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";

jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  ...jest.requireActual("@/components/chain-identity/useChainRatingWriter"),
  useChainRatingWriter: jest.fn(),
}));
jest.mock("@/lib/chain-waves/optimistic", () => ({
  scheduleIndexRefresh: jest.fn(),
}));

const NOTE = "Final in a few minutes. It shows up here once it's final.";
const profile = { id: "p1", handle: "rated_one", query: "rated_one" };
const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthContext.Provider value={{ requestAuth: jest.fn() } as never}>
    {children}
  </AuthContext.Provider>
);

beforeEach(() => jest.clearAllMocks());

describe("a REP or NIC rating on the 6529 Network", () => {
  it("says it is updated, with the note that the lists show it once final", () => {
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

  it("refreshes 6529.io's REP and NIC once final, and 6529.io's own write at once", async () => {
    const refresh = jest.fn(async () => undefined);
    await refreshRatings(true, refresh);
    expect(refresh).not.toHaveBeenCalled();
    expect(scheduleIndexRefresh).toHaveBeenCalledWith(refresh);
    await refreshRatings(false, refresh);
    expect(refresh).toHaveBeenCalledTimes(1);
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
    expect(refresh).not.toHaveBeenCalled();
    expect(scheduleIndexRefresh).toHaveBeenCalledWith(refresh);
  });
});
