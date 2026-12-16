import {
  formatValidatorSinceDate,
  pickValidatorSince,
  toValidatorSince,
} from "@/helpers/validator-badge.helpers";
import { mockDefaultTimeZone } from "@/__tests__/utils/timeZoneHydration";

const NOVEMBER_13_2026 = Date.UTC(2026, 10, 13);

describe("validator badge helpers", () => {
  describe("toValidatorSince", () => {
    it("keeps a valid time", () => {
      expect(toValidatorSince(NOVEMBER_13_2026)).toBe(NOVEMBER_13_2026);
    });

    it.each([
      ["undefined", undefined],
      ["null", null],
      ["NaN", Number.NaN],
      ["Infinity", Number.POSITIVE_INFINITY],
      ["a time out of range", 8.64e15 + 1],
    ])("returns null for %s", (_case, value) => {
      expect(toValidatorSince(value)).toBeNull();
    });
  });

  describe("formatValidatorSinceDate", () => {
    it.each(["UTC", "America/Los_Angeles", "Pacific/Auckland"])(
      "prints the full UTC date in %s",
      (zone) => {
        const restoreTimeZone = mockDefaultTimeZone(zone);
        try {
          expect(formatValidatorSinceDate("en-US", NOVEMBER_13_2026)).toBe(
            "November 13, 2026"
          );
        } finally {
          restoreTimeZone();
        }
      }
    );

    it("follows the locale", () => {
      expect(formatValidatorSinceDate("en-GB", NOVEMBER_13_2026)).toBe(
        "13 November 2026"
      );
    });
  });

  describe("pickValidatorSince", () => {
    it("copies the field from a validator identity", () => {
      expect(pickValidatorSince({ validator_since: NOVEMBER_13_2026 })).toEqual(
        { validator_since: NOVEMBER_13_2026 }
      );
    });

    it.each([
      ["an identity without the field", {}],
      ["no identity", null],
      ["undefined", undefined],
    ])("adds nothing for %s", (_case, identity) => {
      const picked = pickValidatorSince(identity);
      expect(picked).toEqual({});
      expect("validator_since" in picked).toBe(false);
    });
  });
});
