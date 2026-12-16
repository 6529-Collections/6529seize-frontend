import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import { getWalletRole, getWalletAddress } from "@/services/auth/auth.utils";
import {
  pinImage,
  pinProfile,
  profileCapabilities,
  checkCurrentProfile,
} from "@/lib/identity-content/publication";
import { contentCidOf } from "@/lib/identity-content/contentCid";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  commonApiPost: jest.fn(),
  getStructuredApiErrorStatus: (error: { status: number }) => error.status,
}));
jest.mock("@/services/auth/auth.utils", () => ({
  getWalletAddress: jest.fn(),
  getWalletRole: jest.fn(),
}));

const wallet = "0x0000000000000000000000000000000000000055";
const identity = {
  principalId: "0x" + "77".repeat(32),
  profile: { version: 1, docCid: "0x01551220" + "66".repeat(32) },
} as unknown as ChainIdentity;
const context = { wallet, identity, locale: "en-US" } as const;
const bytes = new TextEncoder().encode("RIFF0000WEBP-test");
const cid = contentCidOf(bytes);
const post = jest.mocked(commonApiPost);
const get = jest.mocked(commonApiFetch);
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(chainGateway, "getIdentityByWallet").mockResolvedValue(identity);
  jest.mocked(getWalletAddress).mockReturnValue(wallet);
  jest.mocked(getWalletRole).mockReturnValue(null);
  get.mockResolvedValue({ images: true, documents: true });
  post.mockResolvedValue({
    status: "stored",
    cid: cid.text,
    size: bytes.length,
    content_type: "image/webp",
  });
});
afterEach(() => jest.restoreAllMocks());

it("only enables images for an affirmative response on both services", async () => {
  for (const flags of [
    { images: true },
    { images: "true", documents: true },
    { documents: true },
    {},
  ]) {
    get.mockResolvedValueOnce(flags);
    expect((await profileCapabilities()).images).toBe(false);
  }
  expect(post).not.toHaveBeenCalled();
});
it("stores the explicit preview bytes and verifies the response", async () => {
  await expect(pinImage(context, bytes)).resolves.toBe(cid.text);
  expect(post).toHaveBeenCalledWith({
    errorMode: "structured",
    endpoint: "identity-content/images",
    body: {
      content_type: "image/webp",
      data: Buffer.from(bytes).toString("base64"),
    },
  });
});
it.each([429, 503])(
  "reports a manual retry and starts the upload cooldown on %s",
  async (status) => {
    const onStoreEnd = jest.fn();
    post.mockRejectedValueOnce({ status });
    await expect(
      pinProfile({ ...context, onStoreEnd }, bytes, cid.hex)
    ).rejects.toMatchObject({ resultName: "STORE_UNAVAILABLE" });
    expect(post).toHaveBeenCalledTimes(1);
    expect(onStoreEnd).toHaveBeenCalledTimes(1);
  }
);

it("requires both CID forms on the same signed document", async () => {
  await expect(pinProfile(context, bytes, cid.hex)).rejects.toThrow(/verify/);
  post.mockResolvedValueOnce({
    status: "stored",
    cid: cid.text,
    cid_hex: cid.hex,
    size: bytes.length,
  });
  await expect(pinProfile(context, bytes, cid.hex)).resolves.toBeUndefined();
  expect(post).toHaveBeenLastCalledWith({
    errorMode: "structured",
    endpoint: "identity-content/documents",
    body: { data: Buffer.from(bytes).toString("base64") },
  });
});
it.each([
  { status: "held" },
  { status: "stored", cid: cid.text, size: 0, content_type: "image/webp" },
  {
    status: "stored",
    cid: "another",
    size: bytes.length,
    content_type: "image/webp",
  },
  {
    status: "stored",
    cid: cid.text,
    size: bytes.length,
    content_type: "image/gif",
  },
])("stops before signing after an unverified upload %o", async (result) => {
  post.mockResolvedValueOnce(result);
  await expect(pinImage(context, bytes)).rejects.toThrow();
});
it("rejects a stale wallet or changed version, even after review", async () => {
  jest
    .mocked(chainGateway.getIdentityByWallet)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({
      ...identity,
      profile: { ...identity.profile!, version: 2 },
    });
  await expect(checkCurrentProfile(context)).rejects.toThrow(/changed/);
  await expect(pinImage(context, bytes)).rejects.toThrow(/changed/);
  expect(post).not.toHaveBeenCalled();
});
it("stops if capabilities change, the image is not a preview, or the user switched to a proxy", async () => {
  get.mockResolvedValueOnce({ images: false, documents: true });
  await expect(pinImage(context, bytes)).rejects.toThrow();
  await expect(
    pinImage(context, new TextEncoder().encode("<svg/>"))
  ).rejects.toThrow();
  jest.mocked(getWalletRole).mockReturnValue("proxy");
  await expect(pinImage(context, bytes)).rejects.toThrow();
  expect(post).not.toHaveBeenCalled();
});
