// Copied from 6529-Collections/6529-provenance-app src/linkedArt/edtf.ts at commit a26e9965d4b9d143a54e0cfe5bf5b14a6efd5981.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { daysIn, edtfDay } from "../edtfDays";
import { subYearGrouping } from "../edtfGroups";
import { language, type LinkedArtLanguage } from "./vocab";

/**
 * A Linked Art TimeSpan. `begin_of_the_begin` and `end_of_the_end` are the outer bounds as
 * xsd:dateTime strings; the first Name keeps the date as the record wrote it, and any further Name
 * keeps a profile V1.3 date as its source wrote it, in that source's language.
 */
export interface LinkedArtTimeSpan {
  type: "TimeSpan";
  identified_by?: { type: "Name"; content: string; language?: LinkedArtLanguage[] }[];
  begin_of_the_begin?: string;
  end_of_the_end?: string;
}

// One EDTF date as the profile's `edtf` schema pattern allows it: a year of four digits (with an
// optional minus), month or season and day, a UTC time, X for an unspecified digit, and a ?, ~ or %
// qualifier.
const DATE =
  /^(-?)([0-9X]{4})(?:-([0-9X]{2})(?:-([0-9X]{2})(?:T([0-2][0-9]:[0-5][0-9]:[0-6][0-9])Z)?)?)?([?~%]?)$/;

const pad = (n: number, width: number): string => String(Math.abs(n)).padStart(width, "0");
const year = (y: number): string => (y < 0 ? "-" : "") + pad(y, 4);

/** The earliest and latest second one EDTF date covers, or undefined when it names no real date. */
function bounds(edtf: string): { begin: string; end: string } | undefined {
  const m = DATE.exec(edtf);
  if (!m) return undefined;
  const [, sign, y, mo, d, time] = m;
  // A season, 21 to 24 in the month's place (profile V1.2), names part of a year without its months,
  // which depend on the hemisphere. Its outer bounds are its year; winter runs on to the end of the
  // next February.
  if (mo !== undefined && /^2[1-4]$/.test(mo)) {
    if (d !== undefined) return undefined;
    const firstY = edtfDay(sign!, y!, undefined, undefined, "low")!.year;
    const lastY = edtfDay(sign!, y!, undefined, undefined, "high")!.year;
    const endY = mo === "24" ? lastY + 1 : lastY;
    const endM = mo === "24" ? 2 : 12;
    return {
      begin: `${year(firstY)}-01-01T00:00:00Z`,
      end: `${year(endY)}-${pad(endM, 2)}-${pad(daysIn(endY, endM), 2)}T23:59:59Z`,
    };
  }
  // Each unspecified digit stands for any digit, and only a real date counts: `199X-02-29` runs from
  // 29 February 1992 to 29 February 1996.
  const first = edtfDay(sign!, y!, mo, d, "low");
  const last = edtfDay(sign!, y!, mo, d, "high");
  if (first === undefined || last === undefined) return undefined;
  const day = (yy: number, mm: number, dd: number): string => `${year(yy)}-${pad(mm, 2)}-${pad(dd, 2)}`;
  const begin = day(first.year, first.month ?? 1, first.day ?? 1);
  const lastM = last.month ?? 12;
  const end = day(last.year, lastM, last.day ?? daysIn(last.year, lastM));
  if (time !== undefined) {
    if (/X/.test(edtf)) return undefined;
    return { begin: `${begin}T${time}Z`, end: `${begin}T${time}Z` };
  }
  return { begin: `${begin}T00:00:00Z`, end: `${end}T23:59:59Z` };
}

/**
 * A number that orders two bounds, years before 0000 included. The profile's EDTF pattern allows
 * four-digit years only, so the year's weight of 1e10 never overlaps the month's.
 */
function order(bound: string): number {
  const neg = bound.startsWith("-");
  const [y, m, rest] = (neg ? bound.slice(1) : bound).split("-");
  const day = Number(rest!.slice(0, 2));
  const [hh, mm, ss] = rest!.slice(3, 11).split(":").map(Number);
  return (neg ? -1 : 1) * Number(y) * 1e10 + Number(m) * 1e8 + day * 1e6 + hh! * 1e4 + mm! * 1e2 + ss!;
}

/**
 * A Linked Art TimeSpan for an EDTF date or interval as the profile writes them: `1952`, `2026-08`,
 * `2026-08-02`, `19XX`, `1938-11~`, `1890/1899`, `../1999`, and under V1.3 a sub-year grouping from
 * 25 to 41 such as `2021-33`. The bounds are the outer limits of what the date can mean: an X stands
 * for any digit and only real dates count, so `199X-02-29` spans 29 February 1992 to 29 February
 * 1996. A ?, ~ or % qualifier keeps those bounds, and the Name keeps the original string, qualifier
 * included. Returns undefined for a string the profile's pattern does not allow, or one no real date
 * matches.
 *
 * `asRecorded` is a V1.3 date as its source wrote it, a language map such as `date_as_recorded`:
 * each entry becomes a further Name in its language, in tag order. `groupings`, true by default,
 * reads the codes 25 to 41; the export passes false for a record of an earlier version, which
 * then reads as it did before V1.3.
 */
export function edtfToTimeSpan(
  edtf: string,
  options: { asRecorded?: Readonly<Record<string, unknown>> | undefined; groupings?: boolean } = {},
): LinkedArtTimeSpan | undefined {
  const { asRecorded, groupings = true } = options;
  const span = edtfBounds(edtf, groupings);
  if (span === undefined) return undefined;
  const names = Object.entries(asRecorded ?? {})
    .filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [tag, content] of names)
    span.identified_by!.push({ type: "Name", content, language: [language(tag)] });
  return span;
}

function edtfBounds(edtf: string, groupings: boolean): LinkedArtTimeSpan | undefined {
  const span: LinkedArtTimeSpan = { type: "TimeSpan", identified_by: [{ type: "Name", content: edtf }] };
  // A V1.3 sub-year grouping is a whole value: never qualified, unspecified or an interval's end.
  const group = groupings ? subYearGrouping(edtf) : undefined;
  if (group !== undefined) {
    const { year: y, months } = group;
    const endY = months.nextYear ? y + 1 : y;
    span.begin_of_the_begin = `${year(y)}-${pad(months.first, 2)}-01T00:00:00Z`;
    span.end_of_the_end = `${year(endY)}-${pad(months.last, 2)}-${pad(daysIn(endY, months.last), 2)}T23:59:59Z`;
    return span;
  }
  const parts = edtf.split("/");
  if (parts.length > 2) return undefined;
  const [from, to] = parts.length === 2 ? [parts[0]!, parts[1]!] : [parts[0]!, parts[0]!];
  if (from !== "..") {
    const b = bounds(from);
    if (!b) return undefined;
    span.begin_of_the_begin = b.begin;
  }
  if (to !== "..") {
    const b = bounds(to);
    if (!b) return undefined;
    span.end_of_the_end = b.end;
  }
  if (
    span.begin_of_the_begin &&
    span.end_of_the_end &&
    order(span.begin_of_the_begin) > order(span.end_of_the_end)
  )
    return undefined;
  return span;
}

/** A TimeSpan of one instant, for a profile time such as `effective_at`. */
export function instantTimeSpan(rfc3339: string): LinkedArtTimeSpan {
  return { type: "TimeSpan", begin_of_the_begin: rfc3339, end_of_the_end: rfc3339 };
}
