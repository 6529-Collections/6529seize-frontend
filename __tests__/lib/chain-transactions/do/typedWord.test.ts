/**
 * @jest-environment node
 */
import { typedWord } from "@/lib/chain-transactions/do/typedWord";
import { TYPED_WORDS } from "@/tests/support/typedWords";

/**
 * A `word` field (lib/chain-transactions/do/typedWord.ts): a 32-byte value
 * typed or pasted, held to the one list of such text every rule that reads
 * one shares (tests/support/typedWords.ts). Made-up values.
 */

describe("a 32-byte value typed or pasted", () => {
  it.each(TYPED_WORDS)("reads %j as %j", (text, word) => {
    expect(typedWord(text)).toBe(word);
  });

  it("is always 0x and 64 lower-case hex digits when it is taken", () => {
    const taken = TYPED_WORDS.flatMap(([text]) => {
      const word = typedWord(text);
      return word === null ? [] : [word];
    });
    expect(taken.length).toBeGreaterThan(0);
    for (const word of taken) {
      expect(word).toMatch(/^0x[0-9a-f]{64}$/);
      expect(typedWord(word)).toBe(word);
    }
  });
});
