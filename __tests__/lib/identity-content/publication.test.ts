import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import {
  AUTH_STORAGE_KEYS,
  type ConnectedWalletAccount,
} from "@/services/auth/auth.utils";
import { fakeJwt } from "@/__tests__/helpers/fakeJwt";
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
jest.mock("@/config/devAuth", () => ({ isDevAuthEnabled: () => false }));

const wallet = "0x00000000000000000000000000000000000000aB";
const profileId = "owner-profile";
const account = {
  address: wallet.toLowerCase(),
  role: profileId,
  profileId,
  jwt: fakeJwt({ sub: wallet, role: profileId }),
};

function signIn(session: Partial<ConnectedWalletAccount> = {}) {
  localStorage.setItem(
    AUTH_STORAGE_KEYS.accounts,
    JSON.stringify([{ ...account, ...session }])
  );
}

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
  jest.resetAllMocks();
  jest.spyOn(chainGateway, "getIdentityByWallet").mockResolvedValue(identity);
  signIn();
  get.mockResolvedValue({ images: true, documents: true });
  post.mockResolvedValue({
    status: "stored",
    cid: cid.text,
    size: bytes.length,
    content_type: "image/webp",
  });
});
afterEach(() => {
  localStorage.removeItem(AUTH_STORAGE_KEYS.accounts);
  jest.restoreAllMocks();
});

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
it("stores the preview when the role is the wallet's own profile ID", async () => {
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
  expect(post).toHaveBeenCalledTimes(1);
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
it("stops if capabilities change or the image is not a preview", async () => {
  get.mockResolvedValueOnce({ images: false, documents: true });
  await expect(pinImage(context, bytes)).rejects.toThrow();
  await expect(
    pinImage(context, new TextEncoder().encode("<svg/>"))
  ).rejects.toThrow();
  expect(post).not.toHaveBeenCalled();
});

it("accepts a legacy session without a role for the same wallet", async () => {
  signIn({ role: null, jwt: fakeJwt({ sub: wallet }) });
  await expect(pinImage(context, bytes)).resolves.toBe(cid.text);
});

it("rechecks the active wallet after the capability request", async () => {
  get.mockImplementationOnce(async () => {
    localStorage.setItem(
      AUTH_STORAGE_KEYS.accounts,
      JSON.stringify([{ ...account, address: "0x99" }, account])
    );
    return { images: true, documents: true };
  });
  await expect(pinImage(context, bytes)).rejects.toThrow(/Sign in/);
  expect(post).not.toHaveBeenCalled();
});

it.each([
  ["proxy", { role: "other", jwt: fakeJwt({ sub: wallet, role: "other" }) }],
  ["stored proxy role", { role: "other" }],
  ["proxy token", { jwt: fakeJwt({ sub: wallet, role: "other" }) }],
  [
    "different token wallet",
    { jwt: fakeJwt({ sub: "0x99", role: profileId }) },
  ],
  ["missing profile", { profileId: null }],
  ["missing token", { jwt: null }],
] as const)(
  "blocks image and document uploads with a %s",
  async (_, session) => {
    signIn(session);
    await expect(pinImage(context, bytes)).rejects.toThrow(/Sign in/);
    await expect(pinProfile(context, bytes, cid.hex)).rejects.toThrow(
      /Sign in/
    );
    expect(post).not.toHaveBeenCalled();
  }
);
