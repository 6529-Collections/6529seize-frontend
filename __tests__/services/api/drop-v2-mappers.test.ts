import type { ApiWaveOverview } from "@/generated/models/ApiWaveOverview";
import {
  createFallbackWaveMin,
  mapApiWaveOverviewToApiWaveMin,
  mapIdentityOverviewToProfileMin,
  mapMentionedWaves,
} from "@/services/api/drop-v2-mappers";
import type { ApiDropV2 } from "@/generated/models/ApiDropV2";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { waveMoveSignal } from "@/lib/waves-move/scope";

type ApiWaveOverviewWithVoteRestrictions = ApiWaveOverview & {
  readonly forbid_negative_votes?: boolean;
};

const createWaveOverview = (
  overrides: Partial<ApiWaveOverviewWithVoteRestrictions> = {}
): ApiWaveOverviewWithVoteRestrictions => ({
  id: "wave-1",
  name: "Wave 1",
  pfp: "wave.png",
  last_drop_time: 100,
  created_at: 50,
  subscribers_count: 1,
  has_competition: false,
  is_dm_wave: false,
  description_drop: {},
  total_drops_count: 1,
  is_private: false,
  context_profile_context: {
    subscribed: false,
    pinned: false,
    can_chat: true,
    unread_drops: 0,
    muted: false,
  },
  ...overrides,
});

describe("mapApiWaveOverviewToApiWaveMin", () => {
  it("carries the overview's chain id, and none for fallback waves", () => {
    const chainId = `0x${"ab".repeat(32)}`;
    expect(
      mapApiWaveOverviewToApiWaveMin(createWaveOverview({ chain_id: chainId }))
        .chain_id
    ).toBe(chainId);
    expect(createFallbackWaveMin("wave-1").chain_id).toBeNull();
  });

  it("does not give a mentioned wave the containing wave's chain id", () => {
    const containingWave = mapApiWaveOverviewToApiWaveMin(
      createWaveOverview({ chain_id: `0x${"ab".repeat(32)}` })
    );
    const drop = {
      mentioned_waves: [{ id: "wave-2", name: "Wave 2", in_content: "Wave 2" }],
    } as unknown as ApiDropV2;

    const [mentioned] = mapMentionedWaves(drop, containingWave);

    expect(mentioned?.wave?.id).toBe("wave-2");
    expect(mentioned?.wave?.chain_id).toBeNull();
  });

  it("gives an overview cached before chain ids a null chain id", () => {
    const { chain_id: _chainId, ...overview } = createWaveOverview({
      chain_id: `0x${"ab".repeat(32)}`,
    });
    expect(
      mapApiWaveOverviewToApiWaveMin(overview as ApiWaveOverview).chain_id
    ).toBeNull();
  });

  it("preserves the API move signal and leaves it unspecified for fallback waves", () => {
    const overview = createWaveOverview();
    const movingWave = { ...overview, stays_on_site: false };

    expect(waveMoveSignal(mapApiWaveOverviewToApiWaveMin(movingWave))).toBe(
      true
    );
    expect(waveMoveSignal(mapApiWaveOverviewToApiWaveMin(overview))).toBeNull();
    expect(waveMoveSignal(createFallbackWaveMin(overview.id))).toBeNull();
  });

  it("preserves the anonymous author marker when adapting V2 drop identities", () => {
    const profile = mapIdentityOverviewToProfileMin({
      id: "anonymous-entry-profile",
      chain_id: null,
      handle: "Anonymous",
      primary_address: "",
      level: 0,
      classification: ApiProfileClassification.Pseudonym,
      is_anonymous: true,
      badges: { artist_of_main_stage_submissions: 0, artist_of_memes: 0 },
    });
    expect(profile.is_anonymous).toBe(true);
    expect(profile.primary_address).toBe("");
  });

  it("keeps a V2 drop author's chain id", () => {
    const chainId = `0x${"a".repeat(64)}`;
    const identity = {
      id: "author-profile",
      chain_id: chainId,
      handle: "author",
      primary_address: "0xauthor",
      level: 1,
      classification: ApiProfileClassification.Pseudonym,
      badges: { artist_of_main_stage_submissions: 0, artist_of_memes: 0 },
    };

    expect(mapIdentityOverviewToProfileMin(identity).chain_id).toBe(chainId);
  });

  it("gives a V2 drop author without a chain id a null chain id", () => {
    const identity = {
      id: "author-profile",
      handle: "author",
      primary_address: "0xauthor",
      level: 1,
      classification: ApiProfileClassification.Pseudonym,
      badges: { artist_of_main_stage_submissions: 0, artist_of_memes: 0 },
    } as Parameters<typeof mapIdentityOverviewToProfileMin>[0];

    expect(mapIdentityOverviewToProfileMin(identity).chain_id).toBeNull();
  });

  it("preserves no-negative vote waves from V2 overviews", () => {
    const result = mapApiWaveOverviewToApiWaveMin(
      createWaveOverview({ forbid_negative_votes: true })
    );

    expect(result.forbid_negative_votes).toBe(true);
  });

  it("allows negative votes when the V2 overview does not forbid them", () => {
    expect(
      mapApiWaveOverviewToApiWaveMin(
        createWaveOverview({ forbid_negative_votes: false })
      ).forbid_negative_votes
    ).toBe(false);
    expect(
      mapApiWaveOverviewToApiWaveMin(createWaveOverview()).forbid_negative_votes
    ).toBe(false);
  });

  it("maps open reply eligibility separately from chat eligibility", () => {
    const result = mapApiWaveOverviewToApiWaveMin(
      createWaveOverview({
        context_profile_context: {
          subscribed: false,
          pinned: false,
          can_chat: false,
          can_reply: true,
          unread_drops: 0,
          muted: false,
        },
      })
    );

    expect(result.authenticated_user_eligible_to_chat).toBe(false);
    expect(result.authenticated_user_eligible_to_reply).toBe(true);
    expect(result.authenticated_user_can_delete_replies).toBe(false);
  });

  it("maps reply moderation from the viewer context", () => {
    const result = mapApiWaveOverviewToApiWaveMin(
      createWaveOverview({
        context_profile_context: {
          subscribed: false,
          pinned: false,
          can_chat: true,
          can_reply: true,
          can_delete_replies: true,
          unread_drops: 0,
          muted: false,
        },
      })
    );

    expect(result.authenticated_user_can_delete_replies).toBe(true);
  });

  it("falls back to chat eligibility when the API has no reply flag", () => {
    expect(
      mapApiWaveOverviewToApiWaveMin(createWaveOverview())
        .authenticated_user_eligible_to_reply
    ).toBe(true);
  });
});
