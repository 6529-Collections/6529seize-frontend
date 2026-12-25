/**
 * @jest-environment node
 */
import { keccak256, stringToBytes, type Hex } from "viem";
import type { Registrations } from "@/lib/provenance-core/registry";
import { registrationPlan } from "@/lib/provenance-site/registrations";

const id = (literal: string): Hex => keccak256(stringToBytes(literal));
const JCS = id("RFC8785_JCS");
const CID = `0x01551220${"11".repeat(32)}` as Hex;
const OTHER_CID = `0x01551220${"22".repeat(32)}` as Hex;

const schema = (literal: string, digest: string, cid: Hex = CID) => ({
  id: id(literal),
  literal,
  registeredAt: 1,
  documentHash: {
    algorithm: 1,
    digest: `0x${digest.repeat(32)}` as Hex,
    canonicalizationId: JCS,
  },
  cid,
  chunkCount: 0,
  documentLength: 0,
});

const source: Registrations = {
  canonicalizations: [
    { id: JCS, literal: "RFC8785_JCS", registeredAt: 1, specCid: CID },
    {
      id: id("RAW_BYTES"),
      literal: "RAW_BYTES",
      registeredAt: 1,
      specCid: CID,
    },
  ],
  recordTypes: [
    { id: id("PRV_ENTITY"), literal: "PRV_ENTITY", registeredAt: 1 },
    { id: id("PRV_RELATION"), literal: "PRV_RELATION", registeredAt: 1 },
  ],
  schemas: [schema("PRV_ENTITY_V1.3", "aa"), schema("PRV_RELATION_V1.3", "bb")],
};

const empty: Registrations = {
  canonicalizations: [],
  recordTypes: [],
  schemas: [],
};

describe("registrationPlan", () => {
  it("registers everything a new registry lacks, canonical forms first", () => {
    const plan = registrationPlan(source, empty);
    expect(plan.actions.map((a) => a.kind)).toEqual([
      "registerCanonicalization",
      "registerCanonicalization",
      "registerRecordType",
      "registerRecordType",
      "registerSchema",
      "registerSchema",
    ]);
    expect(plan.counts).toEqual({
      canonicalizations: 2,
      recordTypes: 2,
      schemas: 2,
    });
    expect(plan.conflicts).toEqual([]);
    expect(plan.actions[4]).toEqual({
      kind: "registerSchema",
      literal: "PRV_ENTITY_V1.3",
      documentHash: source.schemas[0]!.documentHash,
      cid: CID,
      document: "0x",
    });
  });

  it("adds nothing to a registry that holds the same registrations", () => {
    const plan = registrationPlan(source, source);
    expect(plan.actions).toEqual([]);
    expect(plan.conflicts).toEqual([]);
  });

  it("leaves out a literal held with other values and reports it", () => {
    const target: Registrations = {
      canonicalizations: [
        { ...source.canonicalizations[0]!, specCid: OTHER_CID },
      ],
      recordTypes: [source.recordTypes[0]!],
      schemas: [schema("PRV_ENTITY_V1.3", "cc")],
    };
    const plan = registrationPlan(source, target);
    expect(plan.conflicts).toEqual(["RFC8785_JCS", "PRV_ENTITY_V1.3"]);
    expect(
      plan.actions.map((a) => ("literal" in a ? a.literal : a.kind))
    ).toEqual(["RAW_BYTES", "PRV_RELATION", "PRV_RELATION_V1.3"]);
  });
});
