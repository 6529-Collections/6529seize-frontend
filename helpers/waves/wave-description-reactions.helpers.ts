import { getReactionCount } from "@/components/waves/drops/reaction-utils";
import type { ApiWave } from "@/generated/models/ApiWave";

/**
 * Replaces the reactors on a wave's description drop with their number.
 *
 * The wave read carries a full profile for every reactor, and the page sends
 * the wave to the browser. The reaction chips need only `count`; the tooltip
 * and dialog fetch the names when someone opens them.
 */
export const withDescriptionReactionCounts = (wave: ApiWave): ApiWave => {
  const descriptionDrop = wave.description_drop as
    | Partial<ApiWave["description_drop"]>
    | undefined;
  const reactions = descriptionDrop?.reactions;
  if (reactions === undefined || reactions.length === 0) {
    return wave;
  }

  return {
    ...wave,
    description_drop: {
      ...wave.description_drop,
      reactions: reactions.map((reaction) => ({
        ...reaction,
        count: getReactionCount(reaction),
        profiles: [],
      })),
    },
  };
};
