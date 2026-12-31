import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { checkChainSigner } from "@/lib/chain-identity/signerCheck";
import { isIdentityWallet } from "@/lib/chain-identity/identityWallets";
import type { Hex } from "viem";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

const IDENTITY: ApiIdentity = {
  primary_wallet: "0xAAAA000000000000000000000000000000000001",
  wallets: [{ wallet: "0xaaaa000000000000000000000000000000000002" }],
} as unknown as ApiIdentity;

describe("the two wallet reads a proxy TDH grant depends on", () => {
  it("both pass for the identity's primary wallet", () => {
    const wallet = "0xaaaa000000000000000000000000000000000001" as Hex;
    expect(isIdentityWallet(IDENTITY, wallet)).toBe(true);
    expect(
      checkChainSigner("en-US", {
        wallet,
        identity: IDENTITY,
        loadingIdentity: false,
        actingAsProxy: false,
      })
    ).toBe(wallet);
  });

  it("both pass for a secondary wallet, in any letter case", () => {
    const wallet = "0xAAAA000000000000000000000000000000000002" as Hex;
    expect(isIdentityWallet(IDENTITY, wallet)).toBe(true);
    expect(
      checkChainSigner("en-US", {
        wallet,
        identity: IDENTITY,
        loadingIdentity: false,
        actingAsProxy: false,
      })
    ).toBe(wallet);
  });

  it("both refuse a wallet that is not the identity's", () => {
    const wallet = "0xbbbb000000000000000000000000000000000009" as Hex;
    expect(isIdentityWallet(IDENTITY, wallet)).toBe(false);
    expect(() =>
      checkChainSigner("en-US", {
        wallet,
        identity: IDENTITY,
        loadingIdentity: false,
        actingAsProxy: false,
      })
    ).toThrow(expect.objectContaining({ resultName: "OTHER_IDENTITY_WALLET" }));
  });

  it("refuses a proxy even when the wallet is one of the identity's own", () => {
    expect(() =>
      checkChainSigner("en-US", {
        wallet: "0xaaaa000000000000000000000000000000000001" as Hex,
        identity: IDENTITY,
        loadingIdentity: false,
        actingAsProxy: true,
      })
    ).toThrow(expect.objectContaining({ resultName: "PROXY_ACTIVE" }));
  });

  it("refuses with NO_WALLET when no wallet is connected at all", () => {
    expect(() =>
      checkChainSigner("en-US", {
        wallet: undefined,
        identity: IDENTITY,
        loadingIdentity: false,
        actingAsProxy: false,
      })
    ).toThrow(expect.objectContaining({ resultName: "NO_WALLET" }));
  });

  it("refuses a wallet that only looks connected to the form", () => {
    // The form's gate and the signer's check read the wallet from two
    // different places. A wallet that satisfies the form must also satisfy
    // the signer, or the grant stops between the two without a reason.
    const formSeesWallet = isIdentityWallet(
      IDENTITY,
      "0xaaaa000000000000000000000000000000000002"
    );
    let signerRefusal: string | undefined;
    try {
      checkChainSigner("en-US", {
        wallet: undefined,
        identity: IDENTITY,
        loadingIdentity: false,
        actingAsProxy: false,
      });
    } catch (error) {
      signerRefusal = (error as { resultName?: string }).resultName;
    }
    expect(formSeesWallet).toBe(true);
    expect(signerRefusal).toBe("NO_WALLET");
  });
});

// The env override helper needs a reset so it cannot leak into other files.
afterEach(() => setTestPublicEnv({}));
