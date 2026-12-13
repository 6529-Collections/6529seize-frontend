import type { Hex } from "viem";
import type { ChainGroupRecord } from "@/lib/chain-waves/gateway";
import {
  addressWord,
  GroupMemberKind,
  GroupMetric,
  GroupPredicateMode,
  NO_BOUND,
  type ChainGroupDefinition,
} from "@/lib/chain-waves/groupOps";
import { sameGroupForm } from "@/lib/chain-waves/groupRecordForm";

const ZERO: Hex = `0x${"00".repeat(32)}`;
const CATEGORY: Hex = `0x${"ca".repeat(32)}`;
const RATER: Hex = `0x${"aa".repeat(32)}`;
const PERSON: Hex = `0x${"bb".repeat(32)}`;
const WALLET: Hex = "0x00000000000000000000000000000000000000A1";

/** A form as groupDefinitionOf builds it, before its document. */
const form: ChainGroupDefinition = {
  predicateMode: GroupPredicateMode.ALL_CLAUSES,
  clauses: [
    {
      metric: GroupMetric.TDH,
      category: ZERO,
      rater: ZERO,
      min: 1000n,
      max: NO_BOUND,
    },
    {
      metric: GroupMetric.REP,
      category: CATEGORY,
      rater: RATER,
      min: -5n,
      max: NO_BOUND,
    },
  ],
  includes: [
    { kind: GroupMemberKind.ADDRESS, value: addressWord(WALLET) },
    { kind: GroupMemberKind.PRINCIPAL, value: PERSON },
  ],
  excludes: [],
  defHash: null,
};

/** The same form as the gateway spells a group's current definition. */
const current = (
  over: Partial<ChainGroupRecord["definition"]> = {}
): ChainGroupRecord["definition"] => ({
  storedIncludes: 0,
  storedExcludes: 0,
  predicateMode: "ALL_CLAUSES",
  clauses: [
    {
      metric: "rep",
      category: { id: CATEGORY.toUpperCase().replace("0X", "0x") },
      rater: RATER,
      min: -5,
      max: NO_BOUND.toString(),
    },
    {
      metric: "tdh",
      category: null,
      rater: null,
      min: "1000",
      max: NO_BOUND.toString(),
    },
  ],
  includes: [
    { kind: "principal", value: PERSON },
    { kind: "address", value: WALLET.toLowerCase() },
  ],
  excludes: [],
  ...over,
});

describe("sameGroupForm", () => {
  it("is true for the same form in another order and spelling", () => {
    expect(sameGroupForm(current(), form)).toBe(true);
    expect(
      sameGroupForm(
        current({ predicateMode: GroupPredicateMode.ALL_CLAUSES }),
        {
          ...form,
          defHash: `0x${"d6".repeat(32)}`,
        }
      )
    ).toBe(true);
  });

  it.each<[string, Partial<ChainGroupRecord["definition"]>]>([
    ["another mode", { predicateMode: "LIST_ONLY" }],
    [
      "another bound",
      {
        clauses: [
          { metric: "tdh", min: "1001", max: NO_BOUND.toString() },
          {
            metric: "rep",
            category: CATEGORY,
            rater: RATER,
            min: "-5",
            max: NO_BOUND.toString(),
          },
        ],
      },
    ],
    [
      "a clause fewer",
      { clauses: [{ metric: "tdh", min: 1000, max: NO_BOUND.toString() }] },
    ],
    ["a person fewer", { includes: [{ kind: "principal", value: PERSON }] }],
    ["a person left out", { excludes: [{ kind: "principal", value: RATER }] }],
  ])("is false for %s", (_name, over) => {
    expect(sameGroupForm(current(over), form)).toBe(false);
  });

  it.each<[string, Partial<ChainGroupRecord["definition"]>]>([
    ["no mode", { predicateMode: undefined }],
    ["no clauses", { clauses: undefined }],
    ["no people", { includes: undefined }],
    [
      "a metric it doesn't know",
      { clauses: [{ metric: "level", min: 1, max: 2 }] },
    ],
    [
      "a bound it can't read",
      { clauses: [{ metric: "tdh", min: "1e3", max: 1 }] },
    ],
    [
      "a person it can't read",
      { includes: [{ kind: "wallet", value: WALLET }] },
    ],
  ])("is false when the answer has %s", (_name, over) => {
    expect(sameGroupForm(current(over), form)).toBe(false);
  });
});
