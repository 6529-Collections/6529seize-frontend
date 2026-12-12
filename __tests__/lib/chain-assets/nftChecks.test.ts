/**
 * @jest-environment node
 */
import STEP_SIX from "@/__tests__/lib/chain/fixtures/nftStep6Vectors.json";
import {
  CLASS_ADD,
  COLLECTION_CREATE,
  CREATOR_ACCEPT,
  type ClassAddBody,
  type CollectionCreateBody,
  type CreatorAcceptBody,
} from "@/lib/chain/codec/families/assets";
import { decodeCe, hexBytes } from "@/lib/chain/codec/ce";
import { ChainResultCode, resultDetail } from "@/lib/chain/codec/errors";
import {
  classAddProblem,
  collectionCreateProblem,
  creatorAcceptProblem,
  isCidOrEmpty,
  type StepSixProblem,
} from "@/lib/chain-assets/nftChecks";
import type { NftTerms } from "@/lib/chain-assets/works";

/**
 * The chain's step-6 checks of a collection, acceptance and class body,
 * case by case against the validator's own (vectors-nft.json's
 * `nftStep6`, nftStep6Vectors.json): the first problem's code, field and
 * item, or none, under rule version 12's terms (chain-tx `rules.rs`
 * nft_preview).
 */

const TERMS: NftTerms = {
  collectionCreateFee: 0n,
  workCreateFee: 0n,
  maxWorkCreators: 16,
  maxWorkClasses: 16,
  maxSplitRecipients: 16,
  maxMintRecipients: 16,
  maxMintUnits: 16,
  maxRoyaltyBps: 10_000,
  draftLifeMs: 30 * 86_400_000,
};

/** A problem as the vectors write it: [code, field << 16 | item]. */
const asResult = (p: StepSixProblem | null): readonly [number, number] =>
  p === null
    ? [0, 0]
    : [ChainResultCode[p.code], resultDetail(p.field, p.item)];

const CHECKS: Readonly<
  Record<
    string,
    { name: string; run: (bytes: Uint8Array) => StepSixProblem | null }
  >
> = {
  "0x1405": {
    name: "COLLECTION_CREATE",
    run: (b) =>
      collectionCreateProblem(
        decodeCe(COLLECTION_CREATE.body, b) as CollectionCreateBody
      ),
  },
  "0x1410": {
    name: "CREATOR_ACCEPT",
    run: (b) =>
      creatorAcceptProblem(
        decodeCe(CREATOR_ACCEPT.body, b) as CreatorAcceptBody
      ),
  },
  "0x1411": {
    name: "CLASS_ADD",
    run: (b) =>
      classAddProblem(decodeCe(CLASS_ADD.body, b) as ClassAddBody, TERMS),
  },
};

const CASES = STEP_SIX.cases.map((c) => [c.name, c] as const);

describe("the step-6 vectors", () => {
  it("are the validator's, pinned, for the three bodies", () => {
    expect(STEP_SIX.source).toMatchObject({
      commit: "0d5bd14f8",
      sha256:
        "8ea69927deee8c494e922f6744fc83f67d9f17991229b5780764fe36e26f49fa",
      part: "nftStep6",
    });
    expect(STEP_SIX.cases).toHaveLength(49);
    expect(new Set(STEP_SIX.cases.map((c) => c.op))).toEqual(
      new Set(Object.keys(CHECKS))
    );
    // WORK_CREATE (0x1407) is checked with the content screens, not here.
    expect(STEP_SIX.source.ops).toEqual(["0x1405", "0x1410", "0x1411"]);
    expect(STEP_SIX.cases.filter((c) => c.op === "0x1407")).toEqual([]);
    // Each of the three has cases that pass and cases that fail.
    for (const op of Object.keys(CHECKS)) {
      const results = STEP_SIX.cases
        .filter((c) => c.op === op)
        .map((c) => c.result[0]);
      expect(results).toContain(0);
      expect(results.some((code) => code !== 0)).toBe(true);
    }
  });
});

describe("the chain's step-6 checks, case by case", () => {
  it.each(CASES)("%s", (_name, c) => {
    const check = CHECKS[c.op];
    expect(check).toBeDefined();
    expect(asResult(check?.run(hexBytes(c.body)) ?? null)).toEqual(c.result);
  });
});

describe("a CID, or none", () => {
  it("takes none, a one-byte codec or a two-byte one, and nothing else", () => {
    const digest = "12" + "20" + "07".repeat(32);
    expect(isCidOrEmpty("0x")).toBe(true);
    expect(isCidOrEmpty(`0x0155${digest}`)).toBe(true);
    expect(isCidOrEmpty(`0x018101${digest}`)).toBe(true);
    // A two-byte codec must be the shortest way to write it.
    expect(isCidOrEmpty(`0x018000${digest}`)).toBe(false);
    expect(isCidOrEmpty(`0x0255${digest}`)).toBe(false);
    expect(isCidOrEmpty(`0x0155${"1221"}${"07".repeat(32)}`)).toBe(false);
    expect(isCidOrEmpty("0x0101")).toBe(false);
  });
});
