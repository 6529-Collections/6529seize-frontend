/**
 * @jest-environment node
 */
import { FAMILIES, FAMILY_OPS } from "@/lib/chain/codec/families";
import type { FamilyOp, OpFamily } from "@/lib/chain/codec/families/types";
import { familyOperation, LaterOpType, OpType } from "@/lib/chain/codec/ops";
import { bytes32, struct, u64 } from "@/lib/chain/codec/schema";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import {
  SIGNED_OPS,
  type SignedOpName,
} from "@/lib/chain-transactions/signedOps";

/**
 * The family files (lib/chain/codec/families): each group of the
 * Transactions page adds the operations it signs in its own file. No two
 * files add the same operation or nested struct, none takes one the page
 * already signs, an operation keeps the code the chain's code list gives
 * its name, and what a file adds reaches SIGNED_OPS and the pinned types.
 */

const families: readonly OpFamily[] = Object.values(FAMILIES);
const familyOps: Readonly<Record<string, FamilyOp>> = FAMILY_OPS;
const members = (fields: readonly (readonly [string, string])[]) =>
  fields.map(([name, type]) => ({ name, type }));

describe("the family files", () => {
  it("each add operations and nested structs no other file adds", () => {
    const names = families.flatMap((f) => Object.keys(f.ops));
    expect(new Set(names).size).toBe(names.length);
    expect(Object.keys(familyOps).sort()).toEqual([...names].sort());
    const nested = families.flatMap((f) => Object.keys(f.nested ?? {}));
    expect(new Set(nested).size).toBe(nested.length);
  });

  it("add none the page already signs", () => {
    for (const [name, op] of Object.entries(familyOps)) {
      expect([name, SIGNED_OPS[name as SignedOpName].codec]).toEqual([
        name,
        op.codec,
      ]);
    }
  });

  it("keep the code the chain's code list gives an operation's name", () => {
    const codes: Readonly<Record<string, number>> = {
      ...OpType,
      ...LaterOpType,
    };
    for (const [name, op] of Object.entries(familyOps)) {
      expect(op.codec.name).toBe(name);
      const others = Object.entries(codes).filter(
        ([other, code]) => code === op.codec.opType && other !== name
      );
      expect([name, others]).toEqual([name, []]);
    }
  });

  it("pin each nested struct as their file does", () => {
    for (const family of families) {
      for (const op of Object.values(family.ops)) {
        const pinned = pinnedTypes(op.codec.primaryType);
        for (const [, type] of op.pinned) {
          const fields = family.nested?.[type.replace("[]", "")];
          if (fields !== undefined) {
            expect(pinned?.[type.replace("[]", "")]).toEqual(members(fields));
          }
        }
      }
    }
  });

  it("reach SIGNED_OPS and the pinned types from their own file", () => {
    const payee = struct("ExamplePayee", [["id", bytes32]]);
    const codec = familyOperation(
      "EXAMPLE_PAYMENT",
      0x09fe,
      "ExamplePayment",
      struct("ExamplePaymentBody", [
        ["amount", u64],
        ["to", payee],
      ])
    );
    jest.isolateModules(() => {
      jest.doMock("@/lib/chain/codec/families/money", () => ({
        MONEY_FAMILY: {
          ops: {
            EXAMPLE_PAYMENT: {
              codec,
              lanes: [3],
              pinned: [
                ["amount", "uint64"],
                ["to", "ExamplePayee"],
              ],
            },
          },
          nested: { ExamplePayee: [["id", "bytes32"]] },
        },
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
        codec,
        lanes: [3],
        optional: [],
      });
      expect(signed["BALANCE_TRANSFER"]).toEqual(SIGNED_OPS.BALANCE_TRANSFER);
      expect(pins("ExamplePayment")).toMatchObject({
        ExamplePayment: [
          { name: "header", type: "TxHeader" },
          { name: "body", type: "ExamplePaymentBody" },
        ],
        ExamplePaymentBody: [
          { name: "amount", type: "uint64" },
          { name: "to", type: "ExamplePayee" },
        ],
        ExamplePayee: [{ name: "id", type: "bytes32" }],
      });
      expect(pins("BalanceTransfer")).toEqual(pinnedTypes("BalanceTransfer"));
    });
  });
});
