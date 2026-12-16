/**
 * @jest-environment node
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { FAMILIES } from "@/lib/chain/codec/families";
import type { OpFamily } from "@/lib/chain/codec/families/types";
import {
  familyOperation,
  HANDLE_RELEASE,
  type OperationSchema,
} from "@/lib/chain/codec/ops";
import { bytes32, optional, struct, u64 } from "@/lib/chain/codec/schema";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { opSchemasOf } from "@/lib/chain-transactions/opSchema";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import { CHAIN_OPS } from "@/tests/support/chainOps";

import {
  CLASHING_FAMILY,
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
 * list gives its name, no two entries are the same form or share a
 * primary type, a field left out is an optional one, a nested struct takes
 * a name of its own, and what a file adds reaches SIGNED_OPS and the
 * pinned types, never in place of the page's own.
 */

/** Each operation's code, as GET /v1/ops lists it at rule version 16. */
const CODES: Readonly<Record<string, number>> = Object.fromEntries(
  CHAIN_OPS.filter((op) => op.listed).map((op) => [op.name, op.opType])
);
const hex = (code: number) => `0x${code.toString(16).padStart(4, "0")}`;

/** EIP-712's own types, which no nested struct's name may take. */
const ATOMIC = /^(address|bool|string|bytes\d*|u?int\d*)$/;

/** What the page pins of itself and of no family file. */
interface OwnPins {
  /** Every type of each operation and case GET /v1/ops lists. */
  readonly types: ReadonlySet<string>;
  /** Its pinned types for a primary type; null for one it pins no body of. */
  readonly pinned: typeof pinnedTypes;
}

/** The page's own pins, read with no family file loaded. */
function ownPins(): OwnPins {
  const FAMILY_INDEX = "@/lib/chain/codec/families";
  let out: OwnPins = { types: new Set(), pinned: () => null };
  jest.isolateModules(() => {
    jest.doMock(FAMILY_INDEX, () => ({
      FAMILIES: {},
      FAMILY_OPS: {},
      FAMILY_BODIES: {},
      FAMILY_NESTED: {},
    }));
    const own = (
      require("@/lib/chain-identity/typedDataTypes") as {
        pinnedTypes: typeof pinnedTypes;
      }
    ).pinnedTypes;
    const primaries = opSchemasOf(CHAIN_OPS.filter((op) => op.listed)).flatMap(
      (s) => [s.primaryType, ...s.cases.map((c) => c.primaryType)]
    );
    out = {
      types: new Set(
        primaries.flatMap((p) => (p === null ? [] : Object.keys(own(p) ?? {})))
      ),
      pinned: own,
    };
  });
  jest.dontMock(FAMILY_INDEX);
  return out;
}

const OWN_PINS = ownPins();

