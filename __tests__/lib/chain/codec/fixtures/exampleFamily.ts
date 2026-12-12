import type { OpFamily } from "@/lib/chain/codec/families/types";
import { familyOperation } from "@/lib/chain/codec/ops";
import { bytes32, list, struct, u64 } from "@/lib/chain/codec/schema";
import type { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import type { draftProblems } from "@/lib/chain-transactions/checkedDraft";
import type { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

/**
 * A made-up family file, for the tests of how a family's operations reach
 * SIGNED_OPS, the pinned types and the draft check. No chain runs these
 * operations: EXAMPLE_PAYMENT is at version 1 with one nested struct, and
 * EXAMPLE_BATCH at version 2, its structs nested two deep.
 */

const payee = struct("ExamplePayee", [["id", bytes32]]);
const leg = struct("ExampleLeg", [
  ["amount", u64],
  ["to", payee],
]);

export const EXAMPLE_PAYMENT = familyOperation(
  "EXAMPLE_PAYMENT",
  0x09fe,
  "ExamplePayment",
  struct("ExamplePaymentBody", [
    ["amount", u64],
    ["to", payee],
  ])
);

export const EXAMPLE_BATCH = familyOperation(
  "EXAMPLE_BATCH",
  0x09fb,
  "ExampleBatch",
  struct("ExampleBatchBody", [["legs", list(leg, 4)]]),
  2
);

export const EXAMPLE_FAMILY = {
  ops: {
    EXAMPLE_PAYMENT: {
      codec: EXAMPLE_PAYMENT,
      lanes: [3],
      pinned: [
        ["amount", "uint64"],
        ["to", "ExamplePayee"],
      ],
    },
    EXAMPLE_BATCH: {
      codec: EXAMPLE_BATCH,
      pinned: [["legs", "ExampleLeg[]"]],
    },
  },
  nested: {
    ExamplePayee: [["id", "bytes32"]],
    ExampleLeg: [
      ["amount", "uint64"],
      ["to", "ExamplePayee"],
    ],
  },
} as const satisfies OpFamily;

/** EXAMPLE_BATCH as GET /v1/ops would list it, for `opSchemasOf`. */
export const EXAMPLE_BATCH_ROW = {
  opType: 0x09fb,
  opVersion: 2,
  name: "EXAMPLE_BATCH",
  primaryType: "ExampleBatch",
  body: [{ name: "legs", type: "ExampleLeg[]" }],
  variant: null,
  listed: true,
};

/** The modules that read the family files, loaded with the made-up one. */
export interface WithExample {
  readonly SIGNED_OPS: Readonly<
    Record<string, (typeof SIGNED_OPS)[keyof typeof SIGNED_OPS]>
  >;
  readonly pinnedTypes: typeof pinnedTypes;
  readonly draftProblems: typeof draftProblems;
}

/**
 * Runs `run` with SIGNED_OPS, the pinned types and the draft check loaded
 * afresh, the made-up family in place of the money family's file.
 */
export function withExampleFamily<T>(run: (loaded: WithExample) => T): T {
  const MONEY = "@/lib/chain/codec/families/money";
  let out: { readonly value: T } | null = null;
  jest.isolateModules(() => {
    jest.doMock(MONEY, () => ({ MONEY_FAMILY: EXAMPLE_FAMILY }));
    out = {
      value: run({
        SIGNED_OPS: (
          require("@/lib/chain-transactions/signedOps") as WithExample
        ).SIGNED_OPS,
        pinnedTypes: (
          require("@/lib/chain-identity/typedDataTypes") as WithExample
        ).pinnedTypes,
        draftProblems: (
          require("@/lib/chain-transactions/checkedDraft") as WithExample
        ).draftProblems,
      }),
    };
  });
  jest.dontMock(MONEY);
  if (out === null) {
    throw new Error("isolateModules didn't run");
  }
  return (out as { readonly value: T }).value;
}
