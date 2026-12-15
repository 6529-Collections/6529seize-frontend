import type { MessageKey } from "@/i18n/messages";
import type {
  DoContext,
  DoField,
  DoPickItem,
} from "@/lib/chain-transactions/do/entry";

/**
 * A value an entry writes into the body (entry.ts `DoJson`): a fixed
 * field's, a pick item's value and what it sets, and a hidden field's
 * `otherwise`. Each is JSON, as the request carries the body: a bigint,
 * which JSON has no form for, fails to type at the top or inside.
 */

const CTX: DoContext = {
  wallet: null,
  identity: null,
  params: {},
  signal: new AbortController().signal,
};
const SAY = { words: "transactions.doScreen.field" as MessageKey };

/** What a field gives the body itself: its fixed value, or `otherwise`. */
const given = (field: DoField): unknown =>
  field.kind === "fixed"
    ? field.value({}, undefined, CTX)
    : field.otherwise?.({});

const item = (picked: DoPickItem): DoPickItem => picked;

describe("a value an entry writes into the body", () => {
  it("takes JSON, lists and records of it included, which the request carries as it is", () => {
    const values = [
      given({ kind: "fixed", value: () => [] }),
      given({
        kind: "fixed",
        value: () => [{ key: "0x07", weight: 1, on: true, until: null }],
      }),
      item({ key: "a", value: "0x07", say: SAY }).value,
      item({ key: "a", value: 1, say: SAY, sets: { classIndex: 2 } }).sets,
      given({ kind: "yesNo", when: () => false, otherwise: () => "12" }),
    ];
    expect(JSON.parse(JSON.stringify(values))).toEqual(values);
  });

  it("refuses a bigint in each, at the top or inside, which the request can't carry", () => {
    // The types are the test: each directive fails as unused should its
    // type take a bigint. The loop checks that each case holds one.
    const refused = [
      // @ts-expect-error A fixed field's value is JSON.
      given({ kind: "fixed", value: () => 0n }),
      // @ts-expect-error So is one inside a list's record.
      given({ kind: "fixed", value: () => [{ limit: 1n }] }),
      // @ts-expect-error A pick item's value is JSON too.
      item({ key: "a", value: 1n, say: SAY }).value,
      // @ts-expect-error So is what it sets.
      item({ key: "a", value: 1, say: SAY, sets: { classIndex: 2n } }).sets,
      // @ts-expect-error And what a field the body hides is given.
      given({ kind: "yesNo", when: () => false, otherwise: () => 0n }),
    ];
    for (const value of refused) {
      expect(() => JSON.stringify(value)).toThrow(TypeError);
    }
  });
});
