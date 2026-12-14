/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { tokenBurnAmountGuard } from "@/lib/chain-assets/guards";
import { shortTokenId } from "@/lib/chain-assets/ids";
import { burnPicks } from "@/lib/chain-assets/pickers";
import { refusalKey } from "@/lib/chain-transactions/records/index";

/**
 * The token burn screen's check before any draft, against the chain's own
 * burn (chain-exec `handlers/asset.rs`), and the rows its picker offers. A
 * refusal the page sees says the record's own words for it.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const word = (byte: string) => `0x${byte.repeat(32)}` as Hex;

const keyOf = (say: { readonly key: string } | null) => say?.key ?? null;
const burnRefusal = (name: string) =>
  `transactions.records.ASSET_BURN.refused.${name}`;

describe("burning a token", () => {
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
      ["ASSET_BURN", "INSUFFICIENT_BALANCE"],
      ["NFT_BURN", "INSUFFICIENT_HOLDING"],
    ];
    for (const [op, name] of names) {
      const key = refusalKey(op, { name });
      expect(key).toBe(`transactions.records.${op}.refused.${name}`);
      expect(messages[key ?? ""]).toEqual(expect.any(String));
    }
  });
});

describe("the token picker", () => {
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

  it("shows enough of an ID to tell two tokens of one symbol apart", () => {
    expect(shortTokenId(`0x1234${"00".repeat(28)}cdef`)).toBe("0x1234…cdef");
  });

  it("has words for each row and each help line", () => {
    for (const key of [
      "transactions.do.token.pick.held",
      "transactions.do.tokenBurn.fields.assetId.help",
      "transactions.do.tokenBurn.pick.none",
      "transactions.do.tokenBurn.confirm",
    ]) {
      expect(messages[key]).toEqual(expect.any(String));
    }
    for (const part of ["{amount}", "{symbol}", "{id}"]) {
      expect(messages["transactions.do.token.pick.held"]).toContain(part);
    }
  });
});
