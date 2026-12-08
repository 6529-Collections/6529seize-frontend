import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { checkChainSigner } from "@/lib/chain-identity/signerCheck";

const OWN = "0x1111111111111111111111111111111111111111";
const OWN_SECOND = "0x2222222222222222222222222222222222222222";
const OTHER = "0x00000000000000000000000000000000000000bb";

const signedIn = {
  handle: "alice",
  display: "alice",
  primary_wallet: OWN,
  wallets: [
    { wallet: OWN, display: "alice.eth", tdh: 1 },
    { wallet: OWN_SECOND, display: OWN_SECOND, tdh: 0 },
  ],
} as unknown as ApiIdentity;

const check = (
  scope: Partial<Parameters<typeof checkChainSigner>[1]>
): unknown => {
  try {
    return checkChainSigner("en-US", {
      wallet: OWN,
      identity: signedIn,
      loadingIdentity: false,
      actingAsProxy: false,
      ...scope,
    });
  } catch (error) {
    return error;
  }
};

/** The refusal's name, wording and values, or the wallet that passed. */
const outcome = (value: unknown) =>
  value instanceof ChainOperationError
    ? {
        reason: value.reason,
        name: value.resultName,
        message: value.message,
        values: value.values,
      }
    : value;

describe("checkChainSigner", () => {
  it("passes any of the signed-in identity's wallets, in any letter case", () => {
    expect(check({})).toBe(OWN);
    expect(check({ wallet: OWN_SECOND })).toBe(OWN_SECOND);
    const upper = `0x${OWN_SECOND.slice(2).toUpperCase()}` as `0x${string}`;
    expect(check({ wallet: upper })).toBe(upper);
  });

  it("passes the primary wallet when the identity lists no wallets", () => {
    const bare = { ...signedIn, wallets: undefined } as unknown as ApiIdentity;
    expect(check({ identity: bare })).toBe(OWN);
  });

  it("refuses another identity's wallet, naming the wallet and the signed-in handle", () => {
    expect(outcome(check({ wallet: OTHER }))).toEqual({
      reason: "signer_mismatch",
      name: "OTHER_IDENTITY_WALLET",
      message:
        "Your wallet is on 0x0000…00bb, which isn't one of alice's wallets. Switch your wallet to one of alice's, then try again.",
      values: { wallet: "0x0000…00bb", handle: "alice" },
    });
  });

  it.each([null, ""])(
    "names an identity whose handle is %p by what the site shows for it",
    (handle) => {
      const unnamed = {
        ...signedIn,
        handle,
        display: "alice.eth",
      } as ApiIdentity;
      expect(
        outcome(check({ wallet: OTHER, identity: unnamed }))
      ).toMatchObject({
        name: "OTHER_IDENTITY_WALLET",
        values: { wallet: "0x0000…00bb", handle: "alice.eth" },
      });
    }
  );

  it("reads the identity's wallets as auth does, ignoring spaces around them", () => {
    const spaced = {
      ...signedIn,
      primary_wallet: ` ${OWN} `,
      wallets: [{ wallet: ` ${OWN_SECOND}`, display: OWN_SECOND, tdh: 0 }],
    } as ApiIdentity;
    expect(check({ identity: spaced })).toBe(OWN);
    expect(check({ identity: spaced, wallet: OWN_SECOND })).toBe(OWN_SECOND);
  });

  it("refuses a proxy, even with one of the identity's own wallets", () => {
    expect(outcome(check({ actingAsProxy: true }))).toEqual({
      reason: "signer_mismatch",
      name: "PROXY_ACTIVE",
      message:
        "A proxy can't act on the 6529 Network. Switch back to your own identity, then try again.",
      values: {},
    });
  });

  it("refuses when no wallet is connected", () => {
    expect(outcome(check({ wallet: undefined }))).toEqual({
      reason: "signer_mismatch",
      name: "NO_WALLET",
      message: "Connect your wallet to act on the 6529 Network.",
      values: {},
    });
  });

  it("asks to sign in only once the identity has loaded and there is none", () => {
    expect(outcome(check({ identity: null }))).toMatchObject({
      name: "NOT_SIGNED_IN",
      message: "Sign in to 6529.io, then try again.",
    });
    expect(
      outcome(check({ identity: null, loadingIdentity: true }))
    ).toMatchObject({
      name: "IDENTITY_LOADING",
      message: "Your identity is still loading. Try again in a moment.",
    });
  });
});
