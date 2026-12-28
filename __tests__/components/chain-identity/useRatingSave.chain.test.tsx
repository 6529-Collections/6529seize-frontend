import { ChainOperationError } from "@/lib/chain-identity/operation";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { useChainRatingWriter } from "@/components/chain-identity/useChainRatingWriter";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useRatingSave } from "@/components/user/rep/modify-rep/useRatingSave";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import { commonApiPost } from "@/services/api/common-api";

jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  ...jest.requireActual("@/components/chain-identity/useChainRatingWriter"),
  useChainRatingWriter: jest.fn(),
}));
jest.mock("@/lib/chain-waves/optimistic", () => ({
  scheduleIndexRefresh: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(async () => ({})),
}));

const requestAuth = jest.fn(async () => ({ success: true }));
const setToast = jest.fn();
const onProfileRepModify = jest.fn(async () => undefined);
const profile = {
  id: "p1",
  handle: "rated_one",
  query: "rated_one",
  display: "rated_one",
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthContext.Provider
    value={
      {
        requestAuth,
        setToast,
        connectedProfile: { id: "me", handle: "me" },
        activeProfileProxy: null,
      } as never
    }
  >
    <ReactQueryWrapperContext.Provider
      value={{ onProfileRepModify, onProfileCICModify: jest.fn() } as never}
    >
      {children}
    </ReactQueryWrapperContext.Provider>
  </AuthContext.Provider>
);

beforeEach(() => jest.clearAllMocks());

it("writes REP on the 6529 Network once it is active, with no 6529.io sign-in", async () => {
  const chainWrite = jest.fn(async () => undefined);
  (useChainRatingWriter as jest.Mock).mockReturnValue(chainWrite);
  const { result } = renderHook(() => useRatingSave("REP"), { wrapper });
  let saved = false;
  await act(async () => {
    saved = await result.current.save([
      { profile: profile as never, amount: 25, category: "Art" },
    ]);
  });
  expect(saved).toBe(true);
  expect(chainWrite).toHaveBeenCalledWith({
    matter: "REP",
    profile,
    category: "Art",
    amount: 25,
  });
  expect(requestAuth).not.toHaveBeenCalled();
  expect(commonApiPost).not.toHaveBeenCalled();
});

it("says done once a block holds the rating, and refreshes REP immediately", async () => {
  const chainWrite = jest.fn(async () => undefined);
  (useChainRatingWriter as jest.Mock).mockReturnValue(chainWrite);
  const { result } = renderHook(() => useRatingSave("REP"), { wrapper });
  await act(async () => {
    await result.current.save([
      { profile: profile as never, amount: 25, category: "Art" },
    ]);
  });
  expect(setToast).toHaveBeenCalledWith({
    type: "success",
    title: expect.any(String),
    description: "In a block, not final yet",
  });
  expect(scheduleIndexRefresh).not.toHaveBeenCalled();
  expect(onProfileRepModify).toHaveBeenCalledTimes(1);
  expect(onProfileRepModify).toHaveBeenCalledWith(
    expect.objectContaining({ targetProfiles: [profile] })
  );
});

it("shows no done for a refusal, and still refreshes nothing it didn't save", async () => {
  const chainWrite = jest.fn(async () => {
    throw new Error("refused");
  });
  (useChainRatingWriter as jest.Mock).mockReturnValue(chainWrite);
  const { result } = renderHook(() => useRatingSave("REP"), { wrapper });
  let saved = true;
  await act(async () => {
    saved = await result.current.save([
      { profile: profile as never, amount: 25, category: "Art" },
    ]);
  });
  expect(saved).toBe(false);
  expect(setToast).toHaveBeenCalledTimes(1);
  expect(setToast).toHaveBeenCalledWith(
    expect.objectContaining({ type: "error" })
  );
  expect(scheduleIndexRefresh).not.toHaveBeenCalled();
});

it("keeps 6529.io's own rating request before the switch-on", async () => {
  (useChainRatingWriter as jest.Mock).mockReturnValue(null);
  const { result } = renderHook(() => useRatingSave("REP"), { wrapper });
  await act(async () => {
    await result.current.save([
      { profile: profile as never, amount: 25, category: "Art" },
    ]);
  });
  expect(requestAuth).toHaveBeenCalled();
  expect(commonApiPost).toHaveBeenCalledWith({
    endpoint: "profiles/rated_one/rep/rating",
    body: { amount: 25, category: "Art" },
  });
  // 6529.io's own write: no note, and the refresh runs at once.
  expect(setToast).toHaveBeenCalledWith({
    type: "success",
    message: expect.any(String),
  });
  expect(onProfileRepModify).toHaveBeenCalledTimes(1);
  expect(scheduleIndexRefresh).not.toHaveBeenCalled();
});

it("reports a pending first rating separately from the unsent rest of a batch", async () => {
  const chainWrite = jest
    .fn()
    .mockRejectedValueOnce(
      new ChainOperationError("timeout", "pending", "NOT_IN_BLOCK")
    );
  (useChainRatingWriter as jest.Mock).mockReturnValue(chainWrite);
  const { result } = renderHook(() => useRatingSave("REP"), { wrapper });
  await act(async () => {
    await result.current.save(
      ["Art", "Code", "Help"].map((category) => ({
        profile: profile as never,
        category,
        amount: 25,
      }))
    );
  });
  expect(chainWrite).toHaveBeenCalledTimes(1);
  expect(setToast).toHaveBeenCalledWith(
    expect.objectContaining({ type: "info" })
  );
  expect(result.current.error).toBe("Unsaved changes (2)");
});
