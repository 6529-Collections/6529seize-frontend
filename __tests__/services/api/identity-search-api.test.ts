import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { commonApiFetch } from "@/services/api/common-api";
import { searchIdentities } from "@/services/api/identity-search-api";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

const WALLET = "0xAbCdEf0123456789aBcDeF0123456789AbCdEf01";
const MAIN_WALLET = "0x1111111111111111111111111111111111111111";
// An identity whose wallets are its main wallet and the searched one.
const OWNS_WALLET = {
  consolidation_key: `${MAIN_WALLET}-${WALLET.toLowerCase()}`,
};

function identity(overrides: Partial<ApiIdentity> = {}): ApiIdentity {
  return {
    id: "profile-1",
    chain_id: "chain-1",
    handle: "Alice",
    normalised_handle: "alice",
    pfp: "https://example.com/alice.png",
    cic: 7,
    rep: 3,
    level: 42,
    tdh: 1000,
    display: "alice.eth",
    primary_wallet: MAIN_WALLET,
    consolidation_key: MAIN_WALLET,
    ...overrides,
  } as ApiIdentity;
}

describe("identity search API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(commonApiFetch).mockResolvedValue([]);
  });

  it("asks GET /identities for ten matches of the trimmed text", async () => {
    const signal = new AbortController().signal;

    await searchIdentities({ search: "  ali  ", signal });

    expect(commonApiFetch).toHaveBeenCalledWith({
      endpoint: "identities",
      params: { search: "ali", limit: "10" },
      signal,
    });
  });

  it("asks for profile owners only when told to", async () => {
    await searchIdentities({ search: "ali", onlyProfileOwners: true });

    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { search: "ali", limit: "10", only_profile_owners: "true" },
      })
    );
  });

  it.each([null, undefined, "", "ab", " ab ", "a".repeat(101)])(
    "finds nothing and sends no request for %p",
    async (search) => {
      await expect(searchIdentities({ search })).resolves.toEqual([]);

      expect(commonApiFetch).not.toHaveBeenCalled();
    }
  );

  it("searches text of exactly 100 characters", async () => {
    await searchIdentities({ search: "a".repeat(100) });

    expect(commonApiFetch).toHaveBeenCalledTimes(1);
  });

  it("shows a text match by its handle and gives its main wallet", async () => {
    jest.mocked(commonApiFetch).mockResolvedValue([identity()]);

    await expect(searchIdentities({ search: "ali" })).resolves.toEqual([
      {
        profile_id: "profile-1",
        chain_id: "chain-1",
        handle: "Alice",
        normalised_handle: "alice",
        primary_wallet: "0x1111111111111111111111111111111111111111",
        display: "Alice",
        tdh: 1000,
        level: 42,
        cic_rating: 7,
        wallet: "0x1111111111111111111111111111111111111111",
        pfp: "https://example.com/alice.png",
      },
    ]);
  });

  it("shows a text match without a handle by its wallets' names", async () => {
    jest
      .mocked(commonApiFetch)
      .mockResolvedValue([
        identity({ id: null, handle: null, normalised_handle: null }),
        identity({ id: null, handle: null, display: "" }),
      ]);

    const results = await searchIdentities({ search: "ali" });

    expect(results.map((result) => result.display)).toEqual([
      "alice.eth",
      "0x1111111111111111111111111111111111111111",
    ]);
    expect(results[0]?.profile_id).toBeNull();
  });

  it("gives a wallet search the searched wallet and the wallets' names", async () => {
    jest
      .mocked(commonApiFetch)
      .mockResolvedValue([
        identity(OWNS_WALLET),
        identity({ ...OWNS_WALLET, display: "" }),
      ]);

    const results = await searchIdentities({ search: WALLET });

    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({ params: { search: WALLET, limit: "10" } })
    );
    expect(results.map(({ wallet, display }) => ({ wallet, display }))).toEqual(
      [
        { wallet: WALLET.toLowerCase(), display: "alice.eth" },
        { wallet: WALLET.toLowerCase(), display: WALLET.toLowerCase() },
      ]
    );
  });

  it.each<[string, Partial<ApiIdentity>]>([
    ["its main wallet", { primary_wallet: WALLET }],
    ["its consolidation key", OWNS_WALLET],
    ["its wallet list", { wallets: [{ wallet: WALLET, display: "", tdh: 0 }] }],
  ])(
    "keeps a wallet search result that owns the wallet by %s",
    async (_, own) => {
      jest.mocked(commonApiFetch).mockResolvedValue([identity(own)]);

      const results = await searchIdentities({ search: WALLET });

      expect(results.map((result) => result.wallet)).toEqual([
        WALLET.toLowerCase(),
      ]);
    }
  );

  it("leaves out of a wallet search the identities that do not own the wallet", async () => {
    jest
      .mocked(commonApiFetch)
      .mockResolvedValue([identity(), identity({ id: "profile-2" })]);

    await expect(searchIdentities({ search: WALLET })).resolves.toEqual([]);
  });
});
