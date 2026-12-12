import { getOptimisticDrop } from "@/components/waves/utils/getOptimisticDrop";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { ApiDropModerationStatus } from "@/generated/models/ApiDropModerationStatus";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiWave } from "@/generated/models/ApiWave";

jest.mock("@/helpers/waves/drop.helpers", () => ({
  ...jest.requireActual("@/helpers/waves/drop.helpers"),
  getOptimisticDropId: jest.fn(() => "temp-drop-1"),
}));

const buildRequest = (): ApiCreateDropRequest =>
  ({
    parts: [{ content: "gm", media: [] }],
    referenced_nfts: [],
    mentioned_users: [],
    mentioned_waves: [],
    mentioned_groups: [],
    metadata: [],
  }) as unknown as ApiCreateDropRequest;

const buildProfile = (extra: Record<string, unknown> = {}) =>
  ({
    id: "profile-1",
    handle: "alice",
    banner1: null,
    banner2: null,
    ...extra,
  }) as ApiIdentity;

const buildWave = (extra: Record<string, unknown> = {}) =>
  ({
    id: "wave-1",
    name: "Wave",
    pinned: false,
    picture: null,
    description_drop: { id: "description-drop" },
    last_drop_time: 0,
    participation: {
      authenticated_user_eligible: true,
      submission_strategy: null,
    },
    voting: {
      authenticated_user_eligible: true,
      credit_type: "TDH",
      credit_scope: "WAVE",
      period: null,
      forbid_negative_votes: false,
      credit_nfts: null,
    },
    chat: {
      authenticated_user_eligible: true,
      links_disabled: false,
    },
    identity_wave: false,
    author: { handle: "alice" },
    ...extra,
  }) as unknown as ApiWave;

describe("getOptimisticDrop", () => {
  it("keeps the author's validator date, so the badge shows before the server copy arrives", () => {
    const validatorSince = Date.UTC(2026, 10, 13);
    const connectedProfile = {
      id: "profile-1",
      handle: "alice",
      banner1: null,
      banner2: null,
      validator_since: validatorSince,
    } as ApiIdentity;

    const result = getOptimisticDrop(
      buildRequest(),
      connectedProfile,
      buildWave(),
      null,
      ApiDropType.Chat
    );

    expect(result?.author.validator_since).toBe(validatorSince);
  });

  it("leaves the validator date out for an author who is not a validator", () => {
    const connectedProfile = {
      id: "profile-1",
      handle: "alice",
      banner1: null,
      banner2: null,
    } as ApiIdentity;

    const result = getOptimisticDrop(
      buildRequest(),
      connectedProfile,
      buildWave(),
      null,
      ApiDropType.Chat
    );

    expect(result?.author).not.toHaveProperty("validator_since");
  });

  it("marks a locally authored optimistic drop as visible", () => {
    const result = getOptimisticDrop(
      buildRequest(),
      buildProfile(),
      buildWave(),
      null,
      ApiDropType.Chat
    );

    expect(result).toEqual(
      expect.objectContaining({
        id: "temp-drop-1",
        moderation: {
          status: ApiDropModerationStatus.Visible,
          can_view: true,
        },
        viewer_context: {
          author_blocked: false,
          drop_hidden: false,
        },
      })
    );
  });

  it("carries the wave's and author's chain ids, and null for ones cached before them", () => {
    const chainId = `0x${"ab".repeat(32)}`;
    const withIds = getOptimisticDrop(
      buildRequest(),
      buildProfile({ chain_id: chainId }),
      buildWave({ chain_id: chainId }),
      null,
      ApiDropType.Chat
    );
    expect(withIds?.wave.chain_id).toBe(chainId);
    expect(withIds?.author.chain_id).toBe(chainId);

    const withoutIds = getOptimisticDrop(
      buildRequest(),
      buildProfile(),
      buildWave(),
      null,
      ApiDropType.Chat
    );
    expect(withoutIds?.wave.chain_id).toBeNull();
    expect(withoutIds?.author.chain_id).toBeNull();
  });
});
