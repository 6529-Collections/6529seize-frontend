/**
 * Text a person might type or paste into a field that takes a 32-byte
 * value, each with the value the body gets, or null where none is taken.
 * Every rule that reads such a value is held to this one list, so they
 * never differ (lib/chain-transactions/do/typedWord.ts). Made-up values:
 * none names anything on any chain.
 */

const LOWER = `0x${"0a1b2c3d".repeat(8)}`;
const UPPER = `0x${"0A1B2C3D".repeat(8)}`;
const DIGITS = `0x${"12".repeat(32)}`;

export const TYPED_WORDS: readonly (readonly [string, string | null])[] = [
  [LOWER, LOWER],
  [UPPER, LOWER],
  [`0X${"0A1B2C3D".repeat(8)}`, LOWER],
  [DIGITS, DIGITS],
  [`  ${LOWER}  `, LOWER],
  [`\t${UPPER}\r\n`, LOWER],
  [`﻿${LOWER} `, LOWER],
  ["", null],
  ["0x", null],
  [LOWER.slice(2), null],
  [LOWER.slice(0, -1), null],
  [`${LOWER}0`, null],
  [`${LOWER.slice(0, 34)} ${LOWER.slice(34)}`, null],
  [`${LOWER.slice(0, -1)}g`, null],
  [`0x${"０".repeat(64)}`, null],
  [`${LOWER}​`, null],
  [`"${LOWER}"`, null],
  [`0x0x${"12".repeat(31)}`, null],
];
