/**
 * @jest-environment node
 */
// The profile core checks a reader makes against the registry version, and the
// subject a reference names, as the profile's core.md gives them.
import fs from "node:fs";
import path from "node:path";
import type { Hex } from "viem";
import {
  checkProfileVersion,
  profileSubjectId,
  readProfileCore,
  referencedSubjectId,
} from "@/lib/museum/onchain/profile";

const EXAMPLE = path.join(
  __dirname,
  "..",
  "..",
  "..",
  "fixtures",
  "museum-onchain-profile",
  "v1-2-examples",
  "entity.century-31.v1-2.json"
);

const work = JSON.parse(fs.readFileSync(EXAMPLE, "utf8")) as {
  envelope: {
    recordType: string;
    schema: string;
    subjectId: Hex;
    version: number;
    effectiveAt: number;
  };
  payload: Record<string, unknown>;
};

const facts = {
  subjectId: work.envelope.subjectId,
  recordType: work.envelope.recordType,
  schemaLiteral: work.envelope.schema,
  effectiveAt: work.envelope.effectiveAt,
  version: work.envelope.version,
};

function check(
  change: Record<string, unknown>,
  factsChange: Partial<typeof facts> = {}
) {
  return checkProfileVersion(readProfileCore({ ...work.payload, ...change }), {
    ...facts,
    ...factsChange,
  });
}

describe("checkProfileVersion", () => {
  it("accepts the example as its version holds it", () => {
    expect(check({})).toBeNull();
  });

  it("requires one of the profile's revision reasons on every version", () => {
    const later = { version: 2 };
    expect(check({ revision: { reason: "update" } }, later)).toBeNull();
    expect(check({ revision: { reason: "correction" } }, later)).toBeNull();
    // `revision.reason` is required, and the schemas allow five reasons.
    expect(check({ revision: undefined }, later)).toBe("revision");
    expect(check({ revision: {} }, later)).toBe("revision");
    expect(check({ revision: { reason: "edited" } }, later)).toBe("revision");
    expect(check({ revision: undefined })).toBe("revision");
  });

  it("refuses an effective time that names no real UTC time", () => {
    // 30 February: Date.parse in V8 reads it as 2 March, 10:00 UTC.
    expect(
      check(
        { effective_at: "2026-02-30T10:00:00Z" },
        { effectiveAt: Date.UTC(2026, 2, 2, 10) / 1000 }
      )
    ).toBe("effective_at");
    // Hour 24: Date.parse in V8 reads it as midnight of the next day.
    expect(
      check(
        { effective_at: "2026-08-01T24:00:00Z" },
        { effectiveAt: Date.UTC(2026, 7, 2) / 1000 }
      )
    ).toBe("effective_at");
    expect(
      check(
        { effective_at: "2026-08-02T06:29:60Z" },
        { effectiveAt: Date.UTC(2026, 7, 2, 6, 30) / 1000 }
      )
    ).toBe("effective_at");
    expect(
      check(
        { effective_at: "2028-02-29T00:00:00Z" },
        { effectiveAt: Date.UTC(2028, 1, 29) / 1000 }
      )
    ).toBeNull();
  });
});

describe("referencedSubjectId", () => {
  const ns = "6529networkmuseum";
  const here = "eip155:11155111:0xd21b24ae64d82685b0752db11fe6af473999a55c";
  const elsewhere =
    "eip155:11155111:0x10e1c00d13c9281d9aed0c8581c41fea95c2bc03";
  const subject = profileSubjectId(ns, "PRV_ENTITY", "6529NM-W-0001");

  it("derives a subject reference inside this registry", () => {
    expect(
      referencedSubjectId(
        { record_type: "PRV_ENTITY", local_id: "6529NM-W-0001" },
        ns,
        here
      )
    ).toBe(subject);
  });

  it("reads a record reference to this registry", () => {
    expect(
      referencedSubjectId(
        { registry: here, subject: `0x${subject.slice(2).toUpperCase()}` },
        ns,
        here
      )
    ).toBe(subject);
  });

  it("does not read a reference to another registry as a subject here", () => {
    expect(
      referencedSubjectId(
        {
          registry: elsewhere,
          subject,
          record_type: "PRV_ENTITY",
          local_id: "6529NM-W-0001",
        },
        ns,
        here
      )
    ).toBeNull();
    // A record reference without a subject names nothing here either.
    expect(
      referencedSubjectId(
        {
          registry: here,
          record_type: "PRV_ENTITY",
          local_id: "6529NM-W-0001",
        },
        ns,
        here
      )
    ).toBeNull();
    expect(
      referencedSubjectId(
        "eip155:1/erc721:0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270/100000031",
        ns,
        here
      )
    ).toBeNull();
  });
});
