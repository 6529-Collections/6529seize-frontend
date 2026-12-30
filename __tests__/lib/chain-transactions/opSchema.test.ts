/**
 * @jest-environment node
 */
import {
  bodyFields,
  opCodeOf,
  opNameOf,
  opSchemasOf,
  schemaFor,
} from "@/lib/chain-transactions/opSchema";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * GET /v1/ops as a record reads it: each operation's name, code, version
 * and body fields, a variant body by its cases; the schema of the version
 * a transaction was signed at, else the newest; and every operation the
 * chain defines named by its code even before the list answers.
 */

const SCHEMAS = opSchemasOf(CHAIN_OPS);

describe("the chain's list of operations", () => {
  it("reads every listed row, and each variant body by its cases", () => {
    expect(SCHEMAS).toHaveLength(CHAIN_OPS.filter((o) => o.listed).length);
    const serving = schemaFor(SCHEMAS, "SERVING_GRANT");
    if (serving === null) {
      throw new Error("SERVING_GRANT is listed");
    }
    expect(serving.body).toBeNull();
    expect(serving.cases.map((c) => c.key)).toEqual(["1", "2"]);
    expect(bodyFields(serving, {}, 2)?.map((f) => f.name)).toContain(
      "postBeforeSeconds"
    );
    expect(bodyFields(serving, {}, "2")?.length).toBe(7);
    expect(bodyFields(serving, {}, null)).toBeNull();
  });

  it("leaves out a row it can't read, and keeps the rest", () => {
    expect(
      opSchemasOf([
        {
          opType: 0x0103,
          opVersion: 1,
          name: "HANDLE_CLAIM",
          body: [{ name: "handle" }],
        },
        { opType: "0x0103", opVersion: 1, name: "HANDLE_CLAIM", body: [] },
        {
          opType: 0x0130,
          opVersion: 1,
          name: "HANDLE_RELEASE",
          body: [{ name: "expectedCurrent", type: "string" }],
        },
      ]).map((s) => s.name)
    ).toEqual(["HANDLE_RELEASE"]);
    expect(opSchemasOf("not a list")).toEqual([]);
  });

  it("gives the version a transaction was signed at, else the newest", () => {
    const rows = [
      {
        opType: 0x0105,
        opVersion: 1,
        name: "POLICY_SET",
        body: [{ name: "a", type: "uint8" }],
      },
      {
        opType: 0x0105,
        opVersion: 2,
        name: "POLICY_SET",
        body: [{ name: "b", type: "uint8" }],
      },
    ];
    const schemas = opSchemasOf(rows);
    expect(schemaFor(schemas, "POLICY_SET", 1)?.body?.[0]?.name).toBe("a");
    expect(schemaFor(schemas, 0x0105, 7)?.body?.[0]?.name).toBe("b");
    expect(schemaFor(schemas, "POLICY_SET")?.opVersion).toBe(2);
    expect(schemaFor(schemas, "NOPE")).toBeNull();
  });

  it("names every operation the chain defines by its code, the list's names first", () => {
    const unnamed = CHAIN_OPS.filter(
      (o) => opNameOf(o.opType) !== o.name || opCodeOf(o.name) !== o.opType
    );
    expect(unnamed.map((o) => o.name)).toEqual([]);
    const renamed = opSchemasOf([
      { opType: 0x0103, opVersion: 1, name: "HANDLE_TAKE", body: [] },
    ]);
    expect(opNameOf(0x0103, renamed)).toBe("HANDLE_TAKE");
    expect(opNameOf(0x2a01)).toBeNull();
  });
});
