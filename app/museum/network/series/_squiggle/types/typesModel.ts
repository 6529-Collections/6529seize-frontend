import type { CommunityTrait } from "@/lib/museum/squiggle/communityTraits";
import type { SquiggleFacts } from "@/lib/museum/squiggle/facts";
import type { SquiggleType } from "@/lib/museum/squiggle/script";
import type { SquiggleSpectrum } from "@/lib/museum/squiggle/traits";

/** The byte positions each type rule reads, for the byte strip. */
export const TYPE_BYTES: Readonly<Record<SquiggleType, readonly number[]>> = {
  Normal: [22, 23, 24, 31],
  Ribbed: [24, 25],
  Bold: [23],
  Slinky: [31],
  Pipe: [22, 31],
  Fuzzy: [22, 31],
};

/** The script's own lines for each type, quoted exactly. */
export const TYPE_LINES: Readonly<Record<SquiggleType, string>> = {
  Normal: [
    "let steps = slinky ? 50 : fuzzy ? 1000 : 200;",
    "circle(x, y, bold && !slinky ? height / 5 : height / 13);",
  ].join("\n"),
  Ribbed: [
    "let segmented = decPairs[24] < 30;",
    "if (segmented && !slinky && !bold) {",
    "     if (i % div === 0 || i == 0 || i == steps - 1) {",
    "          noStroke();",
    "          fill(decPairs[25]);",
    "          circle(x, y, height / 12);",
  ].join("\n"),
  Bold: [
    "let bold = decPairs[23] < 15;",
    "circle(x, y, bold && !slinky ? height / 5 : height / 13);",
  ].join("\n"),
  Slinky: [
    "let slinky = decPairs[31] < 35;",
    "let steps = slinky ? 50 : fuzzy ? 1000 : 200;",
    "if (i == 0 || i == steps - 1) {",
    "     fill(hue, 255, 255);",
    "} else {",
    "     noFill();",
    "}",
  ].join("\n"),
  Pipe: [
    "let pipe = decPairs[22] < 32;",
    "if (slinky && pipe) {",
    "     stroke(0);",
    "     circle(x, y, (height / 7))",
  ].join("\n"),
  Fuzzy: [
    "let fuzzy = pipe && !slinky;",
    "fill(hue, 255, 255, 20);",
    "let fuzzX = x + map(rnd(), 0, 1, 0, height / 10);",
    "let fuzzY = y + map(rnd(), 0, 1, 0, height / 10);",
  ].join("\n"),
};

export const SPECTRUM_LINES = [
  "spread = decPairs[28] < 3 ? 0.5 : map(decPairs[28], 0, 255, 5, 50);",
  "let hue = reverse ? 255 - (((color / spread) + startColor + index) % 255) : (((color / spread) + startColor) + index) % 255;",
].join("\n");

const EXAMPLES = 6;

/** The first `count` tokens, by number, that pass `test`. */
export function firstTokens(
  facts: readonly SquiggleFacts[],
  test: (fact: SquiggleFacts) => boolean,
  count = EXAMPLES
): SquiggleFacts[] {
  const found: SquiggleFacts[] = [];
  for (const fact of facts) {
    if (test(fact)) found.push(fact);
    if (found.length === count) break;
  }
  return found;
}

export function countWhere(
  facts: readonly SquiggleFacts[],
  test: (fact: SquiggleFacts) => boolean
): number {
  let count = 0;
  for (const fact of facts) if (test(fact)) count++;
  return count;
}

export function typeIs(type: SquiggleType) {
  return (fact: SquiggleFacts) => fact.traits.type === type;
}

export function spectrumIs(spectrum: SquiggleSpectrum) {
  return (fact: SquiggleFacts) => fact.traits.spectrum === spectrum;
}

function hasCommunity(trait: CommunityTrait) {
  return (fact: SquiggleFacts) => fact.community.includes(trait);
}

/**
 * SquiggleDAO's computable names, grouped as its Trait Explorer groups
 * them, each with the rule the Museum computes.
 */
type CommunityGroup =
  | "hypers"
  | "spectrums"
  | "fuzzies"
  | "rainbows"
  | "other"
  | "community";

export const COMMUNITY_GROUPS: ReadonlyArray<{
  readonly group: CommunityGroup;
  readonly traits: readonly CommunityTrait[];
}> = [
  {
    group: "hypers",
    traits: [
      "Hyper Normal",
      "Hyper Slinky",
      "Hyper Fuzzy",
      "Hyper Ribbed",
      "Hyper Bold",
      "Hyper Pipe",
    ],
  },
  {
    group: "spectrums",
    traits: ["Double Spectrum", "Triple Spectrum", "Rainbow Spectrum"],
  },
  {
    group: "fuzzies",
    traits: ["Full Fuzzy", "Double Fuzzy", "Triple Fuzzy", "Rainbow Fuzzy"],
  },
  {
    group: "rainbows",
    traits: [
      "Rainbow Slinky",
      "Rainbow Ribbed",
      "Rainbow Bold",
      "Rainbow Pipe",
      "Rainbow Shorty",
      "Monochrome",
      "Normal Monochrome",
      "Perfect Normal Monochrome",
    ],
  },
  {
    group: "other",
    traits: [
      "XL",
      "Tall",
      "Two Percent",
      "Three Percent",
      "Five Percent",
      "Twin",
      "Triplet",
    ],
  },
  {
    group: "community",
    traits: [
      "Single Digit",
      "Double Digit",
      "Triple Digit",
      "Day Zero",
      "Harmonic",
      "Ghost",
      "Midnight Ghost",
      "CS5",
      "CS Below 10",
    ],
  },
];

/** One of SquiggleDAO's names: how many tokens have it, and the lowest. */
interface NameRow {
  readonly trait: CommunityTrait;
  readonly count: number;
  readonly first: number | null;
}

export interface NameGroup {
  readonly group: CommunityGroup;
  readonly rows: readonly NameRow[];
}

/** The names, grouped, each counted once for the table and the phone list. */
export function nameGroups(facts: readonly SquiggleFacts[]): NameGroup[] {
  return COMMUNITY_GROUPS.map(({ group, traits }) => ({
    group,
    rows: traits.map((trait) => ({
      trait,
      count: countWhere(facts, hasCommunity(trait)),
      first:
        firstTokens(facts, hasCommunity(trait), 1)[0]?.token.tokenId ?? null,
    })),
  }));
}

/** SquiggleDAO's names assigned by eye, which no rule from the hash gives. */
export const BY_EYE = [
  "Worm",
  "Loch Ness Monster",
  "M",
  "N",
  "W",
  "Aesthetic",
  "Greyed Out",
  "Blacked Out",
] as const;
