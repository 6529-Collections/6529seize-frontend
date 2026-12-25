import type { ApiWave } from "@/generated/models/ApiWave";
import {
  getOfficialWaveMetadataLabel,
  getProfileCurationSourceWaveRequest,
  resolveProfileCuration,
  resolveWavePickerViewState,
} from "@/components/user/waves/userPageProfileWave.helpers";

describe("profile Curation helpers", () => {
  it("preserves the separate mobile and desktop number formats for source totals", () => {
    const wave = {
      metrics: { drops_count: 12345, subscribers_count: 6789 },
    } as ApiWave;
    expect(getOfficialWaveMetadataLabel(wave, "en-US", "desktop")).toBe(
      "12345 source posts • 6789 joined"
    );
    expect(getOfficialWaveMetadataLabel(wave, "en-US", "mobile")).toBe(
      "12,345 source posts • 6,789 joined"
    );
    expect(getOfficialWaveMetadataLabel(wave, "de-DE", "mobile")).toBe(
      "12.345 Quellbeiträge • Mitglieder: 6.789"
    );
  });

  it.each([
    [1, "1 исходная публикация"],
    [2, "2 исходные публикации"],
    [11, "11 исходных публикаций"],
  ] as const)("selects the Russian source-post form for %i", (count, posts) => {
    const wave = {
      metrics: { drops_count: count, subscribers_count: 0 },
    } as ApiWave;
    expect(getOfficialWaveMetadataLabel(wave, "ru-RU", "desktop")).toBe(
      posts + " • Участники: 0"
    );
  });

  it("builds a public Chat Wave with owner-only administration", () => {
    const request = getProfileCurationSourceWaveRequest({
      adminGroupId: "group-1",
      handle: "alice",
      now: 123_456,
    });

    expect(request.name).toBe("alice Curation");
    expect(request.wave.admin_group?.group_id).toBe("group-1");
    expect(request.visibility.scope.group_id).toBeNull();
    expect(request.participation.scope.group_id).toBeNull();
    expect(request.chat.scope.group_id).toBeNull();
    expect(request.description_drop.parts[0]?.content).toContain("@alice");
  });

  it("offers setup when none of the user's Waves are eligible", () => {
    expect(
      resolveWavePickerViewState({
        createdWaves: [],
        hasCreatedProfile: true,
        hasActiveProfileProxy: false,
        isOwnProfile: true,
        status: "success",
      })
    ).toEqual({ kind: "no_public_waves", hasCreatedWaves: false });
  });

  it("falls back to the first available Curation after a stale selection", () => {
    const available = { id: "curation-1" } as any;

    expect(resolveProfileCuration([available], "deleted-curation")).toBe(
      available
    );
  });
});
