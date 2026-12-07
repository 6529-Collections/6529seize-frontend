import {
  delegationDateBounds,
  delegationExpiryOk,
  delegationNeedsTerm,
  draftDeadlineMs,
  expiryFromDate,
} from "@/components/chain-identity/delegationTerm";
import type { ChainDraft } from "@/lib/chain-identity/gateway";

const DAY_MS = 86_400_000;
const MAX_TERM_MS = 366 * DAY_MS;
/** A fixed clock: noon UTC, 10 March 2027. */
const NOW = Date.parse("2027-03-10T12:00:00Z");
const PRIMARY_ADDRESS = 997;
const MINTING = 2;

const seconds = (ms: number): bigint => BigInt(Math.floor(ms / 1000));
const atDate = (date: string): bigint => {
  const expiry = expiryFromDate(date);
  if (expiry === null) {
    throw new Error(`not a date: ${date}`);
  }
  return expiry;
};

describe("expiryFromDate", () => {
  it("reads a day as 00:00 UTC of that day, in seconds", () => {
    expect(expiryFromDate("2027-03-12")).toBe(
      seconds(Date.parse("2027-03-12T00:00:00Z"))
    );
  });

  it("gives null for anything that isn't a yyyy-mm-dd date", () => {
    expect(expiryFromDate("")).toBeNull();
    expect(expiryFromDate("12/03/2027")).toBeNull();
    expect(expiryFromDate("2027-03-12T05:00:00Z")).toBeNull();
  });
});

describe("delegationNeedsTerm", () => {
  it("lets only Primary Address go without an end date", () => {
    expect(delegationNeedsTerm(PRIMARY_ADDRESS)).toBe(false);
    for (const useCase of [1, MINTING, 3, 998, 999]) {
      expect(delegationNeedsTerm(useCase)).toBe(true);
    }
  });
});

describe("delegationExpiryOk", () => {
  it("takes never (0) for Primary Address alone", () => {
    expect(delegationExpiryOk(PRIMARY_ADDRESS, 0n, NOW)).toBe(true);
    expect(delegationExpiryOk(MINTING, 0n, NOW)).toBe(false);
    expect(delegationExpiryOk(1, 0n, NOW)).toBe(false);
  });

  it("wants the expiry later than a day from now, the longest a signed change can wait", () => {
    expect(delegationExpiryOk(MINTING, seconds(NOW + DAY_MS), NOW)).toBe(false);
    expect(delegationExpiryOk(MINTING, seconds(NOW + DAY_MS + 1000), NOW)).toBe(
      true
    );
    // Tomorrow at 00:00 UTC is only 12 hours away.
    expect(delegationExpiryOk(MINTING, atDate("2027-03-11"), NOW)).toBe(false);
    expect(delegationExpiryOk(MINTING, atDate("2027-03-12"), NOW)).toBe(true);
    // A date already past.
    expect(delegationExpiryOk(MINTING, atDate("2027-03-01"), NOW)).toBe(false);
  });

  it("wants the expiry later than the draft's own expiresAt too", () => {
    const expiry = atDate("2027-03-12");
    const expiryMs = Number(expiry) * 1000;
    expect(delegationExpiryOk(MINTING, expiry, NOW, expiryMs - 1)).toBe(true);
    expect(delegationExpiryOk(MINTING, expiry, NOW, expiryMs)).toBe(false);
  });

  it("stays a day inside the 6529 Network's 366 days", () => {
    expect(
      delegationExpiryOk(MINTING, seconds(NOW + MAX_TERM_MS - DAY_MS), NOW)
    ).toBe(true);
    expect(
      delegationExpiryOk(
        MINTING,
        seconds(NOW + MAX_TERM_MS - DAY_MS + 1000),
        NOW
      )
    ).toBe(false);
    // Exactly at the chain's limit, which a clock running ahead would cross.
    expect(delegationExpiryOk(MINTING, seconds(NOW + MAX_TERM_MS), NOW)).toBe(
      false
    );
    expect(delegationExpiryOk(MINTING, atDate("2028-03-09"), NOW)).toBe(true);
    expect(delegationExpiryOk(MINTING, atDate("2028-03-10"), NOW)).toBe(false);
  });

  it("keeps the same bounds for a dated Primary Address delegation", () => {
    expect(delegationExpiryOk(PRIMARY_ADDRESS, atDate("2027-03-12"), NOW)).toBe(
      true
    );
    expect(delegationExpiryOk(PRIMARY_ADDRESS, atDate("2027-03-11"), NOW)).toBe(
      false
    );
    expect(delegationExpiryOk(PRIMARY_ADDRESS, atDate("2028-03-10"), NOW)).toBe(
      false
    );
  });
});

describe("delegationDateBounds", () => {
  it("offers the first and the last day the rule takes", () => {
    expect(delegationDateBounds(NOW)).toEqual({
      min: "2027-03-12",
      max: "2028-03-09",
    });
  });

  it("matches delegationExpiryOk at both ends, at any time of day", () => {
    const dayBefore = (date: string) =>
      new Date(Date.parse(`${date}T00:00:00Z`) - DAY_MS)
        .toISOString()
        .slice(0, 10);
    const dayAfter = (date: string) =>
      new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS)
        .toISOString()
        .slice(0, 10);
    for (const time of [
      "2026-12-07T00:00:00Z",
      "2026-12-07T23:59:59Z",
      "2027-03-10T12:00:00Z",
      "2028-02-28T18:30:00Z",
    ]) {
      const now = Date.parse(time);
      const { min, max } = delegationDateBounds(now);
      expect(delegationExpiryOk(MINTING, atDate(min), now)).toBe(true);
      expect(delegationExpiryOk(MINTING, atDate(dayBefore(min)), now)).toBe(
        false
      );
      expect(delegationExpiryOk(MINTING, atDate(max), now)).toBe(true);
      expect(delegationExpiryOk(MINTING, atDate(dayAfter(max)), now)).toBe(
        false
      );
      // The last day keeps at least a day's margin under 366 days.
      expect(Number(atDate(max)) * 1000).toBeLessThanOrEqual(
        now + MAX_TERM_MS - DAY_MS
      );
    }
  });
});

describe("draftDeadlineMs", () => {
  const draft = (header: unknown) =>
    ({ typedData: { message: { header } } }) as unknown as ChainDraft;

  it("reads the signed header's expiresAt", () => {
    expect(draftDeadlineMs(draft({ expiresAt: "1804000000000" }))).toBe(
      1_804_000_000_000
    );
  });

  it("gives undefined when the header carries none", () => {
    expect(draftDeadlineMs(draft({}))).toBeUndefined();
    expect(draftDeadlineMs(draft(null))).toBeUndefined();
    expect(draftDeadlineMs(draft({ expiresAt: "0" }))).toBeUndefined();
  });
});
