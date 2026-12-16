/**
 * @jest-environment node
 */
// Made-up tokens, works and figures: test data only.
import type { Hex } from "viem";

import { t } from "@/i18n/messages";
import { opSchemasOf } from "@/lib/chain-transactions/opSchema";
import {
  recordModel,
  type RecordModel,
} from "@/lib/chain-transactions/recordModel";
import type { RecordPart } from "@/lib/chain-transactions/records/types";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The burns' records in words. The review before signing shows a record's
 * sentence and none of its details, so each burn's sentence says what it
 * burns and how much, from the body alone; a body it can't read keeps the
 * plain sentence. An NFT's class is named in the sentence only, and the
 * record's details show its number only for a numbered one. Two refusals
 * whose words state what the chain does are held to it.
 */

const SCHEMAS = opSchemasOf(CHAIN_OPS);
const WALLET: Hex = `0x${"c3".repeat(20)}`;
const TOKEN: Hex = `0x4d2e${"8a1c".repeat(15)}`;
const WORK: Hex = `0x2f6d${"a3c8".repeat(15)}`;

/** Accounts as "<0x…>", phrases in en-US words. */
function text(part: RecordPart): string {
  if (typeof part === "string") {
    return part;
  }
  if ("account" in part) {
    return `<${part.account}>`;
  }
  return t(
    "en-US",
    part.words,
    Object.fromEntries(
      Object.entries(part.values ?? {}).map(([k, v]) => [k, text(v)])
    )
  );
}

/** A burn's record: as the review builds it (no state, no field lists), or as signed. */
const modelOf = (
  op: string,
  body: Record<string, unknown>,
  state: string | null = null
): RecordModel =>
  recordModel({
    source: {
      op,
      opType: null,
      opVersion: 1,
      body,
      signer: WALLET,
      principal: null,
    },
    state,
    schemas: state === null ? [] : SCHEMAS,
    locale: "en-US",
  });

const said = (m: RecordModel): string =>
  text({ words: m.what.key, values: m.what.values });

const details = (m: RecordModel): Record<string, string> =>
  Object.fromEntries(
    m.details.map((d) => [
      t("en-US", d.label),
      d.value.kind === "id" ? d.value.id : text(d.value.part),
    ])
  );

describe("a token burn's record", () => {
  it("says how many units of which token it burns, before signing and after", () => {
    expect(said(modelOf("ASSET_BURN", { assetId: TOKEN, amount: "25" }))).toBe(
      "burn 25 units of token 0x4d2e…8a1c"
    );
    expect(said(modelOf("ASSET_BURN", { assetId: TOKEN, amount: "1" }))).toBe(
      "burn 1 unit of token 0x4d2e…8a1c"
    );
    expect(
      said(modelOf("ASSET_BURN", { assetId: TOKEN, amount: "1250000" }))
    ).toBe("burn 1,250,000 units of token 0x4d2e…8a1c");
    expect(
      said(modelOf("ASSET_BURN", { assetId: TOKEN, amount: "25" }, "final"))
    ).toBe("burned 25 units of token 0x4d2e…8a1c");
    expect(
      said(modelOf("ASSET_BURN", { assetId: TOKEN, amount: 1 }, "final"))
    ).toBe("burned 1 unit of token 0x4d2e…8a1c");
  });

  it("keeps the plain sentence where the body can't be read", () => {
    for (const body of [
      { assetId: TOKEN },
      { amount: "25" },
      { assetId: "0x12", amount: "25" },
      { assetId: TOKEN, amount: "0" },
      { assetId: TOKEN, amount: "2.5" },
    ]) {
      expect(said(modelOf("ASSET_BURN", body))).toBe("burn some of a token");
    }
  });
});

describe("an NFT burn's record", () => {
  const alike = { workId: WORK, classIndex: 2, serial: "0", quantity: "2" };

  it("says how many NFTs of which class of which work it burns, before signing and after", () => {
    expect(said(modelOf("NFT_BURN", alike))).toBe(
      "burn 2 NFTs of class 2 of work 0x2f6d…a3c8"
    );
    expect(said(modelOf("NFT_BURN", { ...alike, quantity: 1 }))).toBe(
      "burn 1 NFT of class 2 of work 0x2f6d…a3c8"
    );
    expect(said(modelOf("NFT_BURN", { ...alike, quantity: "1200" }))).toBe(
      "burn 1,200 NFTs of class 2 of work 0x2f6d…a3c8"
    );
    expect(said(modelOf("NFT_BURN", alike, "final"))).toBe(
      "burned 2 NFTs of class 2 of work 0x2f6d…a3c8"
    );
  });

  it("names a numbered NFT by its number", () => {
    const numbered = { ...alike, classIndex: 3, serial: "17", quantity: "1" };
    expect(said(modelOf("NFT_BURN", numbered))).toBe(
      "burn NFT number 17 of class 3 of work 0x2f6d…a3c8"
    );
    expect(said(modelOf("NFT_BURN", numbered, "final"))).toBe(
      "burned NFT number 17 of class 3 of work 0x2f6d…a3c8"
    );
  });

  it("keeps the plain sentence where the body can't be read", () => {
    for (const body of [
      { workId: WORK, classIndex: 2, serial: "0" },
      { ...alike, quantity: "0" },
      { ...alike, workId: "0x12" },
      { ...alike, classIndex: "two" },
      { ...alike, serial: null },
    ]) {
      expect(said(modelOf("NFT_BURN", body))).toBe("burn an NFT");
    }
  });

  it("keeps the class out of its details, and shows the number only for a numbered NFT, by the sentence's word", () => {
    const plain = details(modelOf("NFT_BURN", alike, "final"));
    expect(plain).not.toHaveProperty("Class");
    expect(plain).not.toHaveProperty("Number");
    expect(plain).not.toHaveProperty("Serial");
    const numbered = details(
      modelOf(
        "NFT_BURN",
        { ...alike, classIndex: 3, serial: "17", quantity: "1" },
        "final"
      )
    );
    expect(numbered).not.toHaveProperty("Class");
    expect(numbered).not.toHaveProperty("Serial");
    expect(numbered["Number"]).toBe("17");
  });

  it("says both things the chain can't find for a burn: the class, or a numbered NFT", () => {
    // chain-exec handlers/nft.rs: class_for_serial's existing_class, and
    // held_unit's NOT_FOUND on field 3 for a number with no NFT.
    const words = t("en-US", "transactions.records.NFT_BURN.refused.NOT_FOUND");
    expect(words).toMatch(/class/);
    expect(words).toMatch(/number/);
  });
});

describe("a creator's answer to a draft work", () => {
  it("says a draft is gone only once refused, which anyone may do after its time ran out", () => {
    // chain-exec handlers/nft.rs: an expired draft stays (DRAFT_EXPIRED)
    // until `refuse` deletes it.
    const words = t(
      "en-US",
      "transactions.records.CREATOR_ACCEPT.refused.NOT_FOUND"
    );
    expect(words).toMatch(/refused/);
    expect(words).not.toMatch(/expired draft is deleted/);
  });
});
