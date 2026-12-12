// Copied from 6529-Collections/6529-provenance-app src/edtfDays.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// The earliest and latest calendar date an EDTF date with unspecified digits (`X`) can mean. Each X
// stands for any digit, and only a real date of the proleptic Gregorian calendar counts, so
// `199X-02-29` means 29 February 1992 or 29 February 1996, and `199X-0X-31` ends on 31 August 1999,
// not 30 September. Both the Linked Art export and `edtfRange` read their bounds from here.

const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The days in month `m` of year `y`, in the proleptic Gregorian calendar, where year 0 is a leap year. */
export const daysIn = (y: number, m: number): number =>
  m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;

/**
 * The numbers a pattern of digits and X can be, ascending, or descending when `down`. Filling the
 * X places from the most significant with a counter's digits keeps the order of the counter.
 */
function* fills(pattern: string, down: boolean): Generator<number> {
  const places: number[] = [];
  let fixed = 0;
  for (let i = 0; i < pattern.length; i++) {
    const place = 10 ** (pattern.length - 1 - i);
    if (pattern[i] === "X") places.push(place);
    else fixed += Number(pattern[i]) * place;
  }
  const count = 10 ** places.length;
  for (let i = 0; i < count; i++) {
    let c = down ? count - 1 - i : i;
    let n = fixed;
    for (let j = places.length - 1; j >= 0; j--) {
      n += (c % 10) * places[j]!;
      c = Math.floor(c / 10);
    }
    yield n;
  }
}

/**
 * The first month and day the patterns allow in a leap or a common year, in order: the earliest,
 * or the latest when `down`. A month counts from 1 to 12 and a day from 1 to the month's length.
 */
function monthDay(
  month: string,
  day: string | undefined,
  leap: boolean,
  down: boolean,
): { month: number; day?: number } | undefined {
  for (const m of fills(month, down)) {
    if (m < 1 || m > 12) continue;
    if (day === undefined) return { month: m };
    // Year 2000 is a leap year and 2001 is not; only that changes a month's length.
    const last = daysIn(leap ? 2000 : 2001, m);
    for (const d of fills(day, down)) if (d >= 1 && d <= last) return { month: m, day: d };
  }
  return undefined;
}

/** A calendar date at the precision an EDTF date gives: a year, a month or a day. */
export interface EdtfDay {
  year: number;
  month?: number;
  day?: number;
}

/**
 * The earliest (`low`) or latest (`high`) date the parts of one EDTF date can mean, at their
 * precision: `sign` is `-` or empty, `year` four digits or X, and `month` and `day` two each, or
 * undefined. A season or a sub-year grouping is the caller's to read first. Undefined when no real
 * date matches, as for `2026-02-30`, `1900-02-29` or `2026-13`.
 */
export function edtfDay(
  sign: string,
  year: string,
  month: string | undefined,
  day: string | undefined,
  side: "low" | "high",
): EdtfDay | undefined {
  const down = side === "high";
  const inYear =
    month === undefined
      ? undefined
      : { leap: monthDay(month, day, true, down), common: monthDay(month, day, false, down) };
  if (inYear !== undefined && inYear.leap === undefined && inYear.common === undefined) return undefined;
  // Before year 0, the larger number is the earlier year.
  const negative = sign === "-";
  for (const n of fills(year, negative !== down)) {
    const y = negative ? -n : n;
    if (inYear === undefined) return { year: y };
    const found = isLeap(y) ? inYear.leap : inYear.common;
    if (found !== undefined) return { year: y, ...found };
  }
  return undefined;
}
