import {
  isCountedDecision,
  keptPauses,
  MAX_LIVE_PAUSES,
  pauseBlocked,
  pausedAt,
  pauseToResume,
} from "@/lib/chain-waves/decisionPauses";
import type { ChainDecision, ChainPause } from "@/lib/chain-waves/gateway";

const NOW = 1_797_000_000_000;

const pause = (overrides: Partial<ChainPause> = {}): ChainPause => ({
  pauseId: 1,
  start: NOW - 1_000,
  end: 0,
  reason: 6,
  version: 1,
  status: "active",
  live: true,
  ...overrides,
});

const decision = (overrides: Partial<ChainDecision> = {}): ChainDecision => ({
  decisionId: `0x${"d1".repeat(32)}`,
  legacyId: null,
  waveId: `0x${"05".repeat(32)}`,
  configVersion: 1,
  status: "published",
  kind: "rank",
  config: { firstResult: "1797000000000" },
  due: false,
  ...overrides,
});

describe("isCountedDecision", () => {
  it("takes the gateway's answer when it gives one", () => {
    expect(isCountedDecision(decision({ counted: false }))).toBe(false);
    expect(
      isCountedDecision(decision({ kind: "approve", counted: true }))
    ).toBe(true);
  });

  it("is a rank decision with a result time when the gateway doesn't say", () => {
    expect(isCountedDecision(decision())).toBe(true);
    expect(isCountedDecision(decision({ config: { firstResult: "0" } }))).toBe(
      false
    );
    expect(isCountedDecision(decision({ kind: "approve" }))).toBe(false);
  });
});

describe("pausedAt and pauseToResume", () => {
  it("holds results from a pause's start until its end", () => {
    expect(pausedAt([pause()], NOW)).toBe(true);
    expect(pausedAt([pause({ start: NOW + 1 })], NOW)).toBe(false);
    expect(pausedAt([pause({ end: NOW })], NOW)).toBe(false);
    expect(pausedAt([pause({ end: NOW + 1 })], NOW)).toBe(true);
    expect(pausedAt([pause({ status: "removed" })], NOW)).toBe(false);
  });

  it("resumes the latest pause holding results, else the next to start", () => {
    const later = pause({ pauseId: 4, start: NOW + 5_000 });
    const sooner = pause({ pauseId: 3, start: NOW + 2_000 });
    const holding = pause({ pauseId: 2, start: NOW - 500 });
    const older = pause({ pauseId: 1, start: NOW - 9_000 });
    expect(pauseToResume([older, holding, later, sooner], NOW)).toBe(holding);
    expect(pauseToResume([later, sooner], NOW)).toBe(sooner);
    expect(pauseToResume([pause({ end: NOW - 1 })], NOW)).toBeNull();
  });
});

describe("pauseBlocked", () => {
  it("blocks a second pause while one lasts until resumed", () => {
    expect(pauseBlocked([pause({ start: NOW + 60_000 })], NOW)).toBe("open");
    expect(pauseBlocked([pause({ end: NOW - 1 })], NOW)).toBeNull();
  });

  it("blocks at the chain's limit of pauses not ended", () => {
    const timed = Array.from({ length: MAX_LIVE_PAUSES }, (_, index) =>
      pause({ pauseId: index + 1, end: NOW + 60_000 })
    );
    expect(pauseBlocked(timed, NOW)).toBe("limit");
    expect(pauseBlocked(timed.slice(1), NOW)).toBeNull();
  });
});

it("keeps the pauses that held or will hold results, newest first", () => {
  expect(
    keptPauses([
      pause({ pauseId: 1 }),
      pause({ pauseId: 3, status: "removed" }),
      pause({ pauseId: 2 }),
    ]).map((kept) => kept.pauseId)
  ).toEqual([2, 1]);
});
