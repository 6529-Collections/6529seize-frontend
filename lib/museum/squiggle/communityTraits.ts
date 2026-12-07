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
export function colourHues(traits: OfficialTraits): number {
  return (traits.segments * traits.stepsBetween) / traits.colorSpread + 1;
}

function within(value: number, target: number, share: number): boolean {
  return Math.abs(value - target) <= target * share;
}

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
  const found: CommunityTrait[] = [];
  const { type, segments, colorSpread: spread, stepsBetween: steps } = traits;
  const hyper = traits.spectrum === "HyperRainbow";
  const hues = colourHues(traits);
  if (hyper) found.push(`Hyper ${type}`);
  if (!hyper && steps === 200) {
    if (within(hues, 512, 0.01)) found.push("Double Spectrum");
    if (within(hues, 768, 0.01)) found.push("Triple Spectrum");
    if (segments === 20 && spread === 5) found.push("Rainbow Spectrum");
    if (segments === 12 && spread === 5) found.push("Rainbow Shorty");
    if (type === "Normal" && segments === 12 && spread === 49) {
      found.push("Normal Monochrome");
    }
    if (type === "Normal" && segments === 12 && spread === 50) {
      found.push("Perfect Normal Monochrome");
    }
  }
  if (!hyper && type === "Fuzzy") {
    if (within(hues, 256, 0.01)) found.push("Full Fuzzy");
    if (within(hues, 512, 0.01)) found.push("Double Fuzzy");
    if (within(hues, 768, 0.01)) found.push("Triple Fuzzy");
    if (segments === 19 && spread === 5) found.push("Rainbow Fuzzy");
  }
  if (!hyper && spread === 5) {
    if (type === "Slinky" && segments === 18) found.push("Rainbow Slinky");
    if (type === "Ribbed" && segments === 19) found.push("Rainbow Ribbed");
    if (type === "Bold" && segments === 16) found.push("Rainbow Bold");
    if (type === "Pipe" && segments === 17) found.push("Rainbow Pipe");
  }
  if (!hyper && type === "Slinky" && segments === 12 && spread === 49) {
    found.push("Monochrome");
  }
  if (segments === 20) found.push("XL");
  if (traits.height === 4) found.push("Tall");
  if (!hyper) {
    const off = Math.abs(hues - 256) / 256;
    if (off > 0.01 && off <= 0.02) found.push("Two Percent");
    if (off > 0.02 && off <= 0.03) found.push("Three Percent");
    if (off > 0.03 && off <= 0.05) found.push("Five Percent");
  }
  if (tokenId < 10) found.push("Single Digit");
  else if (tokenId < 100) found.push("Double Digit");
  else if (tokenId < 1000) found.push("Triple Digit");
  if (mintedOnDayZero) found.push("Day Zero");
  if (type === "Ribbed") {
    if (BACKGROUND_PRESETS.has(params.ribGrey)) found.push("Harmonic");
    if (params.ribGrey >= 252) found.push("Ghost");
    if (params.ribGrey <= 3) found.push("Midnight Ghost");
  }
  if (!hyper && (type === "Normal" || type === "Bold")) {
    if (spread === 5) found.push("CS5");
    if (spread < 10) found.push("CS Below 10");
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
