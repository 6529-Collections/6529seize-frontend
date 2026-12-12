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
import { struct } from "@/lib/chain/codec/schema";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

import {
  EXAMPLE_BATCH,
  EXAMPLE_CHOICE_ONE,
  EXAMPLE_FAMILY,
  EXAMPLE_PAYMENT,
  EXAMPLE_PROPOSE_PAYMENT,
  withExampleFamily,
} from "./fixtures/exampleFamily";

/**
 * The family files (lib/chain/codec/families): each group of the
 * Transactions page adds the operations it signs in its own file. No two
 * files add the same operation or nested struct, none takes one the page
 * already signs, an operation is named as its key (a variant body's form
 * by its operation's name and "_") and keeps the code the chain's code
 * list gives its name, no two entries are the same form, and what a file
 * adds reaches SIGNED_OPS and the pinned types.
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
  const formOf = new Map<string, string>();
  for (const [file, family] of Object.entries(families)) {
    for (const [name, op] of Object.entries(family.ops)) {
      const other = opFile.get(name);
      if (other !== undefined) {
        problems.push(`${name}: in ${other} and ${file}`);
      }
      opFile.set(name, file);
      // A form of a variant body is keyed by its operation's name and "_".
      const { codec } = op;
      const isForm = codec.variantCase !== undefined || op.pair !== undefined;
      if (isForm ? !name.startsWith(`${codec.name}_`) : codec.name !== name) {
        problems.push(`${name}: its codec is named ${codec.name}`);
      }
      if (codec.variantCase !== undefined && op.pair !== undefined) {
        problems.push(`${name}: both a case and an action`);
      }
      const form = `${codec.opType}/${codec.opVersion}/${codec.variantCase ?? ""}/${op.pair?.join("/") ?? ""}`;
      const same = formOf.get(form);
      if (same !== undefined && same !== name) {
        problems.push(`${name}: the same form as ${same}`);
      }
      formOf.set(form, name);
      if (signed[name]?.codec !== codec) {
        problems.push(`${name}: SIGNED_OPS has another entry for it`);
      }
      const listed = CODES[codec.name];
      if (listed !== undefined && listed !== codec.opType) {
        problems.push(
          `${name}: code ${hex(codec.opType)}, the list has ${hex(listed)}`
        );
      }
      for (const [otherName, code] of Object.entries(CODES)) {
        if (code === codec.opType && otherName !== codec.name) {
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
    const choice = (variantCase: number, primary: string) =>
      familyOperation(
        "EXAMPLE_CHOICE",
        0x09fa,
        primary,
        struct(`${primary}Body`, []),
        1,
        variantCase
      );
    const one = choice(1, "ExampleChoiceOne");
    const oneAgain = choice(1, "ExampleChoiceAgain");
    const three = choice(3, "ExampleChoiceThree");
    const four = choice(4, "ExampleChoiceFour");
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
      ai: {
        ops: {
          EXAMPLE_CHOICE_ONE: entry(one),
          EXAMPLE_CHOICE_AGAIN: entry(oneAgain),
          OTHER_CHOICE: entry(three),
          EXAMPLE_CHOICE_BOTH: { ...entry(four), pair: [0x09fe, 1] },
        },
      },
    };
    const signed = {
      EXAMPLE_TWICE: { codec: twice },
      EXAMPLE_MISNAMED: { codec: misnamed },
      NONCE_SKIP: { codec: recoded },
      EXAMPLE_TAKEN: { codec: taken },
      HANDLE_RELEASE: { codec: HANDLE_RELEASE },
      EXAMPLE_CHOICE_ONE: { codec: one },
      EXAMPLE_CHOICE_AGAIN: { codec: oneAgain },
      OTHER_CHOICE: { codec: three },
      EXAMPLE_CHOICE_BOTH: { codec: four },
    };
    expect(familyProblems(families, signed)).toEqual([
      "HANDLE_RELEASE: SIGNED_OPS has another entry for it",
      "EXAMPLE_MISNAMED: its codec is named EXAMPLE_OTHER",
      "EXAMPLE_TWICE: in money and wallet",
      "NONCE_SKIP: code 0x0299, the list has 0x0201",
      "EXAMPLE_TAKEN: the same form as HANDLE_RELEASE",
      "EXAMPLE_TAKEN: code 0x0130 is HANDLE_RELEASE's",
      "ExampleStruct: nested in money and wallet",
      "EXAMPLE_CHOICE_AGAIN: the same form as EXAMPLE_CHOICE_ONE",
      "OTHER_CHOICE: its codec is named EXAMPLE_CHOICE",
      "EXAMPLE_CHOICE_BOTH: both a case and an action",
    ]);
  });

  it("pin each nested struct as their file does", () => {
    for (const family of Object.values<OpFamily>(FAMILIES)) {
      for (const op of Object.values(family.ops)) {
        const pinned = pinnedTypes(op.codec.primaryType) ?? {};
        for (const [name, fields] of Object.entries(family.nested ?? {})) {
          if (pinned[name] !== undefined) {
            expect(pinned[name]).toEqual(members(fields));
          }
        }
      }
    }
  });

  it("reach SIGNED_OPS and the pinned types from their own file", () => {
    withExampleFamily(({ SIGNED_OPS: signed, pinnedTypes: pins }) => {
      expect(signed["EXAMPLE_PAYMENT"]).toEqual({
        codec: EXAMPLE_PAYMENT,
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

  it("keep an operation at its own version, with every struct its body nests, however deep", () => {
    withExampleFamily(({ SIGNED_OPS: signed, pinnedTypes: pins }) => {
      expect(signed["EXAMPLE_BATCH"]?.codec).toBe(EXAMPLE_BATCH);
      expect(EXAMPLE_BATCH.opVersion).toBe(2);
      expect(pins("ExampleBatch")).toEqual({
        ExampleBatch: [
          { name: "header", type: "TxHeader" },
          { name: "body", type: "ExampleBatchBody" },
        ],
        TxHeader: pinnedTypes("BalanceTransfer")?.["TxHeader"],
        ExampleBatchBody: members(EXAMPLE_FAMILY.ops.EXAMPLE_BATCH.pinned),
        ExampleLeg: members(EXAMPLE_FAMILY.nested.ExampleLeg),
        ExamplePayee: members(EXAMPLE_FAMILY.nested.ExamplePayee),
      });
    });
  });

  it("add a variant body form by form, each with its case or its action", () => {
    withExampleFamily(({ SIGNED_OPS: signed, pinnedTypes: pins }) => {
      expect(signed["EXAMPLE_CHOICE_ONE"]?.codec).toBe(EXAMPLE_CHOICE_ONE);
      expect(signed["EXAMPLE_CHOICE_TWO"]?.codec.variantCase).toBe(2);
      expect(signed["EXAMPLE_PROPOSE_PAYMENT"]).toEqual({
        codec: EXAMPLE_PROPOSE_PAYMENT,
        lanes: [0, 1, 4, 5, 6, 7],
        optional: [],
        pair: [0x09fe, 1],
      });
      expect(pins("ExampleChoiceTwo")).toMatchObject({
        ExampleChoiceTwoBody: [{ name: "amount", type: "uint64" }],
      });
      // The action is nested as its own operation pins its body.
      expect(pins("ExamplePropose2Payment")).toEqual({
        ExamplePropose2Payment: [
          { name: "header", type: "TxHeader" },
          { name: "body", type: "ExamplePropose2PaymentBody" },
        ],
        TxHeader: pinnedTypes("BalanceTransfer")?.["TxHeader"],
        ExamplePropose2PaymentBody: members(
          EXAMPLE_FAMILY.ops.EXAMPLE_PROPOSE_PAYMENT.pinned
        ),
        ExamplePaymentBody: members(EXAMPLE_FAMILY.ops.EXAMPLE_PAYMENT.pinned),
        ExamplePayee: members(EXAMPLE_FAMILY.nested.ExamplePayee),
      });
    });
  });
});
