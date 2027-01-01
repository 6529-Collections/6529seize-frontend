import { getProfileHref } from "@/app/join/journeyIdentity";
import { getProfileSetupHref } from "@/components/user/utils/set-up-profile/UserSetUpProfileCta";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

const ADDRESS = "0x00000000000000000000000000000000000000AA";

describe("Join and profile setup hrefs (#5773)", () => {
  it("sends a new wallet without a profile to /network/identity when chain identities are active", () => {
    expect(getProfileHref(null, ADDRESS)).toBe("/network/identity");
    expect(getProfileHref(null, ADDRESS, true)).toBe("/network/identity");
    expect(
      getProfileSetupHref({ address: ADDRESS, chainIdentityActive: true })
    ).toBe("/network/identity");
  });

  it("does not send a disconnected visitor back to the home page when chain identities are active", () => {
    expect(getProfileHref(null, undefined)).toBe("/network/identity");
    expect(getProfileHref(null, undefined, false)).toBe("/");
  });

  it("preserves legacy wallet path when chain identities are inactive", () => {
    expect(getProfileHref(null, ADDRESS, false)).toBe(
      "/0x00000000000000000000000000000000000000aa"
    );
    expect(
      getProfileSetupHref({ address: ADDRESS, chainIdentityActive: false })
    ).toBe("/0x00000000000000000000000000000000000000aa");
  });

  it("links an existing profile to its own route", () => {
    const profile = {
      handle: "Alice",
      normalised_handle: "alice",
      primary_wallet: ADDRESS,
    } as ApiIdentity;
    expect(getProfileHref(profile, ADDRESS, true)).toBe("/alice");
  });
});
