/**
 * @jest-environment node
 */
// Made-up identities and wallets: test data only.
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
 * The records of a wallet's own transactions say what was signed: the
 * wallet a permission goes to and its fee limit.
 */

const SCHEMAS = opSchemasOf(CHAIN_OPS);
const CURRENCY: Hex = `0x${"cc".repeat(32)}`;
const ALICE: Hex = `0x${"a1".repeat(32)}`;
const SIGNER: Hex = `0x${"c3".repeat(20)}`;
const BOB: Hex = `0x${"b2".repeat(20)}`;

/** A wallet's address in a 32-byte word, as a body holds it. */
const word = (address: string): Hex => `0x${"0".repeat(24)}${address.slice(2)}`;

/** A part of a sentence or a detail as plain en-US text. */
function textOf(part: RecordPart): string {
  if (typeof part === "string") {
    return part;
  }
  if ("account" in part) {
    return part.account;
  }
  return t(
    "en-US",
    part.words,
    Object.fromEntries(
      Object.entries(part.values ?? {}).map(([name, value]) => [
        name,
        textOf(value),
      ])
    )
  );
}

function model(
  op: string,
  opVersion: number,
  body: Record<string, unknown>,
  state: string | null = null
): RecordModel {
  return recordModel({
    source: {
      op,
      opType: null,
      opVersion,
      body,
      signer: SIGNER,
      principal: ALICE,
    },
    state,
    result: null,
    schemas: SCHEMAS,
    locale: "en-US",
    currency: CURRENCY,
  });
}

/**
 * The record as the check before signing reads it: from the draft's body
 * alone, with no field lists and no currency read, so only its sentence
 * shows.
 */
const review = (op: string, body: Record<string, unknown>): RecordModel =>
  recordModel({
    source: {
      op,
      opType: null,
      opVersion: null,
      body,
      signer: SIGNER,
      principal: ALICE,
    },
    state: null,
    schemas: [],
    locale: "en-US",
  });

/** What was asked, or done, after who did it. */
const sentence = (m: RecordModel): string =>
  textOf({ words: m.what.key, values: m.what.values });

/** Each detail shown, by its field, as text. */
const details = (m: RecordModel): Readonly<Record<string, string>> =>
  Object.fromEntries(
    m.details.map((d) => [
      d.name,
      d.value.kind === "id" ? d.value.id : textOf(d.value.part),
    ])
  );

describe("a permission given to a wallet", () => {
  // As the give-permission screen signs it: a key of the wallet type, the
  // wallet's address in a word, and a fee limit of 1 $fake6529.
  const grant = {
    granteeKind: 1,
    grantee: word(BOB),
    granteeKeyType: 1,
    granteePublicKey: "0x",
    ops: [0x0102],
    flags: 0,
    scopes: [],
    budgets: [{ kind: 4, assetId: CURRENCY, limit: "1000000000000000000" }],
    notBefore: "0",
    expiresAt: "1798761600000",
    acceptMode: 0,
  };

  const says = `let wallet ${BOB} sign one kind of transaction for it and spend up to 1.00 $fake6529 on fees, until Jan 1, 2027, 12:00 AM UTC`;

  it("says before signing the wallet's whole address and the fee limit", () => {
    expect(sentence(review("CAPABILITY_GRANT", grant))).toBe(says);
  });

  it("says them in the record, and shows the wallet as who it is given to", () => {
    const m = model("CAPABILITY_GRANT", 1, grant, "final");
    expect(sentence(m)).toBe(says);
    expect(details(m)["grantee"]).toBe(BOB);
    expect(details(m)["granteeKind"]).toBeUndefined();
    expect(details(m)["budgets"]).toBe("Up to 1.00 $fake6529 in fees");
  });

  it("names no fee limit in another asset, nor where there are two", () => {
    const other = { kind: 4, assetId: `0x${"dd".repeat(32)}`, limit: "1" };
    const plain = `let wallet ${BOB} sign one kind of transaction for it, until Jan 1, 2027, 12:00 AM UTC`;
    expect(
      sentence(model("CAPABILITY_GRANT", 1, { ...grant, budgets: [other] }))
    ).toBe(plain);
    expect(
      sentence(
        review("CAPABILITY_GRANT", {
          ...grant,
          budgets: [...grant.budgets, other],
        })
      )
    ).toBe(plain);
  });

  it("keeps an app or device for a key that is no wallet", () => {
    const m = model("CAPABILITY_GRANT", 1, {
      ...grant,
      granteeKeyType: 2,
      grantee: `0x${"d4".repeat(32)}`,
    });
    expect(sentence(m)).toMatch(/^let an app or device sign /);
    expect(details(m)["granteeKind"]).toBe("An app or device");
    expect(details(m)["grantee"]).toBeUndefined();
  });
});
