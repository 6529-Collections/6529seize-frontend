// Copied from 6529-Collections/6529-provenance-app src/linkedArt/edtf.ts at commit 87df70feabb864a94a1e2e9d312ef9d3c256e8f9.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0

/**
 * A Linked Art TimeSpan. `begin_of_the_begin` and `end_of_the_end` are the outer bounds as
 * xsd:dateTime strings; the Name keeps the date as the record wrote it.
 */
export interface LinkedArtTimeSpan {
  type: "TimeSpan";
  identified_by?: { type: "Name"; content: string }[];
  begin_of_the_begin?: string;
  end_of_the_end?: string;
}

// One EDTF date as the profile's `edtf` schema pattern allows it: a year of four digits (with an
// optional minus), month or season and day, a UTC time, X for an unspecified digit, and a ?, ~ or %
// qualifier.
const DATE =
  /^(-?)([0-9X]{4})(?:-([0-9X]{2})(?:-([0-9X]{2})(?:T([0-2][0-9]:[0-5][0-9]:[0-6][0-9])Z)?)?)?([?~%]?)$/;

const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y: number, m: number): number =>
  m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31;

const pad = (n: number, width: number): string => String(Math.abs(n)).padStart(width, "0");
const year = (y: number): string => (y < 0 ? "-" : "") + pad(y, 4);

/** The earliest and latest second one EDTF date covers, or undefined when it names no real date. */
function bounds(edtf: string): { begin: string; end: string } | undefined {
  const m = DATE.exec(edtf);
  if (!m) return undefined;
  const [, sign, y, mo, d, time] = m;
  const neg = sign === "-" ? -1 : 1;
  // An unspecified digit spans 0 to 9; the result is clamped to the calendar.
  const lowY = neg * Number(y!.replace(/X/g, "0"));
  const highY = neg * Number(y!.replace(/X/g, "9"));
  const [firstY, lastY] = neg < 0 ? [highY, lowY] : [lowY, highY];
  // A season, 21 to 24 in the month's place (profile V1.2), names part of a year without its months,
  // which depend on the hemisphere. Its outer bounds are its year; winter runs on to the end of the
  // next February.
  if (mo !== undefined && /^2[1-4]$/.test(mo)) {
    if (d !== undefined) return undefined;
    const endY = mo === "24" ? lastY + 1 : lastY;
    const endM = mo === "24" ? 2 : 12;
    return {
      begin: `${year(firstY)}-01-01T00:00:00Z`,
      end: `${year(endY)}-${pad(endM, 2)}-${pad(daysIn(endY, endM), 2)}T23:59:59Z`,
    };
  }
  let firstM = 1;
  let lastM = 12;
  if (mo !== undefined) {
    firstM = Math.max(1, Number(mo.replace(/X/g, "0")));
    lastM = Math.min(12, Number(mo.replace(/X/g, "9")));
    if (!mo.includes("X") && (firstM < 1 || firstM > 12)) return undefined;
    if (firstM > lastM) return undefined;
  }
  let firstD = 1;
  let lastD = daysIn(lastY, lastM);
  if (d !== undefined) {
    if (mo === undefined) return undefined;
    firstD = Math.max(1, Number(d.replace(/X/g, "0")));
    lastD = Math.min(daysIn(lastY, lastM), Number(d.replace(/X/g, "9")));
    // A day the first month does not have, such as 30 or 3X in February, names no date.
    if (firstD > daysIn(firstY, firstM)) return undefined;
    if (firstY === lastY && firstM === lastM && firstD > lastD) return undefined;
  }
  const day = (yy: number, mm: number, dd: number): string => `${year(yy)}-${pad(mm, 2)}-${pad(dd, 2)}`;
  if (time !== undefined) {
    if (/X/.test(edtf)) return undefined;
    const at = `${day(firstY, firstM, firstD)}T${time}Z`;
    return { begin: at, end: at };
  }
  return {
    begin: `${day(firstY, firstM, firstD)}T00:00:00Z`,
    end: `${day(lastY, lastM, lastD)}T23:59:59Z`,
  };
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
 * `2026-08-02`, `19XX`, `1938-11~`, `1890/1899`, `../1999`. The bounds are the outer limits of what
 * the date can mean. A ?, ~ or % qualifier keeps those bounds, and the Name keeps the original
 * string, qualifier included. Returns undefined for a string the profile's pattern does not allow.
 */
export function edtfToTimeSpan(edtf: string): LinkedArtTimeSpan | undefined {
  const parts = edtf.split("/");
  if (parts.length > 2) return undefined;
  const span: LinkedArtTimeSpan = { type: "TimeSpan", identified_by: [{ type: "Name", content: edtf }] };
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
