const ADDRESS = "0x1111111111111111111111111111111111111111";

let mockAccounts: {
  address: string;
  role: string | null;
  profileId?: string | null;
}[] = [];
jest.mock("@/services/auth/auth.utils", () => ({
  getConnectedWalletAccounts: () => mockAccounts,
}));

import { isProxySession } from "@/lib/device-signing/own-profile-session";

describe("isProxySession", () => {
  it.each([
    ["acts for another profile", "author", "own", undefined, true],
    ["acts as its own profile", "own", "own", undefined, false],
    ["has no role", null, "own", undefined, false],
    ["doesn't know its profile yet", "author", null, undefined, false],
    ["knows its profile only from this browser", "author", null, "own", true],
    [
      "knows its profile only from this browser, as its own",
      "own",
      null,
      "own",
      false,
    ],
  ])(
    "tells a session that %s",
    (_label, role, profileId, fallback, isProxy) => {
      mockAccounts = [{ address: ADDRESS, role, profileId }];
      expect(isProxySession(ADDRESS, fallback)).toBe(isProxy);
    }
  );

  it("matches the wallet in any letter case", () => {
    mockAccounts = [
      { address: ADDRESS.toUpperCase(), role: "author", profileId: "own" },
    ];
    expect(isProxySession(ADDRESS)).toBe(true);
  });

  it("takes no wallet it doesn't hold for a proxy", () => {
    mockAccounts = [];
    expect(isProxySession(ADDRESS, "own")).toBe(false);
  });
});
