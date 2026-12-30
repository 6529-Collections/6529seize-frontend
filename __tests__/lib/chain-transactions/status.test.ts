import type { Hex } from "viem";

import {
  ChainGatewayError,
  type ChainTxRead,
} from "@/lib/chain-identity/gateway";
import {
  chainTxFacts,
  failedIsFinal,
  isSettled,
  keepRecord,
  markReplaced,
  openFrom,
  placeGone,
  readRecords,
  recordOf,
  refusalOf,
  refusalWords,
  signedRecord,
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
    [read({ status: "final", height: 9, final: false }), 1000, "in_block"],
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
      ["final", "expired", "replaced"].every((s) => isSettled(s as never))
    ).toBe(true);
    expect(
      ["waiting", "in_block", "dropped"].some((s) => isSettled(s as never))
    ).toBe(false);
  });

  it("follows a failed transaction until its block is final", () => {
    const failed = (
      tx: Partial<NonNullable<ChainTxRead["tx"]>> & Record<string, unknown>,
      finalizedHeight: number | null
    ): ChainTxRead =>
      ({
        tx: { status: "failed", ...tx },
        heights: { headHeight: 20, finalizedHeight, finalizedTime: null },
      }) as unknown as ChainTxRead;
    // Another block could still take it with a different result.
    expect(isSettled("failed", failed({ final: false, height: 12 }, 9))).toBe(
      false
    );
    expect(isSettled("failed", failed({ height: 12 }, null))).toBe(false);
    expect(isSettled("failed")).toBe(false);
    // Final by the node's word, by its row's block, or by its heights.
    expect(isSettled("failed", failed({ final: true }, null))).toBe(true);
    expect(
      failedIsFinal(failed({ row: { block: { height: 12, final: true } } }, 9))
    ).toBe(true);
    expect(failedIsFinal(failed({ height: 12 }, 12))).toBe(true);
    expect(
      failedIsFinal(
        failed({ row: { block: { height: 12, final: false } } }, 11)
      )
    ).toBe(false);
    expect(failedIsFinal(read({ status: "final", final: true }))).toBe(false);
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
    window.localStorage.setItem(
      "6529.transactions.records",
      JSON.stringify([record(4, { amount: "12 $fake6529" }), record(5)])
    );
    expect(readRecords().map((r) => r.signedAt)).toEqual([5]);
  });

  it("finds the wallet's own transactions a block may still take: not replaced, not expired", () => {
    // Records keep the signer as the header writes it, lowercase.
    const from: Hex = "0x52908400098527886e0f7030069857d2e4169ee7";
    const records = [
      record(1, { from }),
      record(2, { from, replaced: true }),
      record(3, { from, expiresAt: 100 }),
      record(4),
      record(5, { from, kind: "claim", items: 2 }),
    ];
    expect(openFrom(records, from, 1_000).map((r) => r.signedAt)).toEqual([
      1, 5,
    ]);
    // The wallet as the page may hold it, checksummed (EIP-55).
    expect(
      openFrom(
        records,
        "0x52908400098527886E0F7030069857D2E4169EE7",
        1_000
      ).map((r) => r.signedAt)
    ).toEqual([1, 5]);
    expect(openFrom(records, from, 4_000_000)).toEqual([]);
  });
});

