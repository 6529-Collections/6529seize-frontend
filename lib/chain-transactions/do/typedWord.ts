import type { Hex } from "viem";

const WORD = /^0x[0-9a-f]{64}$/;

/**
 * A `word` field's value (entry.ts): a 32-byte value as typed or pasted,
 * 0x and 64 hex digits in any case, with any spaces and line breaks around
 * it dropped, in lower case as the body takes it. Null for anything else:
 * a space inside it, a digit short or over, no 0x, or a digit that isn't
 * hex.
 */
export function typedWord(text: string): Hex | null {
  const word = text.trim().toLowerCase();
  return WORD.test(word) ? (word as Hex) : null;
}
