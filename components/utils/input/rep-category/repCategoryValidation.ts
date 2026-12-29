import "@/i18n/namespaces/profile-rep";
import type { MessageKey } from "@/i18n/messages";

/**
 * The REP category rule, checked as the user types so the Grant Rep box
 * names the broken part and a name the 6529 Network would refuse never
 * reaches Save. The network takes 1-100 ASCII letters, digits, spaces and
 * & ' . - _ , ! ? ( ), starting with a letter or digit, with no trailing
 * space; spaces may repeat. Tests hold this to the network codec's own
 * check (`isRepCategoryName`). Callers pass the name trimmed and handle an
 * empty one.
 *
 * By default a name is checked as a new one: it also goes through 6529.io's
 * category filter, which doesn't take & - or _, so those three are named
 * here rather than left to the filter's less specific answer. Pass
 * `existingCategory` for a category picked from the user's assigned chips:
 * it came from 6529.io's own ratings, isn't sent to the filter, and is
 * checked against the network's rule alone.
 */

const MAX_LENGTH = 100;

const NETWORK_CHAR = /^[A-Za-z0-9 &'.\-_,!?()]$/;
const NEW_NAME_CHAR = /^[A-Za-z0-9 ,.?!'()]$/;
const LETTER_OR_DIGIT = /^[A-Za-z0-9]$/;

interface RepCategoryViolation {
  readonly key: MessageKey;
  readonly params?: Readonly<Record<string, string | number>>;
}

/**
 * A locale-neutral label for a disallowed character. Printable characters
 * show as themselves in quotes; characters that render as nothing on their
 * own (line breaks, tabs, zero-width spaces, direction overrides, an accent
 * typed after its letter, an emoji's variation selector, …) are named by
 * Unicode code point (e.g. U+200B) instead — which also avoids embedding
 * English words like "tab" into an interpolated, otherwise-translated
 * sentence.
 */
// A char renders invisibly, or only on top of its neighbour, if it is a
// control/format char (\p{C}), a combining mark (\p{M}) or a separator other
// than a plain space (\p{Z} excluding " ") — e.g. tab, newline, NBSP,
// zero-width space, a combining tilde, U+FE0F.
const rendersInvisible = (char: string): boolean =>
  /\p{C}/u.test(char) ||
  /\p{M}/u.test(char) ||
  (char !== " " && /\p{Z}/u.test(char));

const describeChar = (char: string): string => {
  if (rendersInvisible(char)) {
    const codePoint = char.codePointAt(0) ?? 0;
    return `U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}`;
  }
  // A double-quote wrapped in quotes reads as an ambiguous run of quotes;
  // wrap in single quotes so the character stays legible.
  return char === '"' ? `'${char}'` : `"${char}"`;
};

const describeAll = (chars: readonly string[]): string =>
  Array.from(new Set(chars)).map(describeChar).join(", ");

// A letter or number outside A-Z and 0-9, such as ñ, ö, 木 or ². An accent
// typed after its letter is a combining mark, not a letter, so it is named
// among the disallowed characters by its code point.
const isOtherLetterOrNumber = (char: string): boolean =>
  !LETTER_OR_DIGIT.test(char) && /^[\p{L}\p{N}]$/u.test(char);

export function getRepCategoryViolation(
  category: string,
  existingCategory = false
): RepCategoryViolation | null {
  const newName = !existingCategory;
  // Code points, not UTF-16 units. Once only ASCII is left, each is a byte,
  // as the network counts them.
  const chars = Array.from(category);
  // One reason at a time, in this order: length, letters and numbers
  // outside A-Z and 0-9, other characters, the first character, a trailing
  // space.
  if (chars.length > MAX_LENGTH) {
    return {
      key: "rep.categories.validation.tooLong",
      params: { length: chars.length, max: MAX_LENGTH },
    };
  }
  const otherLetters = chars.filter(isOtherLetterOrNumber);
  if (otherLetters.length > 0) {
    return {
      key: "rep.categories.validation.plainLetters",
      params: { chars: describeAll(otherLetters) },
    };
  }
  const allowed = newName ? NEW_NAME_CHAR : NETWORK_CHAR;
  const disallowed = chars.filter((char) => !allowed.test(char));
  if (disallowed.length > 0) {
    return {
      key: newName
        ? "rep.categories.validation.newNameChars"
        : "rep.categories.validation.disallowedChars",
      params: { chars: describeAll(disallowed) },
    };
  }
  const first = chars[0];
  if (first !== undefined && !LETTER_OR_DIGIT.test(first)) {
    return { key: "rep.categories.validation.startWith" };
  }
  if (first !== undefined && chars[chars.length - 1] === " ") {
    return { key: "rep.categories.validation.endsWithSpace" };
  }
  return null;
}
