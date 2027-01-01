import {
  dayOfDate,
  dateOfDay,
  endRangeOf,
  parseTdhAmount,
  recipientOf,
  grantRoom,
  scopeOfKind,
  tooManyOf,
} from "@/lib/chain-ptdh/grantRules";
import type { PtdhHolder } from "@/lib/chain-ptdh/gateway";

const holder: PtdhHolder = {
  holder: { kind: "identity", principalId: "0xa1", wallet: null },
  gave: {
    grants: 4095,
    unlimited: "3",
    unlimitedHeld: "2",
    allDecisions: "7",
    allDecisionsHeld: "1",
    decisionPeak: "40",
    rep: "33",
    nic: "12",
    waveRep: "0",
    used: { rep: "8", nic: "2", waveRep: "0" },
    narrowKeys: 64,
  },
  holds: { unlimited: "0", allDecisions: "0", inKeys: 0, receivingMask: 0 },
  checkedDay: 20500,
};
const facts = {
  holder,
  granted: [],
  cap: 100n,
  spent: { rep: 20n, nic: 3n, waveRep: 0n },
};
test("the tightest covered budget applies without counting proxy ratings twice", () => {
  const rep = scopeOfKind("rep");
  const every = scopeOfKind("everything");
  if (!rep || !every) throw new Error("Missing grant scope");
  expect(grantRoom(rep, facts)).toBe(55n);
  expect(grantRoom(every, facts)).toBe(55n);
  expect(grantRoom(rep, { ...facts, cap: 1n })).toBe(0n);
  expect(tooManyOf(rep, holder, [], 1)).toBeNull();
  expect(tooManyOf(rep, holder, [], 2)).toMatchObject({ kind: "grants" });
  const wave = scopeOfKind("wave", "0x1234");
  if (!wave) throw new Error("Missing scope");
  expect(tooManyOf(wave, holder, [], 1)).toMatchObject({ kind: "narrow" });
});
test("date inputs round trip on UTC days and reject impossible dates", () => {
  expect(dayOfDate(dateOfDay(20500))).toBe(20500);
  expect(dayOfDate("2027-02-29")).toBeNull();
  expect(endRangeOf(20500, "grant")).toEqual({ least: 20503, most: 20866 });
  expect(endRangeOf(20500, "endSet", 20507)).toEqual({
    least: 20502,
    most: 20506,
  });
});
test("whole amounts never pass through a floating point number", () => {
  expect(parseTdhAmount("9,007,199,254,740,993")).toEqual({
    value: 9007199254740993n,
  });
  expect(parseTdhAmount("12.000", "de-DE")).toEqual({ value: 12000n });
  expect(parseTdhAmount("12,000", "de-DE")).toEqual({ problem: "format" });
  expect(parseTdhAmount("0")).toEqual({ problem: "least" });
  expect(parseTdhAmount("18446744073709551616")).toEqual({ problem: "most" });
  for (const text of ["1e6", "12,34", "5.9", "-1"])
    expect(parseTdhAmount(text)).toEqual({ problem: "format" });
});
test("recipientOf accepts regular and Rule 21 T- handles", () => {
  expect(recipientOf("@riverboat")).toEqual({
    kind: "handle",
    handle: "riverboat",
  });
  expect(recipientOf("T-riverboat")).toEqual({
    kind: "handle",
    handle: "t-riverboat",
  });
  expect(recipientOf("@T-1234567890123")).toEqual({
    kind: "handle",
    handle: "t-1234567890123",
  });
  expect(recipientOf("t-1234567")).toEqual({ kind: "invalid" });
  expect(recipientOf("x-riverboat")).toEqual({ kind: "invalid" });
});
