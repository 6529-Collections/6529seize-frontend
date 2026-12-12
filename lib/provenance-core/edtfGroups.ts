// Copied from 6529-Collections/6529-provenance-app src/edtfGroups.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// EDTF's sub-year groupings 25 to 41, which profile V1.3 adds (profile/docs/core.md, "Sub-year
// groupings in V1.3"). EDTF defines them at level 2 as a whole value only: a year of four digits,
// with an optional minus, a hyphen and the code, as in `2021-33`. V1.3 takes no other form of them,
// so neither does this module.

/** The months a sub-year grouping covers: `first` to `last`, the last in the next year when `nextYear`. */
export interface SubYearMonths {
  first: number;
  last: number;
  nextYear: boolean;
}

// Seasons by hemisphere are the meteorological seasons, whole months as the profile's season 24
// already reads winter: Northern spring is March to May, Southern spring September to November. A
// winter in the north and a summer in the south run from December into the next year's February.
const MONTHS: Readonly<Record<string, readonly [number, number]>> = {
  "25": [3, 5],
  "26": [6, 8],
  "27": [9, 11],
  "28": [12, 2],
  "29": [9, 11],
  "30": [12, 2],
  "31": [3, 5],
  "32": [6, 8],
  "33": [1, 3],
  "34": [4, 6],
  "35": [7, 9],
  "36": [10, 12],
  "37": [1, 4],
  "38": [5, 8],
  "39": [9, 12],
  "40": [1, 6],
  "41": [7, 12],
};

/**
 * The year and months of an EDTF sub-year grouping from 25 to 41 written as a whole value, such as
 * `2021-33` (the first quarter of 2021) or `1938-29` (the southern spring of 1938). Undefined for any
 * other string, a qualified or unspecified form and an interval end included.
 */
export function subYearGrouping(edtf: string): { year: number; months: SubYearMonths } | undefined {
  const m = /^(-?)(\d{4})-(2[5-9]|3[0-9]|4[01])$/.exec(edtf);
  if (m === null) return undefined;
  const [first, last] = MONTHS[m[3]!]!;
  return {
    year: (m[1] === "-" ? -1 : 1) * Number(m[2]),
    months: { first, last, nextYear: last < first },
  };
}
