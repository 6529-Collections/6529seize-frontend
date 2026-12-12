import { entryEditFormOf } from "@/components/chain-waves/entryEditForm";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import { ApiCompetitionCapability } from "@/generated/models/ApiCompetitionCapability";

const competition = (
  ...capabilities: ApiCompetitionCapability[]
): ApiCompetition => ({ capabilities }) as unknown as ApiCompetition;

describe("entryEditFormOf", () => {
  it("edits a Meme card entry in its own steps", () => {
    expect(
      entryEditFormOf(competition(ApiCompetitionCapability.MainStage))
    ).toBe("memes");
  });

  it("edits other competitions' entries in the competition entry form", () => {
    expect(entryEditFormOf(competition())).toBe("competition");
    expect(
      entryEditFormOf(competition(ApiCompetitionCapability.Announcements))
    ).toBe("competition");
  });

  it("offers no edit for a curation entry or a Quorum proposal, whose own steps have none", () => {
    expect(
      entryEditFormOf(competition(ApiCompetitionCapability.Curation))
    ).toBeNull();
    expect(
      entryEditFormOf(competition(ApiCompetitionCapability.Quorum))
    ).toBeNull();
  });
});
