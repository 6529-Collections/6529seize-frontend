/**
 * @jest-environment node
 */
import type { DoPickItem } from "@/lib/chain-transactions/do/entry";
import {
  DO_FILE_MAX_BYTES,
  fileItems,
} from "@/lib/chain-transactions/do/fileItems";
import { pickedItems } from "@/lib/chain-transactions/do/pickRules";

/**
 * A file field's items (lib/chain-transactions/do/fileItems.ts): a file of
 * wallets, one a line, read in the page. Made-up data: these wallets hold
 * nothing on any chain.
 */

const say = { words: "transactions.groups.assets" } as const;
const WALLET = /^0x[0-9a-f]{40}$/;

/** One wallet a line; null when a line isn't one. */
const readWallets = jest.fn((text: string): DoPickItem[] | null => {
  const lines = text.split("\n").filter((line) => line !== "");
  return lines.every((line) => WALLET.test(line))
    ? lines.map((line) => ({ key: line, value: line, say }))
    : null;
});
const field = { read: readWallets };

const ONE = `0x${"01".repeat(20)}`;
const TWO = `0x${"02".repeat(20)}`;
const UNREAD = { refused: { words: "transactions.doFile.unread" } };

beforeEach(() => readWallets.mockClear());

describe("a file field", () => {
  it("offers the file's items, each by its own key, from UTF-8 text", async () => {
    const read = await fileItems(field, new Blob([`﻿${ONE}\n${TWO}\n`]));
    expect(read).toEqual({
      items: [
        { key: ONE, value: ONE, say },
        { key: TWO, value: TWO, say },
      ],
    });
    expect(readWallets).toHaveBeenCalledWith(`${ONE}\n${TWO}\n`);
  });

  it("doesn't read a file over 1 MB at all", async () => {
    const big = new Blob([new Uint8Array(DO_FILE_MAX_BYTES + 1)]);
    await expect(fileItems(field, big)).resolves.toEqual({
      refused: { words: "transactions.doFile.tooBig", values: { max: "1 MB" } },
    });
    expect(readWallets).not.toHaveBeenCalled();
    const atMost = new Blob([ONE, " ".repeat(DO_FILE_MAX_BYTES - ONE.length)]);
    await expect(fileItems(field, atMost)).resolves.toEqual(UNREAD);
    expect(readWallets).toHaveBeenCalledTimes(1);
  });

  it("shows words and offers nothing for a bad file, so nothing from it can be signed", async () => {
    const bad = [
      new Blob([new Uint8Array([0x30, 0x78, 0xff, 0xfe])]),
      new Blob([`${ONE}\nnot a wallet\n`]),
    ];
    for (const file of bad) {
      const read = await fileItems(field, file);
      expect(read).toEqual(UNREAD);
      expect("items" in read).toBe(false);
    }
    const throws = {
      read: (): DoPickItem[] => JSON.parse("{") as DoPickItem[],
    };
    await expect(fileItems(throws, new Blob(["{"]))).resolves.toEqual(UNREAD);
    const twice = await fileItems(field, new Blob([`${ONE}\n${ONE}\n`]));
    expect(twice).toEqual({ refused: { words: "transactions.doFile.twice" } });
    // With no items, there is nothing a pick can take.
    expect(pickedItems([], [ONE])).toEqual({ problem: "gone" });
  });
});
