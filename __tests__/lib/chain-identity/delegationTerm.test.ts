import {
  DRAFT_VALID_MS,
  expiryOfDate,
  termAllowed,
  termDates,
} from "@/lib/chain-identity/delegationTerm";

// DELEGATION_SET's term under the identity extras (chain-tx
// identity_extras.rs `term_ok`, `MAX_TERM_S` = 31,622,400 seconds): any use
// case but the primary address (997) needs an expiry after the block and at
// most 366 days after it, else the handler refuses it 0x2123 DELEGATION_TERM
// with its fee charged.

const DAY_S = 86_400n;
const MAX_TERM_S = 366n * DAY_S;
// Sat 12 Dec 2026 15:00:00 UTC.
const NOW_MS = Date.UTC(2026, 11, 12, 15, 0, 0);
const NOW_S = BigInt(NOW_MS / 1000);
const MINTING = 2;
const SUB_DELEGATION = 998;
const PRIMARY_ADDRESS = 997;

describe("termAllowed", () => {
  it.each([MINTING, SUB_DELEGATION])(
    "stops use case %i with no end (expiry 0), a past date or one past 366 days",
    (useCase) => {
      expect(termAllowed(useCase, 0n, NOW_MS)).toBe(false);
      expect(termAllowed(useCase, NOW_S - DAY_S, NOW_MS)).toBe(false);
      expect(termAllowed(useCase, NOW_S, NOW_MS)).toBe(false);
      expect(termAllowed(useCase, NOW_S + MAX_TERM_S + 1n, NOW_MS)).toBe(false);
      expect(
        termAllowed(useCase, expiryOfDate("2027-12-14") as bigint, NOW_MS)
      ).toBe(false);
    }
  );

  it("takes a term up to 366 days, as the chain's own bound", () => {
    expect(termAllowed(MINTING, NOW_S + MAX_TERM_S, NOW_MS)).toBe(true);
    expect(termAllowed(MINTING, NOW_S + 30n * DAY_S, NOW_MS)).toBe(true);
    expect(
      termAllowed(MINTING, expiryOfDate("2027-12-13") as bigint, NOW_MS)
    ).toBe(true);
  });

  it("asks for an end after the latest block that may take the draft", () => {
    const hour = BigInt(DRAFT_VALID_MS / 1000);
    expect(termAllowed(MINTING, NOW_S + hour, NOW_MS)).toBe(false);
    expect(termAllowed(MINTING, NOW_S + hour + 1n, NOW_MS)).toBe(true);
  });

  it("lets the primary address have no end, or any end ahead", () => {
    expect(termAllowed(PRIMARY_ADDRESS, 0n, NOW_MS)).toBe(true);
    expect(termAllowed(PRIMARY_ADDRESS, NOW_S + MAX_TERM_S * 3n, NOW_MS)).toBe(
      true
    );
    expect(termAllowed(PRIMARY_ADDRESS, NOW_S - DAY_S, NOW_MS)).toBe(false);
  });
});

describe("termDates", () => {
  it("offers tomorrow to 366 days ahead, and starts at a year", () => {
    expect(termDates(NOW_MS)).toEqual({
      first: "2026-12-13",
      last: "2027-12-13",
      start: "2027-12-12",
    });
  });

  it("starts the day after tomorrow in the last hour of a day", () => {
    expect(termDates(Date.UTC(2026, 11, 12, 23, 30, 0)).first).toBe(
      "2026-12-14"
    );
  });

  it("gives dates the chain takes at both ends", () => {
    const { first, last, start } = termDates(NOW_MS);
    for (const date of [first, last, start]) {
      expect(termAllowed(MINTING, expiryOfDate(date) as bigint, NOW_MS)).toBe(
        true
      );
    }
  });
});

describe("expiryOfDate", () => {
  it("reads a date as 00:00 UTC in seconds, and nothing else", () => {
    expect(expiryOfDate("2027-12-12")).toBe(
      BigInt(Date.UTC(2027, 11, 12) / 1000)
    );
    expect(expiryOfDate("")).toBeNull();
    expect(expiryOfDate("12/12/2027")).toBeNull();
  });
});
