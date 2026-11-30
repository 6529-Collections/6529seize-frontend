import { act, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import type { AuthContextType } from "@/components/auth/authTypes";
import { createAuthRequestGuard } from "@/components/auth/authRequestGuard";
import { useProfileActionSession } from "@/hooks/useProfileActionSession";
import { getAuthJwt, getWalletAddress } from "@/services/auth/auth.utils";
import { getAuthStateFingerprint } from "@/services/auth/auth-token-fingerprint";

jest.mock("@/services/auth/auth.utils", () => ({
  ...jest.requireActual("@/services/auth/auth.utils"),
  getAuthJwt: jest.fn(),
  getWalletAddress: jest.fn(),
}));

const wallet = `0x${"1".repeat(40)}`;
const requestAuth: jest.MockedFunction<AuthContextType["requestAuth"]> =
  jest.fn(async () => ({ success: true }));
const auth = (overrides: Partial<AuthContextType> = {}) =>
  ({
    connectedProfile: { id: "profile-1", handle: "alice" },
    isAuthenticated: true,
    isDirectProfileSession: true,
    fetchingProfile: false,
    activeProfileProxy: null,
    requestAuth,
    ...overrides,
  }) as AuthContextType;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getWalletAddress).mockReturnValue(wallet);
  jest.mocked(getAuthJwt).mockReturnValue("initial-token");
  requestAuth.mockResolvedValue({ success: true });
});

it("does not revive an old action after the same profile session recovers", () => {
  const { result, rerender } = renderHook(useProfileActionSession, {
    initialProps: auth(),
  });
  const pendingAction = result.current.isSessionActive;
  rerender(auth({ fetchingProfile: true }));
  expect(pendingAction()).toBe(false);
  rerender(auth());
  expect(pendingAction()).toBe(false);
  expect(result.current.isSessionActive()).toBe(true);
});

it("invalidates an old action when another eligible own profile becomes active", () => {
  const { result, rerender } = renderHook(useProfileActionSession, {
    initialProps: auth(),
  });
  const pendingAction = result.current.isSessionActive;
  rerender(
    auth({
      connectedProfile: {
        id: "profile-2",
        handle: "bob",
      } as AuthContextType["connectedProfile"],
    })
  );
  expect(pendingAction()).toBe(false);
  expect(result.current.isSessionActive()).toBe(true);
});

it("detects a wallet change before React rerenders", () => {
  const { result } = renderHook(useProfileActionSession, {
    initialProps: auth(),
  });
  jest.mocked(getWalletAddress).mockReturnValue(`0x${"2".repeat(40)}`);
  expect(result.current.isSessionActive()).toBe(false);
});

it("invalidates a pending action on unmount", () => {
  const { result, unmount } = renderHook(useProfileActionSession, {
    initialProps: auth(),
  });
  const pendingAction = result.current.isSessionActive;
  unmount();
  expect(pendingAction()).toBe(false);
});

it("retains an eligible session through Strict Mode effect replay", () => {
  const { result } = renderHook(() => useProfileActionSession(auth()), {
    wrapper: StrictMode,
  });
  expect(result.current.isSessionActive()).toBe(true);
});

it("captures the auth fingerprint when the action starts and preserves auth options", async () => {
  const { result } = renderHook(() => useProfileActionSession(auth()));
  jest.mocked(getAuthJwt).mockReturnValue("renewed-before-click");
  await result.current.requestAuth({ serverRejected: true });
  expect(requestAuth).toHaveBeenCalledWith({
    serverRejected: true,
    expectedAuthStateFingerprint: getAuthStateFingerprint({
      walletAddress: wallet,
      jwt: "renewed-before-click",
    }),
  });
});

it.each(["wallet", "token"])(
  "uses the existing auth guard to reject a %s change during authentication",
  async (change) => {
    let finish!: () => void;
    const wait = new Promise<void>((resolve) => {
      finish = resolve;
    });
    requestAuth.mockImplementationOnce((options) => {
      const guard = createAuthRequestGuard(options ?? {});
      return wait.then(() => ({ success: guard.isCurrent() }));
    });
    const { result } = renderHook(() => useProfileActionSession(auth()));
    const pending = result.current.requestAuth();
    if (change === "wallet")
      jest.mocked(getWalletAddress).mockReturnValue(`0x${"2".repeat(40)}`);
    else jest.mocked(getAuthJwt).mockReturnValue("another-identity-token");
    await act(async () => {
      finish();
    });
    await expect(pending).resolves.toEqual({ success: false });
  }
);
