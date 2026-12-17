import { auctionRunFilter, closedHow } from "@/lib/stream/auctionRun";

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
