import { type SquiggleParams, type SquiggleType } from "./script";

/*
 * The traits Art Blocks' metadata gives each Chromie Squiggle, computed from
 * the values the on-chain script derives from the hash. Art Blocks rounds
 * the script's segments and colour spread down to whole numbers for its
 * labels, and names the spectrum from those rounded values; the script draws
 * with the exact ones.
 */

export type SquiggleSpectrum =
  | "Normal"
  | "HyperRainbow"
  | "Full Spectrum"
  | "Perfect Spectrum";

export const SQUIGGLE_SPECTRUMS: readonly SquiggleSpectrum[] = [
  "Normal",
  "HyperRainbow",
  "Full Spectrum",
  "Perfect Spectrum",
];

export type ColorDirection = "Forward" | "Reverse";

/** Art Blocks' nine features, in the names and order its metadata uses. */
export interface OfficialTraits {
  readonly type: SquiggleType;
  /** floor of the script's `ht`: 3, or 4 when byte 27 is 255. */
  readonly height: number;
  /** floor of the script's `segments`, 12 to 20. */
  readonly segments: number;
  readonly spectrum: SquiggleSpectrum;
  readonly startColor: number;
  readonly endColor: number;
  /** floor of the script's `spread`, or 0.5 for HyperRainbow. */
  readonly colorSpread: number;
  readonly stepsBetween: number;
  readonly colorDirection: ColorDirection;
}

/**
 * The hue range Art Blocks labels by: whole segments × steps ÷ whole
 * spread. A line of 200 steps whose range is within 1 of 255 runs once
 * around the colour wheel and is Perfect Spectrum; within 5, Full Spectrum.
 * Checked against Art Blocks' metadata for all 10,000 tokens.
 */
export function labelledHueRange(params: SquiggleParams): number {
  return (
    (Math.floor(params.segments) * params.steps) /
    (params.spread === 0.5 ? 0.5 : Math.floor(params.spread))
  );
}

export function spectrumOf(params: SquiggleParams): SquiggleSpectrum {
  if (params.spread === 0.5) return "HyperRainbow";
  // Only lines of 200 steps (Normal, Ribbed, Bold) carry the two names.
  if (params.steps !== 200) return "Normal";
  const distance = Math.abs(labelledHueRange(params) - 255);
  if (distance < 1) return "Perfect Spectrum";
  if (distance < 5) return "Full Spectrum";
  return "Normal";
}

export function officialTraits(params: SquiggleParams): OfficialTraits {
  const range = labelledHueRange(params);
  return {
    type: params.type,
    height: Math.floor(params.ht),
    segments: Math.floor(params.segments),
    spectrum: spectrumOf(params),
    startColor: params.startColor,
    endColor: Math.floor((params.startColor + range) % 255),
    colorSpread: params.spread === 0.5 ? 0.5 : Math.floor(params.spread),
    stepsBetween: params.steps,
    colorDirection: params.reverse ? "Reverse" : "Forward",
  };
}

/** The features as Art Blocks lists them, name then value. */
export function officialTraitRows(
  traits: OfficialTraits
): ReadonlyArray<readonly [string, string]> {
  return [
    ["Type", traits.type],
    ["Height", String(traits.height)],
    ["Segments", String(traits.segments)],
    ["Spectrum", traits.spectrum],
    ["Start Color", String(traits.startColor)],
    ["End Color", String(traits.endColor)],
    ["Color Spread", String(traits.colorSpread)],
    ["Steps Between", String(traits.stepsBetween)],
    ["Color Direction", traits.colorDirection],
  ];
}
