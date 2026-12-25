import type { SquiggleParams } from "./script";
import type { OfficialTraits } from "./traits";

/*
 * SquiggleDAO's community traits for Chromie Squiggle, as its Trait Explorer
 * defines them (squiggledao.com, read 6 December 2026), where a definition
 * names values the script derives from the hash. The definitions count colour
 * hues as VonMises does: whole segments × steps ÷ whole colour spread, plus
 * one. Traits SquiggleDAO assigns by eye (Worm, Loch Ness Monster, M, N, W,
 * Aesthetic, Greyed Out, Blacked Out) have no rule and are not computed.
 * Over all 10,000 tokens, each computed count equals the Trait Explorer's.
 */

export type CommunityTrait =
  | "Hyper Normal"
  | "Hyper Slinky"
  | "Hyper Fuzzy"
  | "Hyper Ribbed"
  | "Hyper Bold"
  | "Hyper Pipe"
  | "Double Spectrum"
  | "Triple Spectrum"
  | "Rainbow Spectrum"
  | "Full Fuzzy"
  | "Double Fuzzy"
  | "Triple Fuzzy"
  | "Rainbow Fuzzy"
  | "Rainbow Slinky"
  | "Rainbow Ribbed"
  | "Rainbow Bold"
  | "Rainbow Pipe"
  | "Rainbow Shorty"
  | "Monochrome"
  | "Normal Monochrome"
  | "Perfect Normal Monochrome"
  | "XL"
  | "Tall"
  | "Two Percent"
  | "Three Percent"
  | "Five Percent"
  | "Single Digit"
  | "Double Digit"
  | "Triple Digit"
  | "Day Zero"
  | "Harmonic"
  | "Ghost"
  | "Midnight Ghost"
  | "CS5"
  | "CS Below 10"
  | "Twin"
  | "Triplet";

/** The background greys of the space-bar cycle, as SquiggleDAO lists them. */
const BACKGROUND_PRESETS = new Set([
  0, 25, 50, 75, 100, 125, 150, 175, 200, 225, 255,
]);

/** VonMises' count of colour hues: segments × steps ÷ spread + 1. */
function colourHues(traits: OfficialTraits): number {
  return (traits.segments * traits.stepsBetween) / traits.colorSpread + 1;
}

function within(value: number, target: number, share: number): boolean {
  return Math.abs(value - target) <= target * share;
}

/** What each rule reads. */
interface TraitContext {
  readonly tokenId: number;
  readonly type: OfficialTraits["type"];
  readonly segments: number;
  readonly spread: number;
  readonly steps: number;
  readonly height: number;
  readonly hyper: boolean;
  readonly hues: number;
  /** How far the hue count is from 256, as a share of 256. */
  readonly off: number;
  readonly ribGrey: number;
  readonly dayZero: boolean;
}

/** SquiggleDAO's rules, in the order its Trait Explorer lists the names. */
const RULES: ReadonlyArray<
  readonly [CommunityTrait, (c: TraitContext) => boolean]
