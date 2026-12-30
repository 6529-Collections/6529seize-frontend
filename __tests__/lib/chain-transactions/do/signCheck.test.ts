/**
 * @jest-environment node
 */
import type { ChainTypedData } from "@/lib/chain-identity/gateway";
import type {
  DoContext,
  DoEntry,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import { signCheck } from "@/lib/chain-transactions/do/signCheck";

/**
 * An entry's last look at the draft before the wallet is asked to sign
 * (lib/chain-transactions/do/signCheck.ts): null signs, words refuse, and
 * anything else, a throw included, signs nothing. Made-up data: no chain
 * has this draft.
 */

const TYPED: ChainTypedData = {
  domain: { name: "6529 Network", version: "1", salt: `0x${"ab".repeat(32)}` },
  primaryType: "HandleRelease",
  types: { HandleRelease: [{ name: "handle", type: "string" }] },
  message: { handle: "made-up" },
};
const BODY = { handle: "made-up" };
const READS = { title: "made-up reads" };
const FOUND = { wallet: { network: "made-up" } };
const CTX: DoContext = {
  wallet: null,
  identity: null,
  params: {},
  signal: new AbortController().signal,
};
const CHECKED = { mostFee: 1_250_000n, clock: 1_900_000_000_000 };
const LOOK = {
  typedData: TYPED,
  body: BODY,
  reads: READS,
  ctx: CTX,
  found: FOUND,
  checked: CHECKED,
};
const WORDS: DoSay = { words: "transactions.doCheck.unchecked" };
const ASSET = `0x${"cd".repeat(32)}` as const;
const UNCHECKED = {
  kind: "unchecked",
  say: { words: "transactions.doSign.unchecked" },
};

const check = (beforeSign: NonNullable<DoEntry["beforeSign"]>) =>
  signCheck({ beforeSign }, LOOK);

describe("an entry's look at the draft before it is signed", () => {
  it("signs where the entry has none, or gives null", () => {
    expect(signCheck({}, LOOK)).toEqual({ kind: "sign" });
    expect(check(() => null)).toEqual({ kind: "sign" });
  });

  it("sees the typed data, body, reads and found, with the fee limit and clock the draft was checked against", () => {
    const beforeSign = jest.fn(() => null);
    check(beforeSign);
    expect(beforeSign).toHaveBeenCalledTimes(1);
    expect(beforeSign).toHaveBeenCalledWith(
      TYPED,
      BODY,
      READS,
      { ...CTX, mostFee: 1_250_000n, now: 1_900_000_000_000 },
      FOUND
    );
  });

  it("refuses in the entry's words, and nothing is signed", () => {
    expect(check(() => WORDS)).toEqual({ kind: "refused", say: WORDS });
    const withValues: DoSay = {
      words: "transactions.clock",
      values: {
        minutes: 7,
        text: "made-up",
        fee: { kind: "amount", units: 25n },
        fee18: { kind: "amount", units: 25n, decimals: 18 },
        held: { kind: "amount", units: 1234n, asset: ASSET, decimals: 2 },
        whole: { kind: "amount", units: 7n, asset: ASSET, decimals: 0 },
        most: { kind: "amount", units: 7n, asset: ASSET, decimals: 18 },
        until: { kind: "date", ms: 1_900_000_000_000 },
      },
    };
    expect(check(() => withValues)).toEqual({
      kind: "refused",
      say: withValues,
    });
  });

  it("fails closed on words with a value it can't write: an asset's amount without its places, among others", () => {
    const amount = (value: Record<string, unknown>) => () =>
      ({
        words: "transactions.clock",
        values: { amount: { kind: "amount", units: 1234n, ...value } },
      }) as unknown as DoSay;
    for (const answer of [
      amount({ asset: ASSET }),
      amount({ asset: ASSET, decimals: 19 }),
      amount({ asset: ASSET, decimals: 1.5 }),
      amount({ asset: ASSET, decimals: "2" }),
      amount({ decimals: 6 }),
      amount({ units: 1234 }),
    ]) {
      expect(check(answer)).toEqual(UNCHECKED);
    }
    const values = (value: unknown) => () =>
      ({ words: "transactions.clock", values: { value } }) as unknown as DoSay;
    for (const value of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      null,
      true,
      1n,
      { kind: "date", ms: Number.NaN },
      { kind: "weight", units: 1n },
    ]) {
      expect(check(values(value))).toEqual(UNCHECKED);
    }
    expect(
      check(() => ({ words: "transactions.clock", values: null }) as never)
    ).toEqual(UNCHECKED);
  });

  it("fails closed: a throw signs nothing", () => {
    expect(
      check(() => {
        throw new Error("the read behind it failed");
      })
    ).toEqual(UNCHECKED);
  });

  it("fails closed: an answer that throws when it is read signs nothing", () => {
    const unreadable = {
      get words(): string {
        throw new Error("no words to read");
      },
    };
    let outcome: unknown;
    try {
      outcome = check(() => unreadable as unknown as DoSay);
    } catch (error) {
      outcome = { threw: String(error) };
    }
    expect(outcome).toEqual(UNCHECKED);
  });

  it.each([
    undefined,
    false,
    0,
    "",
    "transactions.doCheck.unchecked",
    {},
    { words: 1 },
    Promise.resolve(null),
  ])("fails closed: an answer of %p signs nothing", (answer) => {
    expect(check(() => answer as unknown as DoSay | null)).toEqual(UNCHECKED);
  });
});
