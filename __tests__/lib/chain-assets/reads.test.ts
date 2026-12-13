/**
 * @jest-environment node
 */
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  controls,
  HELD_PAGE,
  readHeldAmount,
  readHeldTokens,
  readIssuableTokens,
  readIssuer,
  readToken,
  readTokenCreateFee,
  type TokenFacts,
} from "@/lib/chain-assets/reads";

/**
 * The token screens' chain reads, each fed the answer the 6529 validator's
 * API gives at 0d5bd14f (chain-api reads.rs `asset`, `wallet_assets` and
 * the identity view; draft.rs ops_json's assetCreateFee): u128 figures as
 * decimal strings, a missing controller or creator as null.
 */

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;
const word = (byte: string) => `0x${byte.repeat(32)}`;
const MADE = word("0a");
const OTHER = word("0b");
const FAKE = word("c6");
const IDENTITY = word("11");
const MERGED = word("12");
const WALLET = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b";
const SECOND = "0x6b2e9d4c1a8f7e3d5c0b9a2f4e6d8c1b3a5f7e20";

/** reads.rs `asset` for a created token, as its test writes it. */
const tokenAnswer = (over: Readonly<Record<string, unknown>> = {}) => ({
  assetId: MADE,
  kind: 2,
  kindName: "created",
  symbol: "MEME",
  decimals: 18,
  cap: "1000",
  issued: "100",
  burned: "5",
  supply: "95",
  controller: IDENTITY,
  creator: IDENTITY,
  createdMs: 1_800_000_000_000,
  metadataCid: "0x010203",
  number: 2,
  testAsset: false,
  ...over,
});

const heldRow = (
  assetId: string,
  amount: string,
  kind: number | null = 2,
  decimals: number | null = 6
) => ({
  assetId,
  amount,
  kind,
  kindName: kind === null ? null : "created",
  symbol: kind === null ? null : "TKN",
  decimals: kind === null ? null : decimals,
});

beforeEach(() => get.mockReset());