function familyProblems(
  families: Readonly<Record<string, OpFamily>>,
  signed: Readonly<Record<string, { readonly codec: OperationSchema }>>,
  own: OwnPins = OWN_PINS
): string[] {
  /**
   * Whether the page pins `type` itself: as a type of an operation the
   * chain lists, or as a primary type or `<Op>Body` of a body it pins,
   * listed or not (BODIES).
   */
  const pagePins = (type: string): boolean =>
    own.types.has(type) ||
    own.pinned(type) !== null ||
    own.pinned(type.replace(/Body$/, "")) !== null;
  const problems: string[] = [];
  const opFile = new Map<string, string>();
  const nestedFile = new Map<string, string>();
  const formOf = new Map<string, string>();
  const primaryOf = new Map<string, string>();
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
      // A real operation's name can take a form key's shape (IDENTITY_MERGE_STEP).
      if (isForm && CODES[name] !== undefined) {
        problems.push(`${name}: a form keyed by an operation's own name`);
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
      const primary = codec.primaryType;
      if (pagePins(primary) || pagePins(`${primary}Body`)) {
        problems.push(`${name}: its type ${primary} is the page's own`);
      }
      const typeOf = primaryOf.get(primary);
      if (typeOf !== undefined && typeOf !== name) {
        problems.push(`${name}: its type ${primary} is also ${typeOf}'s`);
      }
      primaryOf.set(primary, name);
      const fields = new Map(codec.body.fields);
      for (const field of op.optional ?? []) {
        if (fields.get(field)?.kind !== "optional") {
          problems.push(
            `${name}: ${field} isn't an optional field of its body`
          );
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
  // No nested struct takes an operation's type or its body's (`<Op>Body`),
  // under which pinnedTypes finds that operation's own pinned body.
  for (const type of nestedFile.keys()) {
    if (ATOMIC.test(type)) {
      problems.push(`${type}: an EIP-712 type's own name`);
    } else if (pagePins(type)) {
      problems.push(`${type}: the page pins it already`);
    } else if (
      primaryOf.has(type) ||
      primaryOf.has(type.replace(/Body$/, ""))
    ) {
      problems.push(`${type}: an operation's own type`);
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
    const op = (name: string, code: number, primary = `Example${name}`) =>
      familyOperation(name, code, primary, struct(`${primary}Body`, []));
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
        { variantCase }
      );
    const one = choice(1, "ExampleChoiceOne");
    const oneAgain = choice(1, "ExampleChoiceAgain");
    const three = choice(3, "ExampleChoiceThree");
    const four = choice(4, "ExampleChoiceFour");
    const mergeForm = familyOperation(
      "IDENTITY_MERGE",
      CODES["IDENTITY_MERGE"] ?? 0,
      "ExampleMergeForm",
      struct("ExampleMergeFormBody", []),
      { variantCase: 2 }
    );
    const restated = op("EXAMPLE_RESTATED", 0x09f8, "HandleRelease");
    // A body the page pins that the chain's rule version 16 list leaves out.
    const later = op("EXAMPLE_LATER", 0x09f5, "SubmissionEdit");
    const typeTwice = op("EXAMPLE_TYPE_TWICE", 0x09f7, "ExampleChoiceOne");
    const leftOut = familyOperation(
      "EXAMPLE_LEFT_OUT",
      0x09f6,
      "ExampleLeftOut",
      struct("ExampleLeftOutBody", [
        ["amount", u64],
        ["memo", optional(bytes32)],
      ])
    );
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
          IDENTITY_MERGE_STEP: entry(mergeForm),
        },
      },
      votes: {
        ops: {
          EXAMPLE_RESTATED: entry(restated),
          EXAMPLE_LATER: entry(later),
          EXAMPLE_TYPE_TWICE: entry(typeTwice),
          EXAMPLE_LEFT_OUT: {
            ...entry(leftOut),
            optional: ["memo", "amount", "nope"],
          },
        },
        nested: {
          uint8: [],
          GrantScope: [],
          ExampleChoiceOneBody: [],
          TxHeader: [],
          SubmissionEditBody: [],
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
      IDENTITY_MERGE_STEP: { codec: mergeForm },
      EXAMPLE_RESTATED: { codec: restated },
      EXAMPLE_LATER: { codec: later },
      EXAMPLE_TYPE_TWICE: { codec: typeTwice },
      EXAMPLE_LEFT_OUT: { codec: leftOut },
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
      "IDENTITY_MERGE_STEP: a form keyed by an operation's own name",
      "EXAMPLE_RESTATED: its type HandleRelease is the page's own",
      "EXAMPLE_LATER: its type SubmissionEdit is the page's own",
      "EXAMPLE_TYPE_TWICE: its type ExampleChoiceOne is also EXAMPLE_CHOICE_ONE's",
      "EXAMPLE_LEFT_OUT: amount isn't an optional field of its body",
      "EXAMPLE_LEFT_OUT: nope isn't an optional field of its body",
      "uint8: an EIP-712 type's own name",
      "GrantScope: the page pins it already",
      "ExampleChoiceOneBody: an operation's own type",
      "TxHeader: the page pins it already",
      "SubmissionEditBody: the page pins it already",
    ]);
  });

  it("never replace what the page signs already, however a file restates it", () => {
    expect(familyProblems({ money: CLASHING_FAMILY }, SIGNED_OPS)).toEqual([
      "BALANCE_TRANSFER: SIGNED_OPS has another entry for it",
      "BALANCE_TRANSFER: its type BalanceTransfer is the page's own",
      "Scope: the page pins it already",
      "GrantScope: the page pins it already",
    ]);
    withExampleFamily(({ SIGNED_OPS: signed, pinnedTypes: pins }) => {
      expect(signed["BALANCE_TRANSFER"]).toEqual(SIGNED_OPS.BALANCE_TRANSFER);
      for (const primary of [
        "BalanceTransfer",
        "CapabilityGrant",
        "PtdhGrant",
      ]) {
        expect([primary, pins(primary)]).toEqual([
          primary,
          pinnedTypes(primary),
        ]);
      }
    }, CLASHING_FAMILY);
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

  it("pin the structs a body nests in the order first named, level by level", () => {
    // A made-up body that branches: `a` and `b` each name a struct, and
    // a's struct names a third. Level by level, b's struct comes before
    // the one a's names.
    const leaf = struct("ExampleTreeC", [["id", bytes32]]);
    const tree = {
      ops: {
        EXAMPLE_TREE: {
          codec: familyOperation(
            "EXAMPLE_TREE",
            0x09f4,
            "ExampleTree",
            struct("ExampleTreeBody", [
              ["a", struct("ExampleTreeA", [["c", leaf]])],
              ["b", struct("ExampleTreeB", [["amount", u64]])],
            ])
          ),
          pinned: [
            ["a", "ExampleTreeA"],
            ["b", "ExampleTreeB"],
          ],
        },
      },
      nested: {
        ExampleTreeA: [["c", "ExampleTreeC"]],
        ExampleTreeB: [["amount", "uint64"]],
        ExampleTreeC: [["id", "bytes32"]],
      },
    } as const satisfies OpFamily;
    withExampleFamily(({ pinnedTypes: pins }) => {
      expect(Object.keys(pins("ExampleTree") ?? {})).toEqual([
        "ExampleTree",
        "TxHeader",
        "ExampleTreeBody",
        "ExampleTreeA",
        "ExampleTreeB",
        "ExampleTreeC",
      ]);
    }, tree);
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

/** lib/chain/codec: the import rule names each file by its path from here. */
const CODEC_DIR = path.resolve(__dirname, "../../../../lib/chain/codec");

/** The files any family file or codec file it imports can import. */
const BASE_FILES: ReadonlySet<string> = new Set([
  "ops.ts",
  "schema.ts",
  "families/types.ts",
]);

/**
 * The file `spec` names when `file` imports it, by its path from
 * lib/chain/codec; null for a package or a file outside the folder.
 */
function codecPath(file: string, spec: string): string | null {
  const alias = "@/lib/chain/codec/";
  let target: string;
  if (spec.startsWith(alias)) {
    target = spec.slice(alias.length);
  } else if (spec.startsWith(".")) {
    target = path.posix.join(path.posix.dirname(file), spec);
  } else {
    return null;
  }
  if (target.startsWith("..")) {
    return null;
  }
  return target.endsWith(".ts") ? target : `${target}.ts`;
}

/** The family files: every file in families but the index. */
function familyFiles(): string[] {
  return readdirSync(path.join(CODEC_DIR, "families"))
    .filter((name) => name.endsWith(".ts") && name !== "index.ts")
    .map((name) => `families/${name}`);
}

/** A file of lib/chain/codec as it is now; undefined for no such file. */
function readCodec(file: string): string | undefined {
  const full = path.join(CODEC_DIR, file);
  return existsSync(full) ? readFileSync(full, "utf8") : undefined;
}

interface ImportCheck {
  /** Each import the rule refuses, as "<file> imports <what it names>". */
  readonly problems: readonly string[];
  /** The codec files beside ops.ts that the family files import, each read. */
  readonly codecFiles: readonly string[];
}

/**
 * Holds `files` to the rule in families/types.ts: a family file imports
 * only ops.ts, schema.ts and families/types.ts, or a codec file beside
 * ops.ts that imports only those or another such file. Every import is
 * read, type-only ones and re-exports too.
 */
function importCheck(
  files: readonly string[],
  read: (file: string) => string | undefined
): ImportCheck {
  const problems: string[] = [];
  const codecFiles = new Set<string>();
  const visit = (file: string, source: string): void => {
    const { importedFiles } = ts.preProcessFile(source, true, true);
    for (const { fileName: spec } of importedFiles) {
      const target = codecPath(file, spec);
      if (target !== null && BASE_FILES.has(target)) {
        continue;
      }
      if (target === null || target.includes("/")) {
        problems.push(`${file} imports ${spec}`);
        continue;
      }
      const codec = read(target);
      if (codec === undefined) {
        problems.push(`${file} imports ${spec}, which is no file`);
      } else if (!codecFiles.has(target)) {
        codecFiles.add(target);
        visit(target, codec);
      }
    }
  };
  for (const file of files) {
    visit(file, read(file) ?? "");
  }
  return { problems, codecFiles: [...codecFiles].sort() };
}

describe("a family file's imports", () => {
  // signedOps.ts and typedDataTypes.ts import the families: an import of
  // either back, from a family file or from a codec file it imports,
  // would leave a family's values undefined when it loads.
  it("are ops, schema and types, or codec files that import only those", () => {
    const files = familyFiles();
    expect(files).toContain("families/wallet.ts");
    const { problems, codecFiles } = importCheck(files, readCodec);
    expect(problems).toEqual([]);
    // The wallet family's bodies: each file's own imports were read.
    expect(codecFiles).toEqual(
      expect.arrayContaining(["sharedOps.ts", "walletOps.ts"])
    );
  });

  it("are refused when a family file or a codec file it imports names another", () => {
    const sources: Readonly<Record<string, string>> = {
      "families/fine.ts": [
        'import { struct } from "../schema";',
        'import { OpType } from "@/lib/chain/codec/ops";',
        'import type { OpFamily } from "./types";',
        'import { SHARED_BODY } from "../shared";',
      ].join("\n"),
      "shared.ts": [
        'import { u8 } from "./schema";',
        'export type { SignedOpName } from "@/lib/chain-transactions/signedOps";',
      ].join("\n"),
      "families/back.ts":
        'import type { PinnedTypes } from "../../../chain-identity/typedDataTypes";',
      "families/sibling.ts": 'import { MONEY_FAMILY } from "./money";',
      "families/missing.ts": 'import { BODY } from "../nowhere";',
      "families/package.ts": 'import type { Hex } from "viem";',
    };
    const files = Object.keys(sources).filter((file) =>
      file.startsWith("families/")
    );
    expect(importCheck(files, (file) => sources[file])).toEqual({
      problems: [
        "shared.ts imports @/lib/chain-transactions/signedOps",
        "families/back.ts imports ../../../chain-identity/typedDataTypes",
        "families/sibling.ts imports ./money",
        "families/missing.ts imports ../nowhere, which is no file",
        "families/package.ts imports viem",
      ],
      codecFiles: ["shared.ts"],
    });
  });
});
