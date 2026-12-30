import { setProfileWave } from "@/services/api/profile-wave-api";
import { commonApiPost } from "@/services/api/common-api";

jest.mock("@/services/api/common-api", () => ({ commonApiPost: jest.fn() }));
jest.mock("@/services/auth/auth.utils", () => ({}));

it.each([
  { profile_wave_id: null, profile_curation_id: null },
  { profile_wave_id: "legacy", profile_curation_id: "prior" },
])(
  "submits the observed profile selection including explicit nulls %j",
  async (expected) => {
    const waveId = `0x${"a".repeat(64)}`;
    await setProfileWave({
      identity: "alice",
      waveId,
      profileCurationId: "new",
      expected,
    });
    expect(commonApiPost).toHaveBeenLastCalledWith({
      endpoint: "profiles/alice/wave",
      body: {
        wave_id: waveId,
        profile_curation_id: "new",
        expected_profile_wave_id: expected.profile_wave_id,
        expected_profile_curation_id: expected.profile_curation_id,
      },
    });
  }
);

it("preserves Wave-only requests before migration", async () => {
  await setProfileWave({ identity: "alice", waveId: "legacy" });
  expect(commonApiPost).toHaveBeenLastCalledWith({
    endpoint: "profiles/alice/wave",
    body: { wave_id: "legacy" },
  });
});
