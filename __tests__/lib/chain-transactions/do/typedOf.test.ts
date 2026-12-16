/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import {
  address,
  bytes,
  bytes32,
  set,
  u128,
  u16,
  u32,
  u64,
  u8,
  type CeType,
} from "@/lib/chain/codec/schema";
import type { DoField, DoPickItem } from "@/lib/chain-transactions/do/entry";
import { bodyOf } from "@/lib/chain-transactions/do/fieldValues";
import type { FormField } from "@/lib/chain-transactions/do/form";
import {
  typedFrom,
  typedOf,
  type TypedContext,
} from "@/lib/chain-transactions/do/typedOf";

/**
 * A value the screen starts with (an entry's prefill, a link's values,
 * what a pick sets) becomes what would have been typed (typedOf.ts), and
 * is read back exactly as typing it would be: the same value, or the
 * field asks for it.
 */

const CURRENCY: Hex = `0x${"0e".repeat(32)}`;
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const TOKEN: Hex = `0x${"00".repeat(31)}07`;

const leaf = (name: string, type: CeType, how: DoField): FormField => ({
  name,
  path: name,
  type,
  how,
  label: `transactions.fields.${name}` as MessageKey,
  optional: false,
});

const SAY = { words: "transactions.fields.tokenId" as MessageKey };

const back = (items: readonly DoPickItem[] = []): TypedContext => ({
  currency: CURRENCY,
  picks: () => items,
});

const FIELDS: readonly FormField[] = [
  leaf("amount", u128, { kind: "amount" }),
  leaf("count", u32, { kind: "number" }),
  leaf("day", u32, { kind: "day" }),
  leaf("at", u64, { kind: "timeS" }),
  leaf("to", address, { kind: "wallet" }),
  leaf("word", bytes32, { kind: "wallet" }),
  leaf("flag", u8, { kind: "yesNo" }),
  leaf("ops", set(u16, 8), { kind: "ops" }),
  leaf("doc", bytes(64), { kind: "document" }),
];

describe("typedOf", () => {
  it.each([-1, 65536, "invalid", 1.5])(
    "never keeps a partial list if a code is %p",
    (invalid) => {
      const typed = typedFrom(FIELDS, { ops: [1, invalid] }, back());
      expect(typed["ops"]).toBeNull();
    }
  );

  it("reads back every value it types, unchanged", () => {
    const values = {
      amount: "2500000000000000000",
      count: 7,
      day: 20_800,
      at: "1798761600",
      to: WALLET,
      word: `0x${"0".repeat(24)}${WALLET.slice(2)}`,
      flag: 1,
      ops: [0x0101, 0x0b02],
      doc: "0x1234",
    };
    const typed = typedFrom(FIELDS, values, back());
    expect(typed["amount"]).toBe("2.5");
    expect(typed["at"]).toBe("2027-01-01T00:00");
    expect(typed["word"]).toBe(WALLET);
    const reading = bodyOf(FIELDS, typed, {
      currency: CURRENCY,
      lookup: () => undefined,
      picks: () => [],
    });
    expect(reading.problems.size).toBe(0);
    expect(reading.body).toEqual(values);
  });

  it("types nothing for a value the field can't take, so the field asks", () => {
    expect(
      typedOf(leaf("to", address, { kind: "wallet" }), "nope", {}, back())
    ).toBeNull();
    expect(
      typedOf(leaf("n", u32, { kind: "number" }), 1.5, {}, back())
    ).toBeNull();
    expect(
      typedOf(leaf("day", u32, { kind: "day" }), -1, {}, back())
    ).toBeNull();
  });

  it("keeps a time's seconds, and types nothing for part of a second", () => {
    const at = leaf("at", u64, { kind: "timeS" });
    const ms = leaf("ms", u64, { kind: "timeMs" });
    expect(typedOf(at, "1798761605", {}, back())).toBe("2027-01-01T00:00:05");
    expect(typedOf(ms, "1798761605000", {}, back())).toBe(
      "2027-01-01T00:00:05"
    );
    // A date field can't show part of a second: the field asks for it.
    expect(typedOf(ms, 1798761600500, {}, back())).toBeNull();
    const values = { at: "1798761605", ms: "1798761605000" };
    const reading = bodyOf([at, ms], typedFrom([at, ms], values, back()), {
      currency: CURRENCY,
      lookup: () => undefined,
      picks: () => [],
    });
    expect(reading.problems.size).toBe(0);
    expect(reading.body).toEqual(values);
  });

  it("picks the item a value names only where one item has it", () => {
    const pick = leaf("tokenId", bytes32, { kind: "pick", items: () => [] });
    const one: readonly DoPickItem[] = [
      { key: "only", value: TOKEN, say: SAY },
      { key: "other", value: `0x${"00".repeat(31)}08`, say: SAY },
    ];
    expect(typedOf(pick, TOKEN, {}, back(one))).toBe("only");
    const two: readonly DoPickItem[] = [
      { key: "first", value: TOKEN, say: SAY, sets: { expiry: 100 } },
      { key: "second", value: TOKEN, say: SAY, sets: { expiry: 200 } },
    ];
    // Two items share the value: the value alone can't say which.
    expect(typedOf(pick, TOKEN, {}, back(two))).toBeNull();
  });

  it("types an amount at its places: the entry's number, the field it names, or $fake6529's", () => {
    const places = leaf("cap", u64, {
      kind: "amount",
      decimals: { places: 6 },
    });
    expect(typedOf(places, "1500000", {}, back())).toBe("1.5");
    const named = leaf("cap", u64, {
      kind: "amount",
      decimals: { field: "decimals" },
    });
    expect(typedOf(named, "1500000", {}, back())).toBeNull();
    expect(typedOf(named, "1500000", { decimals: 19 }, back())).toBeNull();
    expect(typedOf(named, "1500000", { decimals: 3 }, back())).toBe("1,500");
    // $fake6529 keeps its 18 places, whatever places the entry gives.
    const units = { places: 0 };
    const asset = (id: Hex, value: string) =>
      typedOf(
        leaf("count", u128, {
          kind: "amount",
          asset: "assetId",
          decimals: units,
        }),
        value,
        { assetId: id },
        back()
      );
    expect(asset(CURRENCY, "5000000000000000000")).toBe("5");
    expect(asset(CURRENCY, "2500000000000000000")).toBe("2.5");
    expect(asset(TOKEN, "2500000000000000000")).toBe(
      "2,500,000,000,000,000,000"
    );
  });

  it("leaves out fields the values don't name", () => {
    expect(Object.keys(typedFrom(FIELDS, { count: 3 }, back()))).toEqual([
      "count",
    ]);
  });
});