> = [
  [
    "Double Spectrum",
    (c) => !c.hyper && c.steps === 200 && within(c.hues, 512, 0.01),
  ],
  [
    "Triple Spectrum",
    (c) => !c.hyper && c.steps === 200 && within(c.hues, 768, 0.01),
  ],
  [
    "Rainbow Spectrum",
    (c) => !c.hyper && c.steps === 200 && c.segments === 20 && c.spread === 5,
  ],
  [
    "Rainbow Shorty",
    (c) => !c.hyper && c.steps === 200 && c.segments === 12 && c.spread === 5,
  ],
  [
    "Normal Monochrome",
    (c) =>
      !c.hyper && c.type === "Normal" && c.segments === 12 && c.spread === 49,
  ],
  [
    "Perfect Normal Monochrome",
    (c) =>
      !c.hyper && c.type === "Normal" && c.segments === 12 && c.spread === 50,
  ],
  [
    "Full Fuzzy",
    (c) => !c.hyper && c.type === "Fuzzy" && within(c.hues, 256, 0.01),
  ],
  [
    "Double Fuzzy",
    (c) => !c.hyper && c.type === "Fuzzy" && within(c.hues, 512, 0.01),
  ],
  [
    "Triple Fuzzy",
    (c) => !c.hyper && c.type === "Fuzzy" && within(c.hues, 768, 0.01),
  ],
  [
    "Rainbow Fuzzy",
    (c) =>
      !c.hyper && c.type === "Fuzzy" && c.segments === 19 && c.spread === 5,
  ],
  [
    "Rainbow Slinky",
    (c) =>
      !c.hyper && c.spread === 5 && c.type === "Slinky" && c.segments === 18,
  ],
  [
    "Rainbow Ribbed",
    (c) =>
      !c.hyper && c.spread === 5 && c.type === "Ribbed" && c.segments === 19,
  ],
  [
    "Rainbow Bold",
    (c) => !c.hyper && c.spread === 5 && c.type === "Bold" && c.segments === 16,
  ],
  [
    "Rainbow Pipe",
    (c) => !c.hyper && c.spread === 5 && c.type === "Pipe" && c.segments === 17,
  ],
  [
    "Monochrome",
    (c) =>
      !c.hyper && c.type === "Slinky" && c.segments === 12 && c.spread === 49,
  ],
  ["XL", (c) => c.segments === 20],
  ["Tall", (c) => c.height === 4],
  ["Two Percent", (c) => !c.hyper && c.off > 0.01 && c.off <= 0.02],
  ["Three Percent", (c) => !c.hyper && c.off > 0.02 && c.off <= 0.03],
  ["Five Percent", (c) => !c.hyper && c.off > 0.03 && c.off <= 0.05],
  ["Single Digit", (c) => c.tokenId < 10],
  ["Double Digit", (c) => c.tokenId >= 10 && c.tokenId < 100],
  ["Triple Digit", (c) => c.tokenId >= 100 && c.tokenId < 1000],
  ["Day Zero", (c) => c.dayZero],
  ["Harmonic", (c) => c.type === "Ribbed" && BACKGROUND_PRESETS.has(c.ribGrey)],
  ["Ghost", (c) => c.type === "Ribbed" && c.ribGrey >= 252],
  ["Midnight Ghost", (c) => c.type === "Ribbed" && c.ribGrey <= 3],
  [
    "CS5",
    (c) =>
      !c.hyper && (c.type === "Normal" || c.type === "Bold") && c.spread === 5,
  ],
  [
    "CS Below 10",
    (c) =>
      !c.hyper && (c.type === "Normal" || c.type === "Bold") && c.spread < 10,
  ],
];

/**
 * The community traits a token has. `mintedOnDayZero` is whether its mint
 * block fell on 27 November 2020, UTC, which SquiggleDAO's Day Zero names.
 */
export function communityTraits(
  tokenId: number,
  params: SquiggleParams,
  traits: OfficialTraits,
  mintedOnDayZero: boolean
): CommunityTrait[] {
  const hues = colourHues(traits);
  const context: TraitContext = {
    tokenId,
    type: traits.type,
    segments: traits.segments,
    spread: traits.colorSpread,
    steps: traits.stepsBetween,
    height: traits.height,
    hyper: traits.spectrum === "HyperRainbow",
    hues,
    off: Math.abs(hues - 256) / 256,
    ribGrey: params.ribGrey,
    dayZero: mintedOnDayZero,
  };
  const found: CommunityTrait[] = context.hyper ? [`Hyper ${traits.type}`] : [];
  for (const [name, applies] of RULES) {
    if (applies(context)) found.push(name);
  }
  return found;
}

/**
 * Twins and Triplets share SquiggleDAO's "DNA": every official trait but the
 * type (which, with the hash's heights, only changes the shape). This key
 * gives SquiggleDAO's counts exactly: 342 Twins and 6 Triplets.
 */
export function dnaKey(traits: OfficialTraits): string {
  return [
    traits.height,
    traits.segments,
    traits.spectrum,
    traits.startColor,
    traits.endColor,
    traits.colorSpread,
    traits.stepsBetween,
    traits.colorDirection,
  ].join("|");
}
