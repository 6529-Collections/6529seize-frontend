/**
 * REP category names for the tests that hold 6529.io's checks to the 6529
 * Network's rule: 1-100 bytes of ASCII letters, digits, spaces and
 * & ' . - _ , ! ? ( ), starting with a letter or digit, with no trailing
 * space. Spaces may repeat.
 */

const char = (codePoint: number): string => String.fromCodePoint(codePoint);
/** A tilde typed after its letter, so "n" + it reads as the letter with it. */
export const COMBINING_TILDE = char(0x303);
const NO_BREAK_SPACE = char(0xa0);
const ZERO_WIDTH_SPACE = char(0x200b);

/** One name for each kind the network takes. */
export const NETWORK_ACCEPTS: readonly string[] = [
  "a",
  "7",
  "Art",
  "ART",
  "art",
  "3D Art",
  "x".repeat(100),
  "Art & Design",
  "Rock'n'Roll",
  "Vol. 2",
  "Sci-Fi",
  "Art_Design",
  "Art, Design",
  "Great work!",
  "Why not?",
  "History (annotated)",
  "Art  Design",
  "a   b",
  "Done.",
  "Part 1)",
];

/** One name for each kind the network refuses. */
export const NETWORK_REFUSES: readonly string[] = [
  "",
  " ",
  "x".repeat(101),
  " Art",
  "Art ",
  "&Art",
  "'Art",
  ".Art",
  "-Art",
  "_Art",
  ",Art",
  "!Art",
  "?Art",
  "(Art",
  ")Art",
  "Diseño",
  `Disen${COMBINING_TILDE}o`,
  "Ärt",
  "Ωmega",
  "木",
  "Art 🎨",
  "Art:Design",
  "Art/Design",
  "Art#1",
  "Art@",
  'Say "hi"',
  "Art;",
  "Art*",
  "Art+",
  "Art=",
  "Art~",
  "Art%",
  "Art$",
  "a[b]",
  "a{b}",
  "a<b>",
  "a|b",
  "a\\b",
  "a`b",
  "a^b",
  "Art\tDesign",
  "Art\nDesign",
  "Art\rDesign",
  `Art${char(0)}`,
  `Art${char(0x7f)}`,
  `Art${NO_BREAK_SPACE}Design`,
  `Art${ZERO_WIDTH_SPACE}Design`,
];

/**
 * One name for each mix of , ! ? ( ) and doubled spaces found among
 * existing categories that the network takes and 6529.io's previous check
 * refused.
 */
export const MARKED_CATEGORY_SHAPES: readonly string[] = [
  "Art, Design",
  "Great work!",
  "Why not?",
  "Art  Design",
  "Wow, great!",
  "History (annotated)",
  "Really?!",
  "Why  not?",
  "Art,  Design",
  "Who, me?",
  "Who,  me?",
  "Wait, what?!",
  "Great  work!",
  "Wow,  great!",
  "Who  (really)?",
  "Builders (early, active)",
  "Part 1)",
  "Wait,  what?!",
];

/**
 * Names the network refused for their first marks, each as it was and as it
 * reads once those marks are dropped. Two still hold a mark inside; one
 * reads as nothing and needs a new name.
 */
export const LEADING_MARK_NAMES: readonly {
  readonly refused: string;
  readonly withoutLeadingMarks: string;
}[] = [
  {
    refused: "!abcd !efgh ijkl.mno",
    withoutLeadingMarks: "abcd !efgh ijkl.mno",
  },
  { refused: "(ab)cd", withoutLeadingMarks: "ab)cd" },
  { refused: "' '", withoutLeadingMarks: "" },
];
