import type { Hex } from "viem";
import type { ChainTxRead } from "@/lib/chain-identity/gateway";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import {
  inBlockRecordOf,
  nextInBlock,
  type InBlockRecord,
} from "@/lib/chain-waves/inBlock";

const TX: Hex = `0x${"7e".repeat(32)}`;
const ROOT: Hex = `0x${"aa".repeat(32)}`;
const OTHER_ROOT: Hex = `0x${"bb".repeat(32)}`;
const EXPIRES_AT = 1_000_000;
const NOW = 500_000;

const seen = (): InBlockRecord => {
  const record = inBlockRecordOf(
    { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
    { status: "in_block", height: 100, block: ROOT },
    NOW
  );
  if (record === null) {
    throw new Error("no record");
  }
  return record;
};

const heights = (
  headHeight: number | null,
  finalizedTime: number | null = NOW
) => ({ headHeight, finalizedHeight: 90, finalizedTime });

const found = (
  status: "in_block" | "final" | "failed" | "pending",
  extra: Partial<NonNullable<ChainTxRead["tx"]>> = {}
): ChainTxRead => ({
  tx: { status, ...extra },
  heights: heights(120),
});

const missing = (
  headHeight: number | null,
  finalizedTime: number | null = NOW
): ChainTxRead => ({ tx: null, heights: heights(headHeight, finalizedTime) });

describe("a waves write after a block took it", () => {
  it("is followed only from a status that names its block", () => {
    expect(seen()).toMatchObject({
      txId: TX,
      primaryType: "VoteSet",
      height: 100,
      block: ROOT,
      phase: "in_block",
      misses: 0,
      lapses: 0,
      scope: null,
      amount: null,
    });
    expect(
      inBlockRecordOf(
        { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
        { status: "pending" },
        NOW
      )
    ).toBeNull();
    expect(
      inBlockRecordOf(
        { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
        { status: "in_block" },
        NOW
      )
    ).toBeNull();
  });

  it("keeps the wallet that signed it, lowercase, or none", () => {
    const signed = (wallet: string | null | undefined) =>
      inBlockRecordOf(
        { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
        { status: "in_block", height: 100 },
        NOW,
        { wallet }
      )?.wallet;
    expect(signed("0xAbCd")).toBe("0xabcd");
    expect(signed(null)).toBeNull();
    expect(signed(undefined)).toBeNull();
    expect(signed("")).toBeNull();
    expect(seen().wallet).toBeNull();
  });

  it("is final once its block is", () => {
    expect(nextInBlock(seen(), found("final", { height: 100 })).phase).toBe(
      "final"
    );
  });

  it("is final when the node says its block is final beside the status", () => {
    expect(
      nextInBlock(seen(), found("in_block", { height: 100, final: true })).phase
    ).toBe("final");
    expect(
      nextInBlock(seen(), found("in_block", { height: 100, final: false }))
        .phase
    ).toBe("in_block");
    expect(
      inBlockRecordOf(
        { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
        { status: "in_block", height: 100, final: true },
        NOW
      )?.phase
    ).toBe("final");
  });

  it("is refused when a block refused it", () => {
    expect(
      nextInBlock(
        seen(),
        found("failed", {
          height: 101,
          result: { code: "0x0601", name: "STALE_VERSION", detail: 0 },
        })
      )
    ).toMatchObject({ phase: "failed", resultName: "STALE_VERSION" });
  });

  it("changes nothing when no node answered", () => {
    const record = seen();
    expect(nextInBlock(record, null)).toBe(record);
  });

  it("takes two reads in a row before it says the block wasn't kept", () => {
    const once = nextInBlock(seen(), found("pending"));
    expect(once).toMatchObject({ phase: "in_block", misses: 1 });
    expect(nextInBlock(once, found("pending")).phase).toBe("waiting");
    // A block that holds it again starts the count over.
    const again = nextInBlock(
      once,
      found("in_block", { height: 102, block: OTHER_ROOT })
    );
    expect(again).toMatchObject({
      phase: "in_block",
      misses: 0,
      height: 102,
      block: OTHER_ROOT,
    });
  });

  it("ignores a node whose head is below the block it was seen in", () => {
    const record = seen();
    expect(nextInBlock(record, missing(99))).toBe(record);
    expect(nextInBlock(record, missing(null))).toBe(record);
    expect(
      nextInBlock(record, { tx: { status: "pending" }, heights: heights(80) })
    ).toBe(record);
  });

  it("waits for a block while its time hasn't passed on the chain", () => {
    const waiting = nextInBlock(
      nextInBlock(seen(), missing(120)),
      missing(120)
    );
    expect(waiting.phase).toBe("waiting");
    // In a block again: done, with the note until final.
    expect(nextInBlock(waiting, found("in_block", { height: 103 })).phase).toBe(
      "in_block"
    );
  });

  it("lapses only on a node whose own finalized time is past its expiry", () => {
    const past = missing(120, EXPIRES_AT);
    expect(nextInBlock(nextInBlock(seen(), past), past).phase).toBe("lapsed");
    // In the pool still, it can still go into a block.
    const pooled: ChainTxRead = {
      tx: { status: "pending" },
      heights: heights(120, EXPIRES_AT),
    };
    expect(nextInBlock(nextInBlock(seen(), pooled), pooled).phase).toBe(
      "waiting"
    );
    // No finalized time on the answer: not past it.
    const unknown = missing(120, null);
    expect(nextInBlock(nextInBlock(seen(), unknown), unknown).phase).toBe(
      "waiting"
    );
  });

  it("counts the past-expiry not-founds apart from the other misses", () => {
    const past = missing(120, EXPIRES_AT);
    // Waiting after two misses; the first past-expiry one doesn't lapse it.
    const waiting = nextInBlock(
      nextInBlock(seen(), found("pending")),
      found("pending")
    );
    expect(waiting.phase).toBe("waiting");
    const once = nextInBlock(waiting, past);
    expect(once).toMatchObject({ phase: "waiting", lapses: 1 });
    expect(nextInBlock(once, past).phase).toBe("lapsed");
    // A read between them that isn't past expiry starts the count over.
    const between = nextInBlock(once, found("pending"));
    expect(between).toMatchObject({ phase: "waiting", lapses: 0 });
    expect(nextInBlock(between, past).phase).toBe("waiting");
  });

  it("keeps what the page says the write is about", () => {
    expect(
      inBlockRecordOf(
        { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
        { status: "in_block", height: 100 },
        NOW,
        { scope: "drop-1", amount: 25 }
      )
    ).toMatchObject({ scope: "drop-1", amount: 25 });
  });

  it("keeps a vote's entry version lowercase, and none when the page names none", () => {
    const follow = (about: { readonly entry?: string }) =>
      inBlockRecordOf(
        { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
        { status: "in_block", height: 100 },
        NOW,
        { scope: "drop-1", amount: 25, ...about }
      );
    expect(follow({ entry: `0x${"E7".repeat(32)}` })?.entry).toBe(
      `0x${"e7".repeat(32)}`
    );
    expect(follow({})).not.toHaveProperty("entry");
  });

  it("follows a refusal on while the node says its block isn't final", () => {
    const refused = {
      height: 101,
      result: { code: "0x0601", name: "STALE_VERSION", detail: 0 },
    };
    // Refused in a block not final: followed, its fee not yet certain.
    const notFinal = nextInBlock(
      seen(),
      found("failed", { ...refused, final: false })
    );
    expect(notFinal).toMatchObject({
      phase: "in_block",
      resultName: "STALE_VERSION",
      height: 101,
    });
    // Its block final: refused for good.
    expect(
      nextInBlock(notFinal, found("failed", { ...refused, final: true }))
    ).toMatchObject({ phase: "failed", resultName: "STALE_VERSION" });
    // In a block again with its result OK: done, the refusal gone.
    expect(
      nextInBlock(notFinal, found("in_block", { height: 103 }))
    ).toMatchObject({ phase: "in_block", resultName: null });
    // The block that refused it wasn't kept: waiting for a block, and the
    // refusal gone, so the write is held again.
    const once = nextInBlock(notFinal, missing(120));
    expect(once).toMatchObject({
      phase: "in_block",
      resultName: "STALE_VERSION",
    });
    expect(nextInBlock(once, missing(120))).toMatchObject({
      phase: "waiting",
      resultName: null,
    });
    // A node that doesn't say: refused as today.
    expect(nextInBlock(seen(), found("failed", refused)).phase).toBe("failed");
    // Followed from the refusal itself.
    expect(
      inBlockRecordOf(
        { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
        { status: "failed", ...refused, final: false },
        NOW
      )
    ).toMatchObject({ phase: "in_block", resultName: "STALE_VERSION" });
    expect(
      inBlockRecordOf(
        { txId: TX, primaryType: "VoteSet", expiresAt: EXPIRES_AT },
        { status: "failed", ...refused },
        NOW
      )
    ).toBeNull();
  });

  it("reads nothing more once settled", () => {
    const lapsed: InBlockRecord = {
      ...seen(),
      phase: "lapsed",
      misses: 2,
      lapses: 2,
    };
    expect(nextInBlock(lapsed, found("final", { height: 100 }))).toBe(lapsed);
  });

  it("uses the agreed words, as translatable keys", () => {
    const words = inBlockWords("en-US");
    expect(words.done).toBe("Done");
    expect(words.finalSoon).toBe("Final in a few minutes");
    expect(words.note).toBe("Final in a few minutes.");
    expect(words.entryNote).toBe(
      "Final in a few minutes. It shows up here once it's final."
    );
    expect(words.stageDone).toBe("Done. Final in a few minutes.");
    expect(words.stageWaiting).toBe("Waiting for a block.");
    expect(words.waiting).toBe("Waiting for a block");
    expect(words.notKeptUntil("6:30 PM")).toBe(
      "The block it was in wasn't kept. It can still go into a later block until 6:30 PM."
    );
    expect(words.notKept).toBe("The block it was in wasn't kept.");
    expect(words.notKeptLapsed).toBe(
      "The block it was in wasn't kept. Check whether it appears in the wave before you send it again."
    );
    expect(words.held).toBe(
      "Your last entry isn't final yet. Wait for it before you send another."
    );
    expect(words.titled(words.write("vote"), words.failed)).toBe(
      "Your vote: Failed"
    );
    expect(words.write(null)).toBe("Your change");
  });
});
