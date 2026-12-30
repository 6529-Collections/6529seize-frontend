import { auctionRunFilter, bidsByRound, closedHow } from "@/lib/stream/auctionRun";

const event = (blockNumber: bigint, logIndex = 1) => ({
  blockNumber,
  blockHash: "0xab" as const,
  logIndex,
});
const first = { ...event(100n, 0), args: { startTime: 1_000n } };
const restart = { ...event(110n, 4), args: { startTime: 2_000n } };
const firstRun = auctionRunFilter([first], 0n);

describe("closedHow", () => {
  it("is null without events since the latest start", () => {
    expect(closedHow([], [], firstRun)).toBeNull();
    expect(closedHow([event(90n)], [event(95n)], firstRun)).toBeNull();
  });
  it("names a refusal or a rescue after the latest start, rescue first", () => {
    expect(closedHow([event(110n)], [], firstRun)).toBe("refused");
    expect(closedHow([], [event(100n)], firstRun)).toBe("rescued");
    expect(closedHow([event(110n)], [event(120n)], firstRun)).toBe("rescued");
  });
  it("drops older results in the restart block but keeps later bids", () => {
    const inRun = auctionRunFilter([first, restart], 2_000n);
    expect(closedHow([event(110n, 2)], [event(110n, 3)], inRun)).toBeNull();
    expect(inRun(event(110n, 4))).toBe(false);
    expect(inRun(event(110n, 5))).toBe(true);
    expect(inRun(event(111n, 0))).toBe(true);
    expect(inRun({ ...event(110n, 6), blockHash: "0xcd" })).toBe(false);
  });
  it("does not mix runs while the event cache and clock disagree", () => {
    expect(auctionRunFilter([], 2_000n)(event(111n))).toBe(false);
    expect(auctionRunFilter([first], 2_000n)(event(111n))).toBe(false);
    expect(auctionRunFilter([first, restart], 0n)(event(111n))).toBe(false);
    expect(auctionRunFilter([], 0n)(event(101n))).toBe(true);
  });
});

describe("bidsByRound", () => {
  const bid = (index: number, amount: bigint) => ({ ...event(110n, index), args: { amount } });
  const earlier = bid(3, 900n);
  const later = bid(5, 100n);

  it("keeps a returned larger bid separate from a lower new bid in the restart block", () => {
    expect(bidsByRound([first, restart], [earlier, later, bid(8, 125n)], 2_000n)).toEqual([
      { round: 2, highest: 125n, current: true },
      { round: 1, highest: 900n, current: false },
    ]);
    expect(bidsByRound([first, restart], [earlier], 2_000n)).toEqual([{ round: 1, highest: 900n, current: false }]);
    expect(bidsByRound([first], [earlier], 0n)).toEqual([{ round: 1, highest: 900n, current: true }]);
  });

  it("waits for a consistent clock and complete ordered evidence", () => {
    for (const clock of [null, 0n, 1_999n]) expect(bidsByRound([first, restart], [later], clock)).toBeNull();
    expect(bidsByRound([], [later], 0n)).toBeNull();
    expect(bidsByRound([restart], [later], 2_000n)).toBeNull();
    expect(bidsByRound([restart, first], [later], 1_000n)).toBeNull();
    expect(bidsByRound([first], [{ ...earlier, blockNumber: 99n }], 0n)).toBeNull();
    expect(bidsByRound([first, restart], [later, earlier], 2_000n)).toBeNull();
    expect(bidsByRound([first, restart], [bid(4, 1n)], 2_000n)).toBeNull();
    expect(bidsByRound([first, restart], [{ ...earlier, blockHash: "0xcd" }], 2_000n)).toBeNull();
    expect(bidsByRound([first, restart], [{ ...later, blockHash: "0xcd" }], 2_000n)).toBeNull();
  });

  it("retains each earlier round when the wallet returns across different blocks", () => {
    const third = { ...event(200n, 1), args: { startTime: 3_000n } };
    const initialBid = { ...earlier, blockNumber: 101n };
    const latest = { ...bid(2, 8n), blockNumber: 201n };
    expect(bidsByRound([first, restart, third], [initialBid, later, latest], 3_000n)).toEqual([
      { round: 3, highest: 8n, current: true },
      { round: 2, highest: 100n, current: false },
      { round: 1, highest: 900n, current: false },
    ]);
  });
});
