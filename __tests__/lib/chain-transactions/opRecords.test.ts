// Made-up identities, wallets and figures: test data only.
import type { Hex } from "viem";

import {
  keepOpRecord,
  markOpReplaced,
  opRecordOf,
  readOpRecords,
  signedOpRecord,
  type OpRecord,
} from "@/lib/chain-transactions/opRecords";

/**
 * What this browser keeps of a transaction it signed on a screen other
 * than Send and Claim: the operation, the signing wallet from the
 * header's keyId, the identity it acted for, the fee limit and window,
 * and the body exactly as the wallet signed it.
 */

const TX: Hex = `0x${"7c".repeat(32)}`;
const ALICE: Hex = `0x${"a1".repeat(32)}`;
const WALLET: Hex = `0x${"c3".repeat(20)}`;
const word = (a: Hex): Hex => `0x${"00".repeat(12)}${a.slice(2)}`;

const draft = (
  header: Record<string, unknown>,
  body: Record<string, unknown> = { handle: "brightmoss", expectedCurrent: "" }
) => ({
  txId: TX.toUpperCase().replace("0X", "0x") as Hex,
  opType: 0x0103,
  opName: "HANDLE_CLAIM",
  opVersion: 1,
  typedData: { message: { header, body } },
});

const HEADER = {
  ruleVersion: 17,
  principal: ALICE,
  keyType: 1,
  keyId: word(WALLET),
  maxFee: "2250000000000000",
  expiresAt: "1797076800000",
  feeMode: 0,
};

describe("a kept record of any other type", () => {
  beforeEach(() => window.localStorage.clear());

  it("keeps the operation, signer, identity, fee limit, window and body", () => {
    expect(signedOpRecord(draft(HEADER), { signedAt: 5 })).toEqual({
      txId: TX,
      kind: "op",
      op: "HANDLE_CLAIM",
      opType: 0x0103,
      opVersion: 1,
      from: WALLET,
      principal: ALICE,
      body: { handle: "brightmoss", expectedCurrent: "" },
      feeMost: "2250000000000000",
      sponsor: null,
      signedAt: 5,
      expiresAt: 1_797_076_800_000,
    });
  });

  it("keeps no identity for a wallet acting for itself", () => {
    expect(
      signedOpRecord(draft({ ...HEADER, principal: `0x${"00".repeat(32)}` }), {
        signedAt: 5,
      })?.principal
    ).toBeNull();
  });

  it("keeps nothing from a draft it can't read", () => {
    const also = { signedAt: 5 };
    expect(signedOpRecord(draft({ ...HEADER, keyId: ALICE }), also)).toBeNull();
    expect(signedOpRecord(draft({ ...HEADER, maxFee: "-1" }), also)).toBeNull();
    expect(
      signedOpRecord(draft({ ...HEADER, principal: "0x12" }), also)
    ).toBeNull();
    expect(signedOpRecord({ ...draft(HEADER), opName: null }, also)).toBeNull();
  });

  it("keeps the newest first, each once, finds one in any case, and marks it replaced", () => {
    const record = signedOpRecord(draft(HEADER), { signedAt: 5 }) as OpRecord;
    keepOpRecord(record);
    keepOpRecord({ ...record, signedAt: 6 });
    keepOpRecord({ ...record, txId: `0x${"7d".repeat(32)}`, signedAt: 7 });
    expect(readOpRecords().map((r) => r.signedAt)).toEqual([7, 6]);
    expect(opRecordOf(TX.toUpperCase().replace("0X", "0x"))?.signedAt).toBe(6);
    markOpReplaced(TX);
    expect(opRecordOf(TX)?.replaced).toBe(true);
  });

  it("reads nothing from a store it didn't write", () => {
    window.localStorage.setItem("6529.transactions.opRecords", "{not json");
    expect(readOpRecords()).toEqual([]);
    window.localStorage.setItem(
      "6529.transactions.opRecords",
      JSON.stringify([{ kind: "op", txId: TX, op: "<b>", body: {} }])
    );
    expect(readOpRecords()).toEqual([]);
  });
});
