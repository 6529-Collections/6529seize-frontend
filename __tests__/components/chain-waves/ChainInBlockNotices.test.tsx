import type { Hex } from "viem";
import { inBlockNotice } from "@/components/chain-waves/ChainInBlockNotices";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: jest.fn() }),
}));

const record = (
  phase: InBlockRecord["phase"],
  extra: Partial<InBlockRecord> = {}
): InBlockRecord => ({
  txId: `0x${"7e".repeat(32)}` as Hex,
  primaryType: "SubmissionCreate",
  expiresAt: Date.UTC(2026, 11, 4, 18, 30),
  height: 100,
  block: null,
  phase,
  resultName: null,
  seenAt: 0,
  misses: 2,
  ...extra,
});

const BEFORE = Date.UTC(2026, 11, 4, 18, 0);
const AFTER = Date.UTC(2026, 11, 4, 19, 0);

describe("what the sender is told as a write a block took moves on", () => {
  it("waits for a block until its expiry, then without the time", async () => {
    const before = await inBlockNotice(
      "en-US",
      record("waiting"),
      "in_block",
      BEFORE
    );
    expect(before).toMatchObject({
      type: "warning",
      title: "Waiting for a block",
    });
    expect(String(before?.description)).toMatch(
      /^The block it was in wasn't kept\. It can still go into a later block until .+\.$/
    );
    expect(
      await inBlockNotice("en-US", record("waiting"), "in_block", AFTER)
    ).toEqual({
      type: "warning",
      title: "Waiting for a block",
      description: "The block it was in wasn't kept.",
    });
  });

  it("asks the sender to check before sending again once its time passed", async () => {
    expect(
      await inBlockNotice("en-US", record("lapsed"), "waiting", AFTER)
    ).toEqual({
      type: "warning",
      message:
        "The block it was in wasn't kept. Check whether it appears here before you send it again.",
    });
  });

  it("says done again when a later block takes it", async () => {
    expect(
      await inBlockNotice("en-US", record("in_block"), "waiting", BEFORE)
    ).toEqual({
      type: "success",
      title: "Done",
      description: "Final in a few minutes",
    });
    expect(
      await inBlockNotice("en-US", record("in_block"), "in_block", BEFORE)
    ).toBeNull();
  });

  it("says nothing when its block is final", async () => {
    expect(
      await inBlockNotice("en-US", record("final"), "in_block", BEFORE)
    ).toBeNull();
  });

  it("says a refusal with the fee charged", async () => {
    const notice = await inBlockNotice(
      "en-US",
      record("failed", { resultName: "ENTRY_LIMIT" }),
      "waiting",
      BEFORE
    );
    expect(notice).toMatchObject({ type: "error", title: "Failed" });
    expect(String(notice?.description)).toContain(
      "You already have as many entries in this decision as it allows."
    );
  });
});
