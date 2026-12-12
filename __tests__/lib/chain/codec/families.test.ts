/**
 * @jest-environment node
 */
import { FAMILIES } from "@/lib/chain/codec/families";
import type { OpFamily } from "@/lib/chain/codec/families/types";
import {
  familyOperation,
  HANDLE_RELEASE,
  LaterOpType,
  OpType,
  type OperationSchema,
} from "@/lib/chain/codec/ops";
import { bytes32, struct, u64 } from "@/lib/chain/codec/schema";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

/**
 * The family files (lib/chain/codec/families): each group of the
 * Transactions page adds the operations it signs in its own file. No two
 * files add the same operation or nested struct, none takes one the page
 * already signs, an operation is named as its key and keeps the code the
 * chain's code list gives its name, and what a file adds reaches
 * SIGNED_OPS and the pinned types.
 */

const CODES: Readonly<Record<string, number>> = { ...OpType, ...LaterOpType };
const hex = (code: number) => `0x${code.toString(16).padStart(4, "0")}`;

function familyProblems(
  families: Readonly<Record<string, OpFamily>>,
  signed: Readonly<Record<string, { readonly codec: OperationSchema }>>
): string[] {
  const problems: string[] = [];
  const opFile = new Map<string, string>();
  const nestedFile = new Map<string, string>();
  for (const [file, family] of Object.entries(families)) {
    for (const [name, op] of Object.entries(family.ops)) {
      const other = opFile.get(name);
      if (other !== undefined) {
        problems.push(`${name}: in ${other} and ${file}`);
      }
      opFile.set(name, file);
      if (op.codec.name !== name) {
        problems.push(`${name}: its codec is named ${op.codec.name}`);
      }
      if (signed[name]?.codec !== op.codec) {
        problems.push(`${name}: SIGNED_OPS has another entry for it`);
      }
      const listed = CODES[name];
      if (listed !== undefined && listed !== op.codec.opType) {
        problems.push(
          `${name}: code ${hex(op.codec.opType)}, the list has ${hex(listed)}`
        );
      }
      for (const [otherName, code] of Object.entries(CODES)) {
        if (code === op.codec.opType && otherName !== name) {
          problems.push(`${name}: code ${hex(code)} is ${otherName}'s`);
        }
      }
    }
    for (const type of Object.keys(family.nested ?? {})) {
      const other = nestedFile.get(type);
      if (other !== undefined) {
        problems.push(`${type}: nested in ${other} and ${file}`);
      }
      nestedFile.set(type, file);
    }
  }
  return problems;
}

const members = (fields: readonly (readonly [string, string])[]) =>
  fields.map(([name, type]) => ({ name, type }));

const payee = struct("ExamplePayee", [["id", bytes32]]);
const examplePayment = familyOperation(
  "EXAMPLE_PAYMENT",
  0x09fe,
  "ExamplePayment",
  struct("ExamplePaymentBody", [
    ["amount", u64],
    ["to", payee],
  ])
);
const EXAMPLE_FAMILY = {
  ops: {
    EXAMPLE_PAYMENT: {
      codec: examplePayment,
      lanes: [3],
      pinned: [
        ["amount", "uint64"],
        ["to", "ExamplePayee"],
      ],
    },
  },
  nested: { ExamplePayee: [["id", "bytes32"]] },
} as const satisfies OpFamily;

describe("the family files", () => {
  it("add operations and nested structs no other file adds, as named", () => {
    expect(familyProblems(FAMILIES, SIGNED_OPS)).toEqual([]);
  });

  it("are refused for each of those mistakes", () => {
    const op = (name: string, code: number) =>
      familyOperation(name, code, "Example", struct("ExampleBody", []));
    const twice = op("EXAMPLE_TWICE", 0x09fd);
    const ownRelease = op("HANDLE_RELEASE", 0x0130);
    const misnamed = op("EXAMPLE_OTHER", 0x09fc);
    const recoded = op("NONCE_SKIP", 0x0299);
    const taken = op("EXAMPLE_TAKEN", 0x0130);
    const entry = (codec: OperationSchema) => ({ codec, pinned: [] });
    const families: Readonly<Record<string, OpFamily>> = {
      money: {
        ops: {
          EXAMPLE_TWICE: entry(twice),
          HANDLE_RELEASE: entry(ownRelease),
          EXAMPLE_MISNAMED: entry(misnamed),
        },
        nested: { ExampleStruct: [] },
      },
      wallet: {
        ops: {
          EXAMPLE_TWICE: entry(twice),
          NONCE_SKIP: entry(recoded),
          EXAMPLE_TAKEN: entry(taken),
        },
        nested: { ExampleStruct: [] },
      },
    };
    const signed = {
      EXAMPLE_TWICE: { codec: twice },
      EXAMPLE_MISNAMED: { codec: misnamed },
      NONCE_SKIP: { codec: recoded },
      EXAMPLE_TAKEN: { codec: taken },
      HANDLE_RELEASE: { codec: HANDLE_RELEASE },
    };
    expect(familyProblems(families, signed)).toEqual([
      "HANDLE_RELEASE: SIGNED_OPS has another entry for it",
      "EXAMPLE_MISNAMED: its codec is named EXAMPLE_OTHER",
      "EXAMPLE_TWICE: in money and wallet",
      "NONCE_SKIP: code 0x0299, the list has 0x0201",
      "EXAMPLE_TAKEN: code 0x0130 is HANDLE_RELEASE's",
      "ExampleStruct: nested in money and wallet",
    ]);
  });

  it("pin each nested struct as their file does", () => {
    for (const family of Object.values<OpFamily>(FAMILIES)) {
      for (const op of Object.values(family.ops)) {
        const pinned = pinnedTypes(op.codec.primaryType);
        for (const [, type] of op.pinned) {
          const name = type.replace("[]", "");
          const fields = family.nested?.[name];
          if (fields !== undefined) {
            expect(pinned?.[name]).toEqual(members(fields));
          }
        }
      }
    }
  });

  it("reach SIGNED_OPS and the pinned types from their own file", () => {
    jest.isolateModules(() => {
      jest.doMock("@/lib/chain/codec/families/money", () => ({
        MONEY_FAMILY: EXAMPLE_FAMILY,
      }));
      const signed = (
        require("@/lib/chain-transactions/signedOps") as {
          SIGNED_OPS: Readonly<Record<string, unknown>>;
        }
      ).SIGNED_OPS;
      const pins = (
        require("@/lib/chain-identity/typedDataTypes") as {
          pinnedTypes: typeof pinnedTypes;
        }
      ).pinnedTypes;
      expect(signed["EXAMPLE_PAYMENT"]).toEqual({
        codec: examplePayment,
        lanes: [3],
        optional: [],
      });
      expect(signed["BALANCE_TRANSFER"]).toEqual(SIGNED_OPS.BALANCE_TRANSFER);
      expect(pins("ExamplePayment")).toMatchObject({
        ExamplePayment: [
          { name: "header", type: "TxHeader" },
          { name: "body", type: "ExamplePaymentBody" },
        ],
        ExamplePaymentBody: members(EXAMPLE_FAMILY.ops.EXAMPLE_PAYMENT.pinned),
        ExamplePayee: members(EXAMPLE_FAMILY.nested.ExamplePayee),
      });
      expect(pins("BalanceTransfer")).toEqual(pinnedTypes("BalanceTransfer"));
    });
  });
});
