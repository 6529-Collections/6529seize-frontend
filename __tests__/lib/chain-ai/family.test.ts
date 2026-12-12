/**
 * @jest-environment node
 */
import { encodeType } from "@/lib/chain/codec/eip712";
import { AI_FAMILY } from "@/lib/chain/codec/families/ai";
import { AI_OPERATIONS } from "@/lib/chain-ai/ops";

/**
 * The AI family file (lib/chain/codec/families/ai.ts) writes each body as
 * lib/chain-ai/ops.ts does, whose bodies the validator's vectors hold
 * (ops.test.ts): the same code, version, case, primary type and struct.
 */
describe("the AI family file", () => {
  const family = Object.values(AI_FAMILY.ops).map((op) => op.codec);

  it("adds every 6529 AI operation and case, and nothing else", () => {
    expect(family.map((codec) => codec.primaryType).sort()).toEqual(
      AI_OPERATIONS.map((op) => op.primaryType).sort()
    );
  });

  it.each(AI_OPERATIONS.map((op) => [op.primaryType, op] as const))(
    "writes %s as the operations file does",
    (primary, op) => {
      const codec = family.find((c) => c.primaryType === primary);
      expect(codec?.name).toBe(op.name);
      expect(codec?.opType).toBe(op.opType);
      expect(codec?.opVersion).toBe(op.opVersion);
      expect(codec?.variantCase).toBe(op.variantCase ?? undefined);
      expect(codec?.body).toEqual(op.body);
      expect(codec === undefined ? null : encodeType(codec.body)).toBe(
        encodeType(op.body)
      );
    }
  );
});
