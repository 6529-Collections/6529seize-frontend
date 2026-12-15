import type { DoContext, DoField } from "@/lib/chain-transactions/do/entry";

const CTX: DoContext = {
  wallet: null,
  identity: null,
  params: {},
  signal: new AbortController().signal,
};

// The types are the test: tsc refuses a bigint in a fixed field's value, at
// the top or inside, and each directive below fails as unused if it stops.
describe("a fixed field's value", () => {
  it("is a value the body's JSON carries, or a list or record of them", () => {
    // @ts-expect-error A bigint has no JSON form; a fixed field gives none.
    const serial: DoField = { kind: "fixed", value: () => 0n };
    // @ts-expect-error Nor one inside a list's record.
    const budgets: DoField = { kind: "fixed", value: () => [{ limit: 1n }] };
    const scopes: DoField = { kind: "fixed", value: () => [] };
    const nodes: DoField = {
      kind: "fixed",
      value: () => [{ key: "0x07", weight: 1, on: true, until: null }],
    };
    const given = [serial, budgets, scopes, nodes].map((field) =>
      field.kind === "fixed" ? field.value({}, undefined, CTX) : undefined
    );
    expect(given).toEqual([
      0n,
      [{ limit: 1n }],
      [],
      [{ key: "0x07", weight: 1, on: true, until: null }],
    ]);
  });
});