describe("GET /v1/assets/{id}", () => {
  it("reads a token's record with its own decimal places and figures", async () => {
    get.mockResolvedValue(tokenAnswer({ decimals: 2 }));
    const token = await readToken(MADE.toUpperCase().replace("0X", "0x"));
    expect(token).toEqual({
      assetId: MADE,
      kind: 2,
      symbol: "MEME",
      decimals: 2,
      cap: 1000n,
      issued: 100n,
      burned: 5n,
      controller: IDENTITY,
      creator: IDENTITY,
      createdMs: 1_800_000_000_000,
      testAsset: false,
    });
    expect(get).toHaveBeenCalledWith(`/v1/assets/${MADE}`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
  });

  it("reads the currency's missing controller and creator as null", async () => {
    get.mockResolvedValue(
      tokenAnswer({
        assetId: FAKE,
        kind: 1,
        kindName: "currency",
        symbol: "FAKE6529",
        controller: null,
        creator: null,
        createdMs: null,
        metadataCid: null,
      })
    );
    const token = await readToken(FAKE);
    expect(token).toMatchObject({
      kind: 1,
      controller: null,
      creator: null,
      createdMs: null,
    });
  });

  it("is null for no such token, and asks nothing for an ID that isn't one", async () => {
    get.mockResolvedValue(null);
    expect(await readToken(OTHER)).toBeNull();
    get.mockClear();
    expect(await readToken("0x12")).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("is unknown for an answer that doesn't fit or no answer", async () => {
    for (const bad of [
      tokenAnswer({ decimals: 19 }),
      tokenAnswer({ decimals: "18" }),
      tokenAnswer({ cap: 1000 }),
      tokenAnswer({ issued: "-1" }),
      tokenAnswer({ burned: "101" }),
      tokenAnswer({ controller: "0x12" }),
      tokenAnswer({ symbol: null }),
      tokenAnswer({ kind: "2" }),
      [],
      "x",
    ]) {
      get.mockResolvedValue(bad);
      expect(await readToken(MADE)).toBe("unknown");
    }
    get.mockRejectedValue(new Error("down"));
    expect(await readToken(MADE)).toBe("unknown");
  });

  it("reads a test token as one", async () => {
    get.mockResolvedValue(tokenAnswer({ testAsset: true }));
    expect(await readToken(MADE)).toMatchObject({ testAsset: true });
  });
});

describe("GET /v1/assets/by-wallet/{a}", () => {
  it("reads each row in its asset's base units, with a row the chain has no record for", async () => {
    get.mockResolvedValue([heldRow(MADE, "95"), heldRow(OTHER, "7", null)]);
    const held = await readHeldTokens(WALLET.toUpperCase().replace("0X", "0x"));
    expect(held).toEqual({
      rows: [
        { assetId: MADE, amount: 95n, kind: 2, symbol: "TKN", decimals: 6 },
        {
          assetId: OTHER,
          amount: 7n,
          kind: null,
          symbol: null,
          decimals: null,
        },
      ],
      partial: false,
    });
    expect(get).toHaveBeenCalledWith(`/v1/assets/by-wallet/${WALLET}`, {
      signal: undefined,
      query: { at: "head", limit: HELD_PAGE },
      nullOn404: true,
    });
  });

  it("says a full page may not be all the wallet holds", async () => {
    get.mockResolvedValue(
      Array.from({ length: HELD_PAGE }, (_, i) =>
        heldRow(`0x${(i + 1).toString(16).padStart(64, "0")}`, "1")
      )
    );
    const held = await readHeldTokens(WALLET);
    expect(held).toMatchObject({ partial: true });
  });

  it("is unknown for a row that doesn't fit, a bad address or no answer", async () => {
    get.mockResolvedValue([heldRow(MADE, "95"), { assetId: MADE, amount: 5 }]);
    expect(await readHeldTokens(WALLET)).toBe("unknown");
    get.mockResolvedValue({ rows: [] });
    expect(await readHeldTokens(WALLET)).toBe("unknown");
    get.mockRejectedValue(new Error("down"));
    expect(await readHeldTokens(WALLET)).toBe("unknown");
    get.mockClear();
    expect(await readHeldTokens("0x12")).toBe("unknown");
    expect(get).not.toHaveBeenCalled();
  });

  it("is unknown for a list that names one token twice, in any case", async () => {
    get.mockResolvedValue([heldRow(MADE, "95"), heldRow(OTHER, "7")]);
    expect(await readHeldTokens(WALLET)).not.toBe("unknown");
    get.mockResolvedValue([
      heldRow(MADE, "95"),
      heldRow(OTHER, "7"),
      heldRow(MADE, "3"),
    ]);
    expect(await readHeldTokens(WALLET)).toBe("unknown");
    get.mockResolvedValue([
      heldRow(MADE, "95"),
      heldRow(`0x${"0A".repeat(32)}`, "3"),
    ]);
    expect(await readHeldTokens(WALLET)).toBe("unknown");
  });
});

describe("one token's balance", () => {
  it("asks for one row starting just below the token's ID", async () => {
    get.mockResolvedValue([heldRow(MADE, "250")]);
    expect(await readHeldAmount(WALLET, MADE)).toBe(250n);
    expect(get).toHaveBeenCalledWith(`/v1/assets/by-wallet/${WALLET}`, {
      signal: undefined,
      query: {
        at: "head",
        after: `0x${"0a".repeat(31)}09`,
        limit: 1,
      },
      nullOn404: true,
    });
  });

  it("is 0 when the row after is another token or there is none", async () => {
    get.mockResolvedValue([heldRow(OTHER, "250")]);
    expect(await readHeldAmount(WALLET, MADE)).toBe(0n);
    get.mockResolvedValue([]);
    expect(await readHeldAmount(WALLET, MADE)).toBe(0n);
  });

  it("is unknown for no answer or IDs it can't ask about", async () => {
    get.mockRejectedValue(new Error("down"));
    expect(await readHeldAmount(WALLET, MADE)).toBe("unknown");
    get.mockClear();
    expect(await readHeldAmount(WALLET, word("00"))).toBe("unknown");
    expect(await readHeldAmount("0x12", MADE)).toBe("unknown");
    expect(get).not.toHaveBeenCalled();
  });
});

describe("what making a token costs", () => {
  it("reads GET /v1/ops' assetCreateFee in base units of $fake6529", async () => {
    get.mockResolvedValue({ ruleVersion: 16, assetCreateFee: "5000" });
    expect(await readTokenCreateFee()).toBe(5000n);
    expect(get).toHaveBeenCalledWith("/v1/ops", { signal: undefined });
  });

  it("is null where the chain makes no tokens, unknown where it didn't say", async () => {
    get.mockResolvedValue({ ruleVersion: 11, assetCreateFee: null });
    expect(await readTokenCreateFee()).toBeNull();
    get.mockResolvedValue({ ruleVersion: 11 });
    expect(await readTokenCreateFee()).toBe("unknown");
    get.mockResolvedValue({ assetCreateFee: 5000 });
    expect(await readTokenCreateFee()).toBe("unknown");
    get.mockRejectedValue(new Error("down"));
    expect(await readTokenCreateFee()).toBe("unknown");
  });
});

describe("the identity that issues", () => {
  const identityAnswer = (mergedFrom: unknown = [MERGED]) => ({
    principalId: IDENTITY,
    kind: "person",
    wallets: [WALLET, SECOND],
    mergedInto: null,
    mergedFrom,
  });

  it("reads its wallets and the identities merged into it", async () => {
    get.mockResolvedValue(identityAnswer());
    expect(await readIssuer(IDENTITY)).toEqual({
      wallets: [WALLET, SECOND],
      actsFor: [IDENTITY, MERGED],
    });
    expect(get).toHaveBeenCalledWith(`/v1/identities/${IDENTITY}`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
  });

  it("is null for no such identity, unknown for an answer that doesn't fit", async () => {
    get.mockResolvedValue(null);
    expect(await readIssuer(IDENTITY)).toBeNull();
    get.mockResolvedValue(identityAnswer(["0x12"]));
    expect(await readIssuer(IDENTITY)).toBe("unknown");
    get.mockRejectedValue(new Error("down"));
    expect(await readIssuer(IDENTITY)).toBe("unknown");
  });

  it("controls a token whose controller it is or acts for, never a fixed one", () => {
    const token = (controller: string | null): TokenFacts => ({
      assetId: MADE as `0x${string}`,
      kind: 2,
      symbol: "MEME",
      decimals: 0,
      cap: 10n,
      issued: 1n,
      burned: 0n,
      controller: controller as `0x${string}` | null,
      creator: null,
      createdMs: null,
      testAsset: false,
    });
    expect(controls(token(IDENTITY), [IDENTITY])).toBe(true);
    expect(controls(token(MERGED), [IDENTITY.toUpperCase(), MERGED])).toBe(
      true
    );
    expect(controls(token(OTHER), [IDENTITY, MERGED])).toBe(false);
    expect(controls(token(null), [IDENTITY])).toBe(false);
  });
});

describe("the tokens an identity can issue more of", () => {
  it("reads each created token its wallets hold, once, and keeps those it controls with room", async () => {
    const answers: Record<string, unknown> = {
      [`/v1/assets/by-wallet/${WALLET}`]: [
        heldRow(FAKE, "9", 1),
        heldRow(MADE, "1"),
        heldRow(word("0c"), "1"),
      ],
      [`/v1/assets/by-wallet/${SECOND}`]: [
        heldRow(MADE, "2"),
        heldRow(word("0d"), "1"),
        heldRow(word("0e"), "1"),
        heldRow(word("0f"), "1"),
      ],
      [`/v1/assets/${MADE}`]: tokenAnswer(),
      // Merged into the identity: it acts for its controller.
      [`/v1/assets/${word("0c")}`]: tokenAnswer({
        assetId: word("0c"),
        controller: MERGED,
      }),
      // Someone else's, a fixed supply's, a full cap's.
      [`/v1/assets/${word("0d")}`]: tokenAnswer({
        assetId: word("0d"),
        controller: OTHER,
      }),
      [`/v1/assets/${word("0e")}`]: tokenAnswer({
        assetId: word("0e"),
        controller: null,
      }),
      [`/v1/assets/${word("0f")}`]: tokenAnswer({
        assetId: word("0f"),
        issued: "1000",
      }),
    };
    get.mockImplementation((path: string) => Promise.resolve(answers[path]));
    const issuer = {
      wallets: [WALLET, SECOND] as `0x${string}`[],
      actsFor: [IDENTITY, MERGED] as `0x${string}`[],
    };
    const found = await readIssuableTokens(issuer);
    expect(
      found === "unknown" ? found : found.tokens.map((t) => t.assetId)
    ).toEqual([MADE, word("0c")]);
    expect(found).toMatchObject({ partial: false });
    const asked = get.mock.calls.map(([path]) => path as string);
    expect(asked.filter((p) => p === `/v1/assets/${MADE}`)).toHaveLength(1);
    expect(asked).not.toContain(`/v1/assets/${FAKE}`);
    // Past `most` created tokens, the rest go unread and it says so.
    get.mockClear();
    expect(await readIssuableTokens(issuer, undefined, 2)).toMatchObject({
      tokens: [{ assetId: MADE }, { assetId: word("0c") }],
      partial: true,
    });
    expect(
      get.mock.calls.filter(([path]) => !String(path).includes("by-wallet"))
    ).toHaveLength(2);
  });

  it("leaves out a test token", async () => {
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path.includes("by-wallet")
          ? [heldRow(MADE, "1")]
          : tokenAnswer({ testAsset: true })
      )
    );
    expect(
      await readIssuableTokens({
        wallets: [WALLET] as `0x${string}`[],
        actsFor: [IDENTITY] as `0x${string}`[],
      })
    ).toEqual({ tokens: [], partial: false });
  });

  it("says a full page of a wallet's tokens may leave some out", async () => {
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path.includes("by-wallet")
          ? Array.from({ length: HELD_PAGE }, (_, i) =>
              heldRow(`0x${(i + 1).toString(16).padStart(64, "0")}`, "1", 1)
            )
          : null
      )
    );
    expect(
      await readIssuableTokens({
        wallets: [WALLET] as `0x${string}`[],
        actsFor: [IDENTITY] as `0x${string}`[],
      })
    ).toEqual({ tokens: [], partial: true });
  });

  it("is unknown when any wallet or token read fails", async () => {
    get.mockImplementation((path: string) =>
      path.includes("by-wallet")
        ? Promise.resolve([heldRow(MADE, "1")])
        : Promise.reject(new Error("down"))
    );
    const issuer = {
      wallets: [WALLET] as `0x${string}`[],
      actsFor: [IDENTITY] as `0x${string}`[],
    };
    expect(await readIssuableTokens(issuer)).toBe("unknown");
    get.mockRejectedValue(new Error("down"));
    expect(await readIssuableTokens(issuer)).toBe("unknown");
  });
});
