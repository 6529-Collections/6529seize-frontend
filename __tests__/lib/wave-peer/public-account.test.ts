/** @jest-environment node */
import { openPeerAccount } from "@/lib/wave-peer/public-account";
import { postingProfile, route } from "./public-fixture";

let mockLogin = "first";
const mockViewer = {
  address: "0x" + "62".repeat(20),
  profileId: postingProfile,
};
const mockRequest = jest.fn();

jest.mock("jwt-decode", () => ({
  jwtDecode: () => ({ exp: Math.floor(Date.now() / 1000) + 1800 }),
}));
jest.mock("@/services/auth/auth.utils", () => ({
  AUTH_TOKEN_CHANGED_EVENT: "identity-changed",
  WALLET_ACCOUNTS_UPDATED_EVENT: "account-update",
  getAuthJwt: () => mockLogin,
  isAuthJwtUsable: () => true,
  getConnectedWalletAccounts: () => [{ ...mockViewer, jwt: mockLogin }],
  getWalletAddress: () => mockViewer.address,
}));
jest.mock("@/services/api/common-api", () => ({
  postPeerRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock("@/services/api/api-endpoints", () => ({
  getApiBase: () => "test-only",
  PUBLIC_PRODUCTION_API_BASE: "test-only",
}));
jest.mock("@/components/auth/auth-session-scope", () => ({
  isAuthSessionForProfile: () => true,
}));
jest.mock("@/lib/device-signing/own-profile-session", () => ({
  isOwnProfileSession: () => true,
}));
jest.mock("@/components/e2ee/e2eePlatform", () => ({
  detectE2eePlatform: () => "web",
  getE2eeGrantOrigin: () => "6529.io",
}));
jest.mock("@/config/devAuth", () => ({ isDevAuthEnabled: () => false }));

function open() {
  mockLogin = "first";
  const win = Object.assign(new EventTarget(), {
    location: { origin: "https://6529.io" },
  });
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: win },
    document: { configurable: true, value: doc },
    isSecureContext: { configurable: true, value: true },
  });
  const owner = openPeerAccount(route, mockViewer);
  if (!owner) throw new Error("Missing test account");
  function visibility(state: DocumentVisibilityState) {
    doc.visibilityState = state;
    doc.dispatchEvent(new Event("visibilitychange"));
  }
  return { win, owner, visibility };
}

it("ends the old owner when hidden and permits only an explicit, visible retry", () => {
  const { win, owner, visibility } = open();
  win.dispatchEvent(new Event("blur"));
  expect(owner.current()).toBe(true);
  expect(owner.background).toBeUndefined();
  visibility("hidden");
  const pause = owner.background;
  expect(owner.signal.aborted).toBe(true);
  expect(pause?.reopen()).toBeNull();
  visibility("visible");
  expect(owner.current()).toBe(false);
  const next = pause?.reopen();
  expect(next?.current()).toBe(true);
  expect(pause?.reopen()).toBeNull();
  expect(mockRequest).not.toHaveBeenCalled();
  next?.close();
});

it.each(["identity-changed", "pagehide"])(
  "discards pending recovery on %s",
  (event) => {
    const { win, owner, visibility } = open();
    visibility("hidden");
    const pause = owner.background;
    const dispose = jest.fn();
    const stop = pause?.watch(dispose);
    if (event === "identity-changed") mockLogin = "other";
    win.dispatchEvent(new Event(event));
    expect(dispose).toHaveBeenCalledTimes(1);
    stop?.();
    mockLogin = "first";
    visibility("visible");
    expect(pause?.reopen()).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  }
);
