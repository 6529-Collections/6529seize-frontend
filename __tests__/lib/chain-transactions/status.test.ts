import type { Hex } from "viem";

import {
  ChainGatewayError,
  type ChainTxRead,
} from "@/lib/chain-identity/gateway";
import {
  isSettled,
  keepRecord,
  markReplaced,
  placeGone,
  readRecords,
  recordOf,
  refusalOf,
  refusalWords,
  stateWords,
  txStateOf,
  type TxRecord,
} from "@/lib/chain-transactions/status";

/**
 * After Sign (Send's item 10): the validator app's states, one sentence
 * each; the refusals a transfer or claim can meet in the page's words; and
 * the record this browser keeps of what it signed.
 */

const HEIGHTS = { head: 10, finalized: 8 } as unknown as ChainTxRead["heights"];
const read = (tx: ChainTxRead["tx"]): ChainTxRead => ({ tx, heights: HEIGHTS });
const EXPIRES = 5_000;

describe("where a transaction stands", () => {
  it.each([
    [read({ status: "pending" }), 1_000, "waiting"],
    [read({ status: "pending" }), EXPIRES, "expired"],
    [read({ status: "in_block", height: 9 }), 1_000, "in_block"],
    [read({ status: "final", height: 8 }), 1_000, "final"],
    [
      read({
        status: "failed",
        result: { code: 0x0305, name: "FEE_NOT_COVERED", detail: 0 },
      }),
      1_000,
      "failed",
    ],
    [read(null), 1_000, "dropped"],
    [null, EXPIRES + 1, "expired"],
  ] as const)("%j at %d is %s", (r, now, state) => {
    expect(txStateOf(r, EXPIRES, now)).toBe(state);
  });

  it("is replaced when its place in line went to another", () => {
    expect(txStateOf(read({ status: "pending" }), EXPIRES, 1_000, true)).toBe(
      "replaced"
    );
  });

  it("stops following once nothing more can change", () => {
    expect(
      ["final", "failed", "expired", "replaced"].every((s) =>
        isSettled(s as never)
      )
    ).toBe(true);
    expect(
      ["waiting", "in_block", "dropped"].some((s) => isSettled(s as never))
    ).toBe(false);
  });

  it("has one sentence for each state", () => {
    expect(stateWords("final")).toEqual({
      tone: "ok",
      key: "transactions.state.final",
      values: {},
    });
    expect(stateWords("failed").tone).toBe("bad");
    expect(stateWords("waiting").key).toBe("transactions.state.waiting");
  });
});

describe("refusals", () => {
  const refused = (message: string) =>
    new ChainGatewayError(422, "refused", message);

  it("reads the code and name from the gateway's message", () => {
    expect(
      refusalOf(refused("0x2903 NOT_PENDING_RECIPIENT, detail 1: words"))
    ).toEqual({
      code: "0x2903",
      name: "NOT_PENDING_RECIPIENT",
    });
    expect(refusalOf(new Error("no code here"))).toBeNull();
  });

  it.each([
    ["0x2902 PENDING_LIMIT", "send", "transactions.refused.send.pendingLimit"],
    ["0x2906 PENDING_TOO_SMALL", "send", "transactions.refused.send.tooSmall"],
    [
      "0x290E SIGNED_BEFORE_HOLD",
      "send",
      "transactions.refused.send.signAgain",
    ],
    ["0x0305 FEE_NOT_COVERED", "claim", "transactions.refused.claim.fee"],
    [
      "0x2903 NOT_PENDING_RECIPIENT",
      "claim",
      "transactions.refused.claim.notPending",
    ],
    ["0x020C PRE_IDENTITY_OP", "claim", "transactions.refused.claim.principal"],
    [
      "0x2109 IDENTITY_HELD",
      "claim",
      "transactions.refused.claim.identityHeld",
    ],
  ] as const)("%s on a %s", (message, kind, key) => {
    expect(refusalWords(refused(`${message}, detail 0: x`), kind)).toEqual({
      tone: "bad",
      key,
    });
  });

  it("leaves other refusals to the site's own words", () => {
    expect(
      refusalWords(refused("0x0102 BAD_SIGNATURE, detail 0: x"), "send")
    ).toBeNull();
    expect(refusalWords(new Error("offline"), "claim")).toBeNull();
  });

  it("knows a place in line that went to another transaction", () => {
    expect(placeGone(refused("0x0301 NONCE_USED, detail 0: x"))).toBe(true);
    expect(placeGone(refused("0x0381 NONCE_GONE, detail 0: x"))).toBe(true);
    expect(placeGone(refused("0x0305 FEE_NOT_COVERED, detail 0: x"))).toBe(
      false
    );
  });
});

describe("the record this browser keeps", () => {
  const record = (n: number, over: Partial<TxRecord> = {}): TxRecord => ({
    txId: `0x${n.toString(16).padStart(64, "0")}` as Hex,
    kind: "send",
    from: "0x1111111111111111111111111111111111111111",
    to: "0x2222222222222222222222222222222222222222",
    amount: "1000000000000000000",
    feeMost: "2250",
    signedAt: n,
    expiresAt: n + 3_600_000,
    ...over,
  });

  beforeEach(() => window.localStorage.clear());

  it("keeps the newest first, each transaction once, and at most 50", () => {
    for (let n = 1; n <= 52; n += 1) {
      keepRecord(record(n));
    }
    keepRecord(record(52, { amount: "7" }));
    const kept = readRecords();
    expect(kept).toHaveLength(50);
    expect(kept[0]).toMatchObject({ signedAt: 52, amount: "7" });
    expect(kept.filter((r) => r.signedAt === 52)).toHaveLength(1);
    expect(recordOf(record(1).txId)).toBeNull();
  });

  it("finds a record by its txId in any case, and marks it replaced", () => {
    keepRecord(record(3));
    const upper = record(3).txId.toUpperCase().replace("0X", "0x");
    expect(recordOf(upper)?.signedAt).toBe(3);
    markReplaced(upper);
    expect(recordOf(record(3).txId)?.replaced).toBe(true);
  });

  it("reads nothing from a store it didn't write", () => {
    window.localStorage.setItem("6529.transactions.records", "{not json");
    expect(readRecords()).toEqual([]);
    window.localStorage.setItem(
      "6529.transactions.records",
      JSON.stringify([{ txId: "0x12", kind: "send" }, { kind: "other" }])
    );
    expect(readRecords()).toEqual([]);
  });
});
