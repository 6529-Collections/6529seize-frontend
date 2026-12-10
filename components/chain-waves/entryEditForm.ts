import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import { ApiCompetitionCapability } from "@/generated/models/ApiCompetitionCapability";

/**
 * Which steps an edit takes: a Meme card entry's own steps, or the entry
 * form of the other competitions, both filled in with the entry as it
 * stands. None for a curation entry, whose link only its own steps check
 * as a curation link, nor for a Quorum proposal, whose sections only its
 * own steps build: those steps have no edit, so neither is offered.
 */
export const entryEditFormOf = (
  competition: ApiCompetition
): "memes" | "competition" | null => {
  const capabilities = competition.capabilities;
  if (capabilities.includes(ApiCompetitionCapability.MainStage)) {
    return "memes";
  }
  if (
    capabilities.includes(ApiCompetitionCapability.Curation) ||
    capabilities.includes(ApiCompetitionCapability.Quorum)
  ) {
    return null;
  }
  return "competition";
};
