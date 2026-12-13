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
 * wallets, one a line, read in the page and sent nowhere. Made-up data:
 * these wallets hold nothing on any chain.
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
const field = { read: readWallets, top: true };

const ONE = `0x${"01".repeat(20)}`;
const TWO = `0x${"02".repeat(20)}`;
const UNREAD = { refused: { words: "transactions.doFile.unread" } };

/** Every way a page could send a file on: none may be called. */
const network = { fetch: jest.fn(), xhr: jest.fn(), beacon: jest.fn() };
const saved = new Map<string, PropertyDescriptor | undefined>();
const replace = (name: string, value: unknown) => {
  saved.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
  Object.defineProperty(globalThis, name, {
    value,
    configurable: true,
    writable: true,
  });
};

beforeAll(() => {
  replace("fetch", network.fetch);
  replace("XMLHttpRequest", network.xhr);
  replace("navigator", { sendBeacon: network.beacon });
});

afterAll(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor === undefined) {
      Reflect.deleteProperty(globalThis, name);
    } else {
      Object.defineProperty(globalThis, name, descriptor);
    }
  }
});

beforeEach(() => readWallets.mockClear());

afterEach(() => {
  expect(network.fetch).not.toHaveBeenCalled();
  expect(network.xhr).not.toHaveBeenCalled();
  expect(network.beacon).not.toHaveBeenCalled();
});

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

  it("offers each item with what its line already says, for found when it is picked", async () => {
    const withNetwork = {
      top: true,
      read: (text: string): DoPickItem[] =>
        text
          .split("\n")
          .filter((line) => line !== "")
          .map((line) => {
            const [wallet = "", network = ""] = line.split(" ");
            return { key: wallet, value: wallet, say, found: { network } };
          }),
    };
    await expect(
      fileItems(withNetwork, new Blob([`${ONE} 1\n${TWO} 2\n`]))
    ).resolves.toEqual({
      items: [
        { key: ONE, value: ONE, say, found: { network: "1" } },
        { key: TWO, value: TWO, say, found: { network: "2" } },
      ],
    });
    await expect(
      fileItems({ ...withNetwork, many: "any" }, new Blob([`${ONE} 1\n`]))
    ).resolves.toEqual({
      problems: [`${ONE}: carries found in a pick of several`],
    });
    // Nested in a struct or a list, found under the field's name could
    // put one row's network under another's, so the field takes none.
    await expect(
      fileItems({ ...withNetwork, top: false }, new Blob([`${ONE} 1\n`]))
    ).resolves.toEqual({
      problems: [`${ONE}: carries found where its field can't take it`],
    });
  });

  it("doesn't read a file over 1 MB (1,048,576 bytes) at all", async () => {
    expect(DO_FILE_MAX_BYTES).toBe(1_048_576);
    const big = new Blob([new Uint8Array(DO_FILE_MAX_BYTES + 1)]);
    const arrayBuffer = jest.spyOn(big, "arrayBuffer");
    await expect(fileItems(field, big)).resolves.toEqual({
      refused: { words: "transactions.doFile.tooBig" },
    });
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(readWallets).not.toHaveBeenCalled();
    const atMost = new Blob([ONE, " ".repeat(DO_FILE_MAX_BYTES - ONE.length)]);
    await expect(fileItems(field, atMost)).resolves.toEqual(UNREAD);
    expect(readWallets).toHaveBeenCalledTimes(1);
  });

  it("shows words and offers nothing for a file it can't read, so nothing from it can be signed", async () => {
    const bad = [
      new Blob([new Uint8Array([0x30, 0x78, 0xff, 0xfe])]),
      new Blob([`${ONE}\nnot a wallet\n`]),
    ];
    for (const file of bad) {
      const read = await fileItems(field, file);
      expect(read).toEqual(UNREAD);
      expect("items" in read).toBe(false);
    }
    // A read that takes any text at all still gets none from bytes that
    // aren't UTF-8: the page never swaps a byte it can't read for another.
    const anyText = {
      top: true,
      read: (text: string): DoPickItem[] => [{ key: "k", value: text, say }],
    };
    await expect(
      fileItems(anyText, new Blob([new Uint8Array([0x61, 0xff, 0x62])]))
    ).resolves.toEqual(UNREAD);
    const throws = {
      top: true,
      read: (): DoPickItem[] => JSON.parse("{") as DoPickItem[],
    };
    await expect(fileItems(throws, new Blob(["{"]))).resolves.toEqual(UNREAD);
    const unreadable = new Blob([ONE]);
    jest
      .spyOn(unreadable, "arrayBuffer")
      .mockRejectedValue(new Error("the file went away"));
    await expect(fileItems(field, unreadable)).resolves.toEqual(UNREAD);
    // With no items, there is nothing a pick can take.
    expect(pickedItems([], [ONE])).toEqual({ problem: "gone" });
  });

  it("says a file with nothing in it to choose has nothing, and one that lists one twice gives none", async () => {
    for (const text of ["", "\n\n"]) {
      await expect(fileItems(field, new Blob([text]))).resolves.toEqual({
        refused: { words: "transactions.doFile.empty" },
      });
    }
    const twice = await fileItems(field, new Blob([`${ONE}\n${ONE}\n`]));
    expect(twice).toEqual({ refused: { words: "transactions.doFile.twice" } });
  });

  it("gives the entry's own mistakes in the items its read makes, never a pick", async () => {
    const keyless = {
      top: true,
      read: (text: string): DoPickItem[] =>
        text.split("\n").map((line) => ({ key: "", value: line, say })),
    };
    await expect(fileItems(keyless, new Blob([ONE]))).resolves.toEqual({
      problems: ["an item with no key"],
    });
    const setsMany = {
      top: true,
      many: "any" as const,
      read: (text: string): DoPickItem[] => [
        { key: text, value: text, say, sets: { classIndex: 1 } },
      ],
    };
    await expect(fileItems(setsMany, new Blob([ONE]))).resolves.toEqual({
      problems: [`${ONE}: sets other fields in a pick of several`],
    });
    const setsOne = { top: true, read: setsMany.read, fills: ["classIndex"] };
    await expect(fileItems(setsOne, new Blob([ONE]))).resolves.toMatchObject({
      items: [{ key: ONE, sets: { classIndex: 1 } }],
    });
    // A field the file's field doesn't fill is one the form shows.
    await expect(
      fileItems({ top: true, read: setsMany.read }, new Blob([ONE]))
    ).resolves.toEqual({
      problems: [`${ONE}: sets classIndex, which its field doesn't fill`],
    });
  });
});
