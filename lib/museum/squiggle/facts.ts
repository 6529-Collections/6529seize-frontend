import {
  communityTraits,
  dnaKey,
  type CommunityTrait,
} from "./communityTraits";
import { squiggleParams, type SquiggleParams } from "./script";
import type { SquiggleToken, SquiggleTokenSet } from "./tokenSet";
import { officialTraits, type OfficialTraits } from "./traits";

/** 27 November 2020, 00:00 UTC to 24:00 UTC: Art Blocks' first day. */
export const DAY_ZERO_START = Date.UTC(2020, 10, 27) / 1000;
export const DAY_ZERO_END = DAY_ZERO_START + 86_400;

export interface SquiggleFacts {
  readonly token: SquiggleToken;
  readonly params: SquiggleParams;
  readonly traits: OfficialTraits;
  readonly community: readonly CommunityTrait[];
  /** Other tokens with the same "DNA": every official trait but the type. */
  readonly sameTraits: readonly number[];
}

const cache = new WeakMap<SquiggleTokenSet, readonly SquiggleFacts[]>();

/**
 * Every token's script values, Art Blocks' traits and SquiggleDAO's
 * computable traits, with Twins and Triplets (tokens sharing every official
 * trait but the type) found across the set. Computed once per token set.
 */
export function squiggleFacts(set: SquiggleTokenSet): readonly SquiggleFacts[] {
  const known = cache.get(set);
  if (known !== undefined) return known;
  const base = set.tokens.map((token) => {
    const params = squiggleParams(token.hash);
    const traits = officialTraits(params);
    const dayZero =
      token.mint.unix >= DAY_ZERO_START && token.mint.unix < DAY_ZERO_END;
    return {
      token,
      params,
      traits,
      community: communityTraits(token.tokenId, params, traits, dayZero),
      key: dnaKey(traits),
    };
  });
  const groups = new Map<string, number[]>();
  for (const entry of base) {
    const group = groups.get(entry.key) ?? [];
    group.push(entry.token.tokenId);
    groups.set(entry.key, group);
  }
  const facts = base.map((entry): SquiggleFacts => {
    const group = groups.get(entry.key) ?? [];
    const others = group.filter((id) => id !== entry.token.tokenId);
    const community: CommunityTrait[] = [...entry.community];
    if (group.length === 2) community.push("Twin");
    if (group.length === 3) community.push("Triplet");
    return {
      token: entry.token,
      params: entry.params,
      traits: entry.traits,
      community,
      sameTraits: others,
    };
  });
  cache.set(set, facts);
  return facts;
}
