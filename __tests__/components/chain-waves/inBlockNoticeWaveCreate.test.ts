import type { Hex } from "viem";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import { inBlockNotice } from "@/components/chain-waves/inBlockNotice";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

const record = (
  phase: InBlockRecord["phase"],
  extra: Partial<InBlockRecord> = {}
): InBlockRecord => ({
  txId: `0x${"7e".repeat(32)}` as Hex,
  primaryType: "WaveCreate",
  expiresAt: Date.UTC(2026, 11, 4, 18, 30),
  height: 100,
  block: null,
  phase,
  resultName: null,
  seenAt: 0,
  misses: 2,
  lapses: 0,
  scope: null,
  amount: null,
  wallet: null,
  ...extra,
});

const AFTER = Date.UTC(2026, 11, 4, 19, 0);

describe("a new wave a block took", () => {
  it("is named as a new wave, not as a change", () => {
    // Final straight from waiting: the last word wasn't done.
    expect(inBlockNotice("en-US", record("final"), "waiting", AFTER)).toEqual({
      type: "success",
      title: "Your new wave: Done",
    });
    expect(
      inBlockNotice("en-US", record("waiting"), "in_block", AFTER)
    ).toMatchObject({ title: "Your new wave: Waiting for a block" });
  });

  it.each([
    [
      "GROUP_NOT_FOUND",
      "A group this wave uses isn't on the 6529 Network. Make the wave again with another group, or none.",
    ],
    [
      "NOT_AUTHORIZED_FOR_OBJECT",
      "The wave's admin group lets everyone in, so it can't manage a wave. Make the wave again with another admin group, or none.",
    ],
    [
      "TARGET_INACTIVE",
      "Your identity isn't active on the 6529 Network, so it can't make a wave. Connect a wallet of an active identity to make one.",
    ],
  ])("gives the refusal %s in a new wave's own words", (resultName, words) => {
    const notice = inBlockNotice(
      "en-US",
      record("failed", { resultName }),
      "in_block",
      AFTER
    );
    expect(notice).toMatchObject({
      type: "error",
      title: "Your new wave: Failed",
    });
    expect(String(notice?.description)).toContain(words);
  });

  it("keeps a refusal before signing in the writer's own sentence", () => {
    expect(
      chainWavesErrorMessage(
        "en-US",
        new ChainOperationError(
          "rejected",
          "A subwave can't have subwaves of its own."
        ),
        "waveCreate"
      )
    ).toBe("A subwave can't have subwaves of its own.");
  });
});
