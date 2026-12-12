/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import {
  checkTokenCreate,
  roomOf,
  symbolProblem,
  tokenBurnAmountGuard,
  tokenBurnGuard,
  tokenCreateFeeGuard,
  tokenMintAmountGuard,
  tokenMintGuard,
  type TokenCreateInput,
} from "@/lib/chain-assets/guards";
import { burnPicks, mintPicks, shortTokenId } from "@/lib/chain-assets/pickers";
import type { TokenFacts } from "@/lib/chain-assets/reads";
import { refusalKey } from "@/lib/chain-transactions/records/index";
import { TRANSFER_PARAMS } from "@/lib/chain/codec/transferRules";

/**
 * The token screens' checks before any draft, against the chain's own
 * rules (chain-tx `asset_ops.rs` check_create; chain-exec
 * `handlers/asset.rs` create, mint and burn), and the rows their pickers
 * offer. A refusal the page sees says the record's own words for it.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const word = (byte: string) => `0x${byte.repeat(32)}` as Hex;
const IDENTITY = word("11");
const MERGED = word("12");
const OTHER = word("13");

const token = (over: Partial<TokenFacts> = {}): TokenFacts => ({
  assetId: word("0a"),
  kind: 2,
  symbol: "MEME",
  decimals: 2,
  cap: 1000n,
  issued: 100n,
  burned: 5n,
  controller: IDENTITY,
  creator: IDENTITY,
  createdMs: null,
  testAsset: false,
  ...over,
});

const keyOf = (say: { readonly key: string } | null) => say?.key ?? null;
const mintRefusal = (name: string) =>
  `transactions.records.ASSET_MINT.refused.${name}`;
const burnRefusal = (name: string) =>
  `transactions.records.ASSET_BURN.refused.${name}`;

describe("issuing more of a token", () => {
  it("passes a created token the identity controls, with room under its cap", () => {
    expect(tokenMintGuard(token(), [IDENTITY])).toBeNull();
    expect(roomOf(token())).toBe(900n);
  });

  it("passes a token controlled by an identity merged into this one", () => {
    expect(
      tokenMintGuard(token({ controller: MERGED }), [IDENTITY, MERGED])
    ).toBeNull();
  });

  it("refuses as the chain does, in its order", () => {
    expect(keyOf(tokenMintGuard(null, [IDENTITY]))).toBe(
      mintRefusal("NOT_FOUND")
    );
    // A token that is both the currency and full says its kind first.
    expect(
      keyOf(tokenMintGuard(token({ kind: 1, issued: 1000n }), [IDENTITY]))
    ).toBe(mintRefusal("ASSET_KIND"));
    expect(
      keyOf(
        tokenMintGuard(token({ testAsset: true, controller: OTHER }), [
          IDENTITY,
        ])
      )
    ).toBe(mintRefusal("TEST_ASSET"));
    expect(
      keyOf(tokenMintGuard(token({ controller: OTHER }), [IDENTITY]))
    ).toBe(mintRefusal("NOT_AUTHORIZED_FOR_OBJECT"));
    // A fixed supply has no controller.
    expect(keyOf(tokenMintGuard(token({ controller: null }), [IDENTITY]))).toBe(
      mintRefusal("NOT_AUTHORIZED_FOR_OBJECT")
    );
    expect(keyOf(tokenMintGuard(token({ issued: 1000n }), [IDENTITY]))).toBe(
      mintRefusal("SUPPLY_CAP")
    );
  });

  it("counts burned tokens as issued: burning frees no room", () => {
    const burnedMost = token({ issued: 1000n, burned: 900n });
    expect(roomOf(burnedMost)).toBe(0n);
    expect(keyOf(tokenMintGuard(burnedMost, [IDENTITY]))).toBe(
      mintRefusal("SUPPLY_CAP")
    );
  });

  it("takes an amount up to what the cap leaves, and no more", () => {
    expect(tokenMintAmountGuard(token(), 900n)).toBeNull();
    expect(keyOf(tokenMintAmountGuard(token(), 901n))).toBe(
      mintRefusal("SUPPLY_CAP")
    );
  });
});

describe("burning a token", () => {
  it("passes a created token the wallet holds, a test token too", () => {
    expect(tokenBurnGuard(token(), 1n)).toBeNull();
    expect(tokenBurnGuard(token({ testAsset: true }), 1n)).toBeNull();
    // Burning is the holder's: the controller doesn't matter.
    expect(tokenBurnGuard(token({ controller: null }), 1n)).toBeNull();
  });

  it("refuses as the chain does", () => {
    expect(keyOf(tokenBurnGuard(null, 5n))).toBe(burnRefusal("NOT_FOUND"));
    expect(keyOf(tokenBurnGuard(token({ kind: 1 }), 5n))).toBe(
      burnRefusal("ASSET_KIND")
    );
    expect(keyOf(tokenBurnGuard(token({ kind: 4 }), 5n))).toBe(
      burnRefusal("ASSET_KIND")
    );
    expect(keyOf(tokenBurnGuard(token(), 0n))).toBe(
      burnRefusal("INSUFFICIENT_BALANCE")
    );
  });

  it("takes an amount up to what the wallet holds, and no more", () => {
    expect(tokenBurnAmountGuard(95n, 95n)).toBeNull();
    expect(keyOf(tokenBurnAmountGuard(95n, 96n))).toBe(
      burnRefusal("INSUFFICIENT_BALANCE")
    );
  });

  it("says its own words for a short balance, not the $fake6529 ones", () => {
    const key = refusalKey("ASSET_BURN", {
      code: "0x1007",
      name: "INSUFFICIENT_BALANCE",
    });
    expect(key).toBe(burnRefusal("INSUFFICIENT_BALANCE"));
    expect(messages[key ?? ""]).not.toMatch(/fake6529/);
  });
});

describe("the guards' words", () => {
  it("are the records' words for each refusal, so the screen and the record agree", () => {
    const names: readonly [string, string][] = [
      ["ASSET_CREATE", "INSUFFICIENT_BALANCE"],
      ["ASSET_MINT", "NOT_FOUND"],
      ["ASSET_MINT", "ASSET_KIND"],
      ["ASSET_MINT", "TEST_ASSET"],
      ["ASSET_MINT", "NOT_AUTHORIZED_FOR_OBJECT"],
      ["ASSET_MINT", "SUPPLY_CAP"],
      ["ASSET_BURN", "NOT_FOUND"],
      ["ASSET_BURN", "ASSET_KIND"],
      ["ASSET_BURN", "INSUFFICIENT_BALANCE"],
    ];
    for (const [op, name] of names) {
      const key = refusalKey(op, { name });
      expect(key).toBe(`transactions.records.${op}.refused.${name}`);
      expect(messages[key ?? ""]).toEqual(expect.any(String));
    }
  });
});

describe("making a token", () => {
  const input = (over: Partial<TokenCreateInput> = {}): TokenCreateInput => ({
    symbol: "MEME",
    decimals: "2",
    supply: "fixed",
    cap: "1,000",
    initial: "",
    ...over,
  });
  const problemsOf = (over: Partial<TokenCreateInput>) => {
    const check = checkTokenCreate(input(over));
    return check.ok
      ? {}
      : Object.fromEntries(
          Object.entries(check.problems).map(([field, say]) => [
            field,
            say?.key,
          ])
        );
  };

  it("makes the whole cap now for a fixed supply, in the token's own places", () => {
    expect(checkTokenCreate(input())).toEqual({
      ok: true,
      fields: {
        symbol: "MEME",
        decimals: 2,
        cap: 100_000n,
        supplyMode: 1,
        initialSupply: 100_000n,
      },
    });
  });

  it("makes what is asked now for a capped supply, none when left empty", () => {
    const capped = (initial: string) =>
      checkTokenCreate(input({ supply: "capped", decimals: "0", initial }));
    expect(capped("250")).toEqual({
      ok: true,
      fields: {
        symbol: "MEME",
        decimals: 0,
        cap: 1000n,
        supplyMode: 2,
        initialSupply: 250n,
      },
    });
    for (const none of ["", " ", "0", "0.0"]) {
      expect(capped(none)).toMatchObject({ fields: { initialSupply: 0n } });
    }
    expect(capped("1,000")).toMatchObject({
      fields: { initialSupply: 1000n },
    });
  });

  it("checks the symbol as the chain does", () => {
    expect(symbolProblem("A".repeat(11))).toBeNull();
    expect(symbolProblem("PUNK42")).toBeNull();
    expect(keyOf(symbolProblem(""))).toBe("transactions.do.token.symbol.enter");
    expect(keyOf(symbolProblem("A".repeat(12)))).toBe(
      "transactions.do.token.symbol.long"
    );
    for (const symbol of ["meme", "ME ME", "MÉME", "ME-ME", "ME_ME"]) {
      expect(keyOf(symbolProblem(symbol))).toBe(
        "transactions.do.token.symbol.letters"
      );
    }
    for (const symbol of ["6529", "X6529Y", "FAKE6529"]) {
      expect(keyOf(symbolProblem(symbol))).toBe(
        "transactions.do.token.symbol.has6529"
      );
    }
    expect(keyOf(symbolProblem("LP"))).toBe("transactions.do.token.symbol.lp");
    expect(symbolProblem("LPX")).toBeNull();
    expect(problemsOf({ symbol: "  MEME " })).toEqual({});
  });

  it("takes 0 to 18 decimal places", () => {
    expect(problemsOf({ decimals: "0" })).toEqual({});
    expect(problemsOf({ decimals: "18", cap: "1" })).toEqual({});
    for (const decimals of ["19", "", "-1", "1.5", "two", "007"]) {
      expect(problemsOf({ decimals })).toEqual({
        decimals: "transactions.do.token.decimals.range",
      });
    }
  });

  it("takes a cap of 1 base unit up to the chain's most", () => {
    const most = TRANSFER_PARAMS.MAX_AMOUNT;
    expect(
      checkTokenCreate(input({ decimals: "18", cap: "21,000,000,000" }))
    ).toMatchObject({ ok: true, fields: { cap: most } });
    expect(
      problemsOf({ decimals: "18", cap: "21000000000.000000000000000001" })
    ).toEqual({
      cap: "transactions.do.token.cap.over",
    });
    expect(problemsOf({ decimals: "0", cap: String(most + 1n) })).toEqual({
      cap: "transactions.do.token.cap.over",
    });
    expect(problemsOf({ cap: "0" })).toEqual({
      cap: "transactions.send.amount.zero",
    });
    expect(problemsOf({ cap: "0.001" })).toEqual({
      cap: "transactions.do.token.amount.smallest",
    });
  });

  it("refuses more made now than the cap", () => {
    expect(
      problemsOf({ supply: "capped", cap: "10", initial: "10.01" })
    ).toEqual({ initial: "transactions.do.token.initial.over" });
    expect(problemsOf({ supply: "capped", cap: "10", initial: "x" })).toEqual({
      initial: "transactions.send.amount.digits",
    });
  });

  it("makes none now for nothing or zero typed, however zero is written", () => {
    for (const initial of ["", "0", "000", "0.", "0.00", ".0", " 0 "]) {
      expect(
        checkTokenCreate(input({ supply: "capped", initial }))
      ).toMatchObject({ ok: true, fields: { initialSupply: 0n } });
    }
    for (const initial of [".", "0.0.0", "0.001"]) {
      expect(
        checkTokenCreate(input({ supply: "capped", initial }))
      ).toMatchObject({ ok: false });
    }
  });

  it("ignores what is typed for now with a fixed supply", () => {
    expect(problemsOf({ supply: "fixed", initial: "x" })).toEqual({});
  });

  it("gives every problem at once", () => {
    expect(
      problemsOf({ symbol: "LP", cap: "", supply: "capped", initial: "1,2" })
    ).toEqual({
      symbol: "transactions.do.token.symbol.lp",
      cap: "transactions.send.amount.enter",
      initial: "transactions.send.amount.digits",
    });
  });

  it("needs the wallet to cover what making a token costs", () => {
    expect(tokenCreateFeeGuard(0n, 0n)).toBeNull();
    expect(tokenCreateFeeGuard(500n, 500n)).toBeNull();
    expect(keyOf(tokenCreateFeeGuard(500n, 499n))).toBe(
      "transactions.records.ASSET_CREATE.refused.INSUFFICIENT_BALANCE"
    );
  });

  it("has words for every problem it names", () => {
    for (const key of [
      "transactions.do.token.symbol.enter",
      "transactions.do.token.symbol.long",
      "transactions.do.token.symbol.letters",
      "transactions.do.token.symbol.has6529",
      "transactions.do.token.symbol.lp",
      "transactions.do.token.decimals.range",
      "transactions.do.token.cap.over",
      "transactions.do.token.initial.over",
    ]) {
      expect(messages[key]).toEqual(expect.any(String));
    }
  });
});

describe("the token pickers", () => {
  const held = (
    assetId: Hex,
    symbol: string | null,
    amount: bigint,
    kind: number | null = 2,
    decimals: number | null = 2
  ) => ({ assetId, symbol, amount, kind, decimals });

  it("offers each token an identity made that the wallet holds, by symbol, then ID", () => {
    const picks = burnPicks({
      rows: [
        held(word("0f"), "ZED", 5n),
        held(word("0c"), "MEME", 150n),
        held(word("0b"), "MEME", 1n, 2, 0),
        held(word("c6"), "FAKE6529", 10n ** 18n, 1, 18),
        held(word("0d"), "LPT", 3n, 4),
        held(word("0e"), null, 3n, null, null),
        held(word("0a"), "NONE", 0n),
      ],
      partial: false,
    });
    expect(picks.map((p) => [p.assetId, p.values])).toEqual([
      [word("0b"), { amount: "1", symbol: "MEME", id: "0x0b0b…0b0b" }],
      [word("0c"), { amount: "1.5", symbol: "MEME", id: "0x0c0c…0c0c" }],
      [word("0f"), { amount: "0.05", symbol: "ZED", id: "0x0f0f…0f0f" }],
    ]);
    expect(new Set(picks.map((p) => p.label))).toEqual(
      new Set(["transactions.do.token.pick.held"])
    );
  });

  it("offers the tokens an identity can issue, with what each cap leaves", () => {
    const picks = mintPicks([
      token({ assetId: word("0b"), symbol: "ZED", issued: 1000n }),
      token({ assetId: word("0c"), symbol: "MEME", decimals: 0 }),
    ]);
    expect(picks).toEqual([
      {
        assetId: word("0c"),
        symbol: "MEME",
        decimals: 0,
        amount: 900n,
        label: "transactions.do.token.pick.room",
        values: { amount: "900", symbol: "MEME", id: "0x0c0c…0c0c" },
      },
    ]);
  });

  it("shows enough of an ID to tell two tokens of one symbol apart", () => {
    expect(shortTokenId(`0x1234${"00".repeat(28)}cdef`)).toBe("0x1234…cdef");
  });

  it("has words for each row and each help line", () => {
    for (const key of [
      "transactions.do.token.pick.held",
      "transactions.do.token.pick.room",
      "transactions.do.token.pick.more",
      "transactions.do.token.fields.symbol.help",
      "transactions.do.token.fields.decimals.help",
      "transactions.do.token.fields.cap.help",
      "transactions.do.token.fields.initialSupply.help",
      "transactions.do.tokenMint.fields.assetId.help",
      "transactions.do.tokenMint.fields.recipient.help",
      "transactions.do.tokenMint.pick.none",
      "transactions.do.tokenBurn.fields.assetId.help",
      "transactions.do.tokenBurn.pick.none",
      "transactions.do.tokenBurn.confirm",
    ]) {
      expect(messages[key]).toEqual(expect.any(String));
    }
    for (const part of ["{amount}", "{symbol}", "{id}"]) {
      expect(messages["transactions.do.token.pick.held"]).toContain(part);
      expect(messages["transactions.do.token.pick.room"]).toContain(part);
    }
  });
});
