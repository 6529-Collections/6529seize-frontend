/**
 * @jest-environment node
 */
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  readIdentityContent,
  type IdentityContent,
} from "@/lib/identity-content/profileContent";
import { readServerIdentityContent } from "@/lib/identity-content/serverContent";

jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: jest.fn(() => "https://gateway.example"),
}));
jest.mock("@/lib/identity-content/profileContent", () => ({
  readIdentityContent: jest.fn(),
}));

// Made up for the test.
const WALLET = `0x${"4e".repeat(20)}`;
const PROFILE = { primary_wallet: WALLET.toUpperCase() } as ApiIdentity;
const IDENTITY = { principalId: `0x${"6e".repeat(32)}` } as ChainIdentity;
const CONTENT: IdentityContent = {
  about: "Northern skies.",
  picture: null,
  bannerImage: null,
  bannerColors: null,
  website: null,
  imported: false,
};

describe("readServerIdentityContent", () => {
  const byWallet = jest.spyOn(chainGateway, "getIdentityByWallet");
  afterEach(() => {
    byWallet.mockReset();
    jest.mocked(readIdentityContent).mockReset();
  });

  it("reads the document the identity's wallet names on the chain", async () => {
    byWallet.mockResolvedValue(IDENTITY);
    jest.mocked(readIdentityContent).mockResolvedValue(CONTENT);
    await expect(readServerIdentityContent(PROFILE)).resolves.toBe(CONTENT);
    expect(byWallet).toHaveBeenCalledWith(WALLET, expect.any(AbortSignal));
    expect(readIdentityContent).toHaveBeenCalledWith(
      IDENTITY,
      expect.any(AbortSignal)
    );
  });

  it("reads nothing without a gateway or a wallet", async () => {
    jest.mocked(getChainGatewayUrl).mockReturnValueOnce(null);
    await expect(readServerIdentityContent(PROFILE)).resolves.toBeNull();
    await expect(
      readServerIdentityContent({
        primary_wallet: null,
      } as unknown as ApiIdentity)
    ).resolves.toBeNull();
    expect(byWallet).not.toHaveBeenCalled();
  });

  it("gives nothing when a read fails, and the browser reads it later", async () => {
    byWallet.mockRejectedValue(new Error("The gateway is busy."));
    await expect(readServerIdentityContent(PROFILE)).resolves.toBeNull();
    byWallet.mockResolvedValue(IDENTITY);
    jest
      .mocked(readIdentityContent)
      .mockRejectedValue(new Error("The store is busy."));
    await expect(readServerIdentityContent(PROFILE)).resolves.toBeNull();
  });

  it("stops waiting after 1.2 s", async () => {
    let signal: AbortSignal | undefined;
    byWallet.mockImplementation(
      (_, given) =>
        new Promise((_resolve, reject) => {
          signal = given;
          given?.addEventListener("abort", () => reject(given.reason));
        })
    );
    const read = readServerIdentityContent(PROFILE);
    await expect(read).resolves.toBeNull();
    expect(signal?.aborted).toBe(true);
  });
});
