import type { OpFamily } from "@/lib/chain/codec/families/types";
import { familyOperation } from "@/lib/chain/codec/ops";
import {
  bytes32,
  list,
  struct,
  u128,
  u16,
  u64,
} from "@/lib/chain/codec/schema";
import type { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import type { draftProblems } from "@/lib/chain-transactions/checkedDraft";
import type { draftChecked, quote } from "@/lib/chain-transactions/flow";
import type { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

/**
 * A made-up family file, for the tests of how a family's operations reach
 * SIGNED_OPS, the pinned types and the draft check. No chain runs these
 * operations:
 * - EXAMPLE_PAYMENT, at version 1 with one nested struct;
 * - EXAMPLE_BATCH, at version 2, its structs nested two deep;
 * - EXAMPLE_CHOICE, a variant body by case, as SERVING_GRANT is: case 1
 *   names a payee, case 2 an amount;
 * - EXAMPLE_PROPOSE at version 2, a variant body whose form the action it
 *   carries picks, as PROPOSAL_CREATE 2 is: here, an EXAMPLE_PAYMENT,
 *   whose body (ExamplePaymentBody) it nests as that operation pins it.
 */

const payee = struct("ExamplePayee", [["id", bytes32]]);
const leg = struct("ExampleLeg", [
  ["amount", u64],
  ["to", payee],
]);
const paymentBody = struct("ExamplePaymentBody", [
  ["amount", u64],
  ["to", payee],
]);

export const EXAMPLE_PAYMENT = familyOperation(
  "EXAMPLE_PAYMENT",
  0x09fe,
  "ExamplePayment",
  paymentBody
);

export const EXAMPLE_BATCH = familyOperation(
  "EXAMPLE_BATCH",
  0x09fb,
  "ExampleBatch",
  struct("ExampleBatchBody", [["legs", list(leg, 4)]]),
  { opVersion: 2 }
);

export const EXAMPLE_CHOICE_ONE = familyOperation(
  "EXAMPLE_CHOICE",
  0x09fa,
  "ExampleChoiceOne",
  struct("ExampleChoiceOneBody", [["to", payee]]),
  { variantCase: 1 }
);

export const EXAMPLE_CHOICE_TWO = familyOperation(
  "EXAMPLE_CHOICE",
  0x09fa,
  "ExampleChoiceTwo",
  struct("ExampleChoiceTwoBody", [["amount", u64]]),
  { variantCase: 2 }
);

export const EXAMPLE_PROPOSE_PAYMENT = familyOperation(
  "EXAMPLE_PROPOSE",
  0x09f9,
  "ExamplePropose2Payment",
  struct("ExamplePropose2PaymentBody", [
    ["opType", u16],
    ["opVersion", u16],
    ["action", paymentBody],
  ]),
  { opVersion: 2 }
);

const PAYMENT_PINS = [
  ["amount", "uint64"],
  ["to", "ExamplePayee"],
] as const;

export const EXAMPLE_FAMILY = {
  ops: {
    EXAMPLE_PAYMENT: {
      codec: EXAMPLE_PAYMENT,
      lanes: [3],
      pinned: PAYMENT_PINS,
    },
    EXAMPLE_BATCH: {
      codec: EXAMPLE_BATCH,
      pinned: [["legs", "ExampleLeg[]"]],
    },
    EXAMPLE_CHOICE_ONE: {
      codec: EXAMPLE_CHOICE_ONE,
      pinned: [["to", "ExamplePayee"]],
    },
    EXAMPLE_CHOICE_TWO: {
      codec: EXAMPLE_CHOICE_TWO,
      pinned: [["amount", "uint64"]],
    },
    EXAMPLE_PROPOSE_PAYMENT: {
      codec: EXAMPLE_PROPOSE_PAYMENT,
      pair: [0x09fe, 1],
      pinned: [
        ["opType", "uint16"],
        ["opVersion", "uint16"],
        ["action", "ExamplePaymentBody"],
      ],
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

/**
 * A made-up family that restates what the page signs already: Send's
 * operation in the everyday lanes, its body pinned with a field renamed,
 * and two nested structs the page pins, a capability's Scope and a proxy
 * TDH grant's GrantScope, each with a field more. The page's own entries
 * must hold, and the family check refuses it.
 */
export const CLASHING_FAMILY = {
  ops: {
    BALANCE_TRANSFER: {
      codec: familyOperation(
        "BALANCE_TRANSFER",
        0x0901,
        "BalanceTransfer",
        struct("BalanceTransferBody", [["amountPaid", u128]])
      ),
      pinned: [["amountPaid", "uint128"]],
    },
  },
  nested: {
    Scope: [
      ["objectKind", "uint16"],
      ["objectId", "bytes32"],
      ["extra", "uint8"],
    ],
    GrantScope: [
      ["flags", "uint8"],
      ["categories", "bytes32[]"],
      ["repWaves", "bytes32[]"],
      ["waves", "bytes32[]"],
      ["decisions", "bytes32[]"],
      ["extra", "uint8"],
    ],
  },
} as const satisfies OpFamily;

const fields = (pins: readonly (readonly [string, string])[]) =>
  pins.map(([name, type]) => ({ name, type }));

/** EXAMPLE_PAYMENT as GET /v1/ops would list it, for `opSchemasOf`. */
export const EXAMPLE_PAYMENT_ROW = {
  opType: 0x09fe,
  opVersion: 1,
  name: "EXAMPLE_PAYMENT",
  primaryType: "ExamplePayment",
  body: fields(PAYMENT_PINS),
  variant: null,
  listed: true,
};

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

/** EXAMPLE_CHOICE as GET /v1/ops would list it: its two cases. */
export const EXAMPLE_CHOICE_ROW = {
  opType: 0x09fa,
  opVersion: 1,
  name: "EXAMPLE_CHOICE",
  primaryType: null,
  body: null,
  variant: {
    caseType: "uint16",
    cases: [
      {
        variantCase: 1,
        primaryType: "ExampleChoiceOne",
        body: fields(EXAMPLE_FAMILY.ops.EXAMPLE_CHOICE_ONE.pinned),
      },
      {
        variantCase: 2,
        primaryType: "ExampleChoiceTwo",
        body: fields(EXAMPLE_FAMILY.ops.EXAMPLE_CHOICE_TWO.pinned),
      },
    ],
  },
  listed: true,
};

/** EXAMPLE_PROPOSE at version 2 as GET /v1/ops would list it: one action. */
export const EXAMPLE_PROPOSE_ROW = {
  opType: 0x09f9,
  opVersion: 2,
  name: "EXAMPLE_PROPOSE",
  primaryType: null,
  body: null,
  variant: {
    caseType: "pair",
    cases: [
      {
        opType: 0x09fe,
        opVersion: 1,
        primaryType: "ExamplePropose2Payment",
        body: fields(EXAMPLE_FAMILY.ops.EXAMPLE_PROPOSE_PAYMENT.pinned),
      },
    ],
  },
  listed: true,
};

/** The modules that read the family files, loaded with the made-up one. */
export interface WithExample {
  readonly SIGNED_OPS: Readonly<
    Record<string, (typeof SIGNED_OPS)[keyof typeof SIGNED_OPS]>
  >;
  readonly pinnedTypes: typeof pinnedTypes;
  readonly draftProblems: typeof draftProblems;
  readonly quote: typeof quote;
  readonly draftChecked: typeof draftChecked;
}

/**
 * Runs `run` with SIGNED_OPS, the pinned types, the draft check, the
 * draft request and the draft at Sign loaded afresh, a made-up family
 * (`family`, EXAMPLE_FAMILY unless given) in place of the money family's
 * file.
 */
export function withExampleFamily<T>(
  run: (loaded: WithExample) => T,
  family: OpFamily = EXAMPLE_FAMILY
): T {
  const MONEY = "@/lib/chain/codec/families/money";
  let out: { readonly value: T } | null = null;
  jest.isolateModules(() => {
    jest.doMock(MONEY, () => ({ MONEY_FAMILY: family }));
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
        quote: (require("@/lib/chain-transactions/flow") as WithExample).quote,
        draftChecked: (require("@/lib/chain-transactions/flow") as WithExample)
          .draftChecked,
      }),
    };
  });
  jest.dontMock(MONEY);
  if (out === null) {
    throw new Error("isolateModules didn't run");
  }
  return (out as { readonly value: T }).value;
}