describe("the chain's own facts of a transaction", () => {
  const inBlock = (tx: Record<string, unknown>) =>
    read({ status: "final", ...tx } as unknown as ChainTxRead["tx"]);

  it("names a transfer or a claim by its operation, with block and fee paid", () => {
    expect(
      chainTxFacts(
        inBlock({
          opType: 0x0901,
          height: 59_000,
          result: { code: "0x0000", name: "OK", feePaid: "600000000000000" },
        })
      )
    ).toEqual({ kind: "send", height: 59_000, feePaid: 600000000000000n });
    expect(chainTxFacts(inBlock({ opType: "0x0903" })).kind).toBe("claim");
    expect(chainTxFacts(inBlock({ opType: 0x0103 })).kind).toBe("other");
  });

  it("says nothing it wasn't told: a pending read, none, or no read yet", () => {
    const none = { kind: null, height: null, feePaid: null };
    expect(
      chainTxFacts(read({ status: "pending" } as ChainTxRead["tx"]))
    ).toEqual(none);
    expect(chainTxFacts(read(null))).toEqual(none);
    expect(chainTxFacts(undefined)).toEqual(none);
    expect(
      chainTxFacts(inBlock({ result: { feePaid: "-1" }, height: "9" })).feePaid
    ).toBeNull();
  });
});

describe("a record from the checked draft the wallet signed", () => {
  const word = (address: string) => `0x${"00".repeat(12)}${address.slice(2)}`;
  const FROM = `0x${"a1".repeat(20)}` as Hex;
  const TO = `0x${"b2".repeat(20)}` as Hex;
  const ID_A = `0x${"0a".repeat(32)}` as Hex;
  const ID_B = `0x${"0b".repeat(32)}` as Hex;
  const header = {
    keyId: word(FROM),
    maxFee: "1350000000000000",
    expiresAt: "1796913120000",
    feeMode: 3,
    sponsorRef: `0x${"00".repeat(32)}`,
  };
  const signed = (body: Record<string, unknown>, over = {}) => ({
    txId: `0x${"7c".repeat(32)}` as Hex,
    typedData: { message: { header: { ...header, ...over }, body } },
  });

  it("takes a send's signer, amount, recipient, fee limit and window from the draft", () => {
    const record = signedRecord(
      "send",
      signed({ amount: "12000000000000000000", recipient: word(TO) }),
      { heldUntil: 9, sponsor: `0x${"5c".repeat(20)}`, signedAt: 1 }
    );
    expect(record).toEqual({
      txId: `0x${"7c".repeat(32)}`,
      kind: "send",
      from: FROM,
      to: TO,
      amount: "12000000000000000000",
      heldUntil: 9,
      feeMost: "1350000000000000",
      sponsor: null,
      signedAt: 1,
      expiresAt: 1796913120000,
    });
  });

  it("names the sponsor only where the signed header has the fee paid by one", () => {
    const sponsor = `0x${"5c".repeat(20)}` as Hex;
    const record = signedRecord(
      "send",
      signed(
        { amount: "1", recipient: word(TO) },
        { feeMode: 1, sponsorRef: `0x${"33".repeat(32)}` }
      ),
      { sponsor, signedAt: 1 }
    );
    expect(record?.sponsor).toBe(sponsor);
  });

  it("totals a claim over the ids it signed, not the ones the page showed", () => {
    const amounts = new Map<string, bigint>([
      [ID_A, 25n],
      [ID_B, 7n],
      [`0x${"0c".repeat(32)}`, 140n],
    ]);
    const record = signedRecord("claim", signed({ pendingIds: [ID_A, ID_B] }), {
      claimAmounts: amounts,
      signedAt: 1,
    });
    expect(record).toMatchObject({ kind: "claim", amount: "32", items: 2 });
    expect(
      signedRecord(
        "claim",
        signed({ pendingIds: [ID_A, `0x${"0d".repeat(32)}`] }),
        { claimAmounts: amounts, signedAt: 1 }
      )
    ).toBeNull();
  });

  it("keeps nothing from a draft without a signer word, a fee limit or a recipient", () => {
    const body = { amount: "1", recipient: word(TO) };
    expect(
      signedRecord("send", signed(body, { keyId: FROM }), { signedAt: 1 })
    ).toBeNull();
    expect(
      signedRecord("send", signed(body, { maxFee: "x" }), { signedAt: 1 })
    ).toBeNull();
    expect(
      signedRecord("send", signed({ amount: "1", recipient: TO }), {
        signedAt: 1,
      })
    ).toBeNull();
  });
});
