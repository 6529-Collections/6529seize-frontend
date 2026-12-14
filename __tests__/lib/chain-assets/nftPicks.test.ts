/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { nftBurnQuantityGuard } from "@/lib/chain-assets/guards";
import { nftBurnPicks } from "@/lib/chain-assets/nftPicks";
import type { WalletHoldingRow } from "@/lib/identity-page/walletHoldings";

/**
 * The NFTs a wallet can pick to burn, from what it holds: how many of a
 * class are free, which classes are offered and in what order, each one's
 * key and words, and the refusal past what is free.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const work = (byte: string): Hex => `0x${byte.repeat(32)}`;

const row = (
  workId: Hex,
  classIndex: number,
  over: Partial<WalletHoldingRow> = {}
): WalletHoldingRow => ({
  workId,
  classIndex,
  numbered: false,
  quantity: 5n,
  locked: 0n,
  granted: 0n,
  contentVersion: null,
  ...over,
});

describe("what is free to burn", () => {
  /** What one class of a work offers free, or null when it isn't offered. */
  const freeOf = (over: Partial<WalletHoldingRow>) =>
    nftBurnPicks([row(work("01"), 1, over)])[0]?.free ?? null;

  it("is what the wallet holds, less what is locked and granted; a class with none isn't offered", () => {
    expect(freeOf({})).toBe(5n);
    expect(freeOf({ locked: 2n })).toBe(3n);
    expect(freeOf({ locked: 2n, granted: 1n })).toBe(2n);
    expect(freeOf({ locked: 5n })).toBeNull();
    expect(freeOf({ locked: 4n, granted: 4n })).toBeNull();
  });
});

describe("nftBurnPicks", () => {
  it("offers each class with free units, by work and then class, each keyed by both", () => {
    const picks = nftBurnPicks([
      row(work("0b"), 2),
      row(work("0a"), 9, { quantity: 3n, locked: 3n }),
      row(work("0b"), 1, { numbered: true, quantity: 1n }),
      row(work("0a"), 4, { quantity: 12n, granted: 2n }),
    ]);
    expect(picks.map((p) => p.key)).toEqual([
      `${work("0a")}:4`,
      `${work("0b")}:1`,
      `${work("0b")}:2`,
    ]);
    expect(new Set(picks.map((p) => p.key)).size).toBe(picks.length);
    expect(picks.map((p) => p.free)).toEqual([10n, 1n, 5n]);
    expect(picks[0]).toMatchObject({
      workId: work("0a"),
      classIndex: 4,
      numbered: false,
      label: "transactions.do.nftBurn.pick.alike",
      values: { count: "10", class: "4", id: "0x0a0a…0a0a" },
    });
    expect(picks[1]?.label).toBe("transactions.do.nftBurn.pick.numberedOne");
    expect(nftBurnPicks([])).toEqual([]);
  });

  it("says one numbered NFT as one, and two or more as many", () => {
    const pickOf = (quantity: bigint) =>
      nftBurnPicks([row(work("0d"), 3, { numbered: true, quantity })])[0];
    const one = pickOf(1n);
    const two = pickOf(2n);
    expect(one?.label).toBe("transactions.do.nftBurn.pick.numberedOne");
    expect(two?.label).toBe("transactions.do.nftBurn.pick.numbered");
    expect(messages[one?.label ?? ""]).toBe(
      "1 numbered NFT of class {class} of work {id}"
    );
    expect(messages[two?.label ?? ""]).toBe(
      "{count} numbered NFTs of class {class} of work {id}"
    );
    expect(two?.values).toEqual({ count: "2", class: "3", id: "0x0d0d…0d0d" });
  });

  it("gives two classes of one work two keys", () => {
    const [one, two] = nftBurnPicks([row(work("0c"), 1), row(work("0c"), 2)]);
    expect(one?.workId).toBe(two?.workId);
    expect(one?.key).not.toBe(two?.key);
  });
});

describe("nftBurnQuantityGuard", () => {
  it("takes up to what is free, and refuses more in the record's words", () => {
    expect(nftBurnQuantityGuard(4n, 4n)).toBeNull();
    expect(nftBurnQuantityGuard(4n, 1n)).toBeNull();
    const over = nftBurnQuantityGuard(4n, 5n);
    expect(over?.key).toBe(
      "transactions.records.NFT_BURN.refused.INSUFFICIENT_HOLDING"
    );
    expect(over?.tone).toBe("bad");
    expect(messages[over?.key ?? ""]).toEqual(expect.any(String));
  });
});
