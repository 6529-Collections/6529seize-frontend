import { ApiDropMainType } from "@/generated/models/ApiDropMainType";
import { ApiIdentitySubscriptionTargetAction } from "@/generated/models/ApiIdentitySubscriptionTargetAction";
import { ApiNotificationCause } from "@/generated/models/ApiNotificationCause";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { ApiSubscriptionCoverageStatus } from "@/generated/models/ApiSubscriptionCoverageStatus";
import { commonApiFetch } from "@/services/api/common-api";
import { fetchNotificationsV2 } from "@/services/api/notifications-v2-api";
import type { INotificationDropReacted } from "@/types/feed.types";

const mockRetiredCompetitionFlag = jest.fn(() => false);
jest.mock("@/helpers/competition.helpers", () => ({
  isMultiCompetitionEnabled: () => mockRetiredCompetitionFlag(),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

const identity = (
  handle: string,
  { subscribed = false }: { readonly subscribed?: boolean } = {}
) => ({
  id: `${handle}-id`,
  handle,
  primary_address: `0x${handle}`,
  pfp: `${handle}.png`,
  level: 1,
  classification: ApiProfileClassification.Pseudonym,
  badges: {},
  context_profile_context: {
    subscribed,
  },
});

const wave = {
  id: "wave-1",
  name: "Wave 1",
  pfp: "wave.png",
  last_drop_time: 100,
  created_at: 50,
  subscribers_count: 10,
  has_competition: false,
  is_dm_wave: true,
  description_drop: {
    id: "description-drop",
    title: "Wave 1",
    description: "Description",
  },
  total_drops_count: 1,
  is_private: false,
  context_profile_context: {
    subscribed: false,
    pinned: false,
    can_chat: true,
    unread_drops: 0,
    muted: false,
  },
};

const drop = {
  id: "drop-1",
  serial_no: 12,
  drop_type: ApiDropMainType.Chat,
  author: identity("author"),
  created_at: 1000,
  updated_at: null,
  title: null,
  content: "hello",
  media: [],
  attachments: [],
  parts_count: 1,
  referenced_nfts: [],
  mentioned_users: [],
  mentioned_groups: [],
  mentioned_waves: [],
  reactions: [],
  boosts: 0,
  hide_link_preview: false,
  nft_links: [],
  is_signed: false,
  context_profile_context: {
    reaction: null,
    boosted: false,
    bookmarked: false,
  },
};

describe("fetchNotificationsV2", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRetiredCompetitionFlag.mockReturnValue(false);
  });

  it.each([identity("sender"), null])(
    "retains encrypted inbox metadata with sender %j",
    async (sender) => {
      const group = `0x${"ab".repeat(32)}`;
      jest.mocked(commonApiFetch).mockResolvedValue({
        unread_count: 1,
        notifications: [
          {
            id: 124,
            created_at: 1000,
            read_at: null,
            cause: ApiNotificationCause.E2EeMessage,
            related_identity: sender,
            related_drops: [],
            additional_context: {
              encrypted_group: group,
              encrypted_message_seq: 7,
              text: "never trust server plaintext for an encrypted preview",
            },
          },
        ],
      });
      const response = await fetchNotificationsV2({ limit: "30" });
      expect(response.notifications).toEqual([
        expect.objectContaining({
          id: 124,
          cause: ApiNotificationCause.E2EeMessage,
          related_identity: sender
            ? expect.objectContaining({ handle: "sender" })
            : null,
          additional_context: {
            encrypted_group: group,
            encrypted_message_seq: 7,
          },
        }),
      ]);
      expect(response.unread_count).toBe(1);
      expect(response.nextPageParam).toBe(124);
    }
  );

  it("retains artwork submission context and drops malformed artist alerts", async () => {
    const context = {
      artist_id: "artist-id",
      wave_id: "wave-1",
      drop_id: "drop-1",
      competition_id: "competition",
      entry_id: "entry",
      competition_title: "Main Stage",
      artwork_title: null,
      submitted_at: 1000,
    };
    const notification = {
      id: 123,
      cause: ApiNotificationCause.ArtistArtworkSubmitted,
      created_at: 1000,
      read_at: null,
      related_identity: identity("artist"),
      related_drops: [drop],
      related_wave: wave,
      additional_context: context,
    };
    jest.mocked(commonApiFetch).mockResolvedValue({
      unread_count: 1,
      notifications: [
        notification,
        { ...notification, id: 125, related_drops: [] },
        {
          ...notification,
          id: 124,
          additional_context: { ...context, entry_id: undefined },
        },
      ],
    });
    const result = await fetchNotificationsV2({ limit: "30" });
    expect(result.notifications).toHaveLength(1);
    expect(result.notifications[0]).toMatchObject({
      id: 123,
      cause: ApiNotificationCause.ArtistArtworkSubmitted,
      additional_context: context,
      related_identity: { handle: "artist" },
      related_drops: [{ id: "drop-1" }],
    });
  });

  it.each(["INVITED", "ACCEPTED"])(
    "preserves collaboration identity and artwork context for %s",
    async (event_type) => {
      jest.mocked(commonApiFetch).mockResolvedValue({
        unread_count: 1,
        notifications: [
          {
            id: 123,
            cause: ApiNotificationCause.MemeCollaboration,
            created_at: 1000,
            read_at: null,
            related_identity: identity("artist"),
            related_drops: [],
            additional_context: {
              event_type,
              actor_id: "artist-id",
              artwork_name: "Test Cat",
              wave_id: "wave",
              drop_id: "drop",
              invitation_id: "invite",
            },
          },
        ],
      });
      const response = await fetchNotificationsV2({ limit: "30" });
      expect(response.notifications).toHaveLength(1);
      expect(response.notifications[0]).toMatchObject({
        related_identity: {
          id: "artist-id",
          handle: "artist",
          pfp: "artist.png",
          level: 1,
        },
        additional_context: {
          event_type,
          actor_id: "artist-id",
          artwork_name: "Test Cat",
          wave_id: "wave",
          drop_id: "drop",
          invitation_id: "invite",
        },
      });
    }
  );

  it("retains historical collaboration notifications without optional identity or title", async () => {
    jest.mocked(commonApiFetch).mockResolvedValue({
      unread_count: 1,
      notifications: [
        {
          id: 123,
          cause: ApiNotificationCause.MemeCollaboration,
          created_at: 1000,
          read_at: null,
          related_identity: null,
          related_drops: [],
          additional_context: {
            event_type: "INVITED",
            wave_id: "wave",
            drop_id: "drop",
            invitation_id: "invite",
          },
        },
      ],
    });
    const response = await fetchNotificationsV2({ limit: "30" });
    expect(response.notifications[0]).toMatchObject({ related_identity: null });
    expect(response.notifications[0]).not.toHaveProperty(
      "additional_context.artwork_name"
    );
  });

  it("opts in to native notifications only when enabled", async () => {
    mockRetiredCompetitionFlag.mockReturnValue(true);
    jest
      .mocked(commonApiFetch)
      .mockResolvedValue({ unread_count: 0, notifications: [] });
    await fetchNotificationsV2({ limit: "30" });
    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { limit: "30", include_competitions: "true" },
      })
    );
  });

  it("fetches v2 notifications and expands grouped reaction reactors", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 1,
      notifications: [
        {
          id: 7,
          cause: ApiNotificationCause.DropReacted,
          created_at: 2000,
          read_at: null,
          related_identity: identity("fallback"),
          related_wave: wave,
          related_drops: [drop],
          additional_context: {
            reaction: ":green_circle:",
            reactors: [
              { handle: "alice", pfp: "alice.png", subscribed: true },
              { handle: "bob", pfp: "bob.png", subscribed: false },
            ],
          },
        },
      ],
    });

    const response = await fetchNotificationsV2({
      limit: "30",
      pageParam: 99,
      cause: [ApiNotificationCause.DropReacted],
    });

    expect(commonApiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        cache: "no-store",
        endpoint: "v2/notifications",
        errorMode: "structured",
        params: {
          limit: "30",
          include_competitions: "true",
          id_less_than: "99",
          cause: ApiNotificationCause.DropReacted,
        },
      })
    );
    expect(response.unread_count).toBe(1);
    expect(response.notifications).toHaveLength(2);
    expect(response.notifications.map((n) => n.id)).toEqual([7, 7]);
    const reactionNotifications = response.notifications.filter(
      (notification): notification is INotificationDropReacted =>
        notification.cause === ApiNotificationCause.DropReacted
    );
    expect(reactionNotifications.map((n) => n.related_identity.handle)).toEqual(
      ["alice", "bob"]
    );
    expect(
      reactionNotifications.map((n) => n.related_identity.subscribed_actions)
    ).toEqual([[ApiIdentitySubscriptionTargetAction.WaveCreated], []]);
    const [firstNotification] = reactionNotifications;
    if (firstNotification) {
      const mappedDrop = firstNotification.related_drops[0]!;
      expect(mappedDrop.wave.id).toBe("wave-1");
      expect(mappedDrop.wave).toMatchObject({ is_direct_message: true });
      expect(mappedDrop.parts[0]?.content).toBe("hello");
      return;
    }

    throw new Error("Expected drop reacted notification");
  });

  it("preserves followed state for grouped reaction reactor matching related identity", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 1,
      notifications: [
        {
          id: 10,
          cause: ApiNotificationCause.DropReacted,
          created_at: 2000,
          read_at: null,
          related_identity: identity("alice", { subscribed: true }),
          related_wave: wave,
          related_drops: [drop],
          additional_context: {
            reaction: ":green_circle:",
            reactors: [
              { handle: "alice", pfp: "alice-new.png", subscribed: true },
            ],
          },
        },
      ],
    });

    const response = await fetchNotificationsV2({
      limit: "30",
      cause: [ApiNotificationCause.DropReacted],
    });

    expect(response.notifications).toHaveLength(1);
    const [notification] = response.notifications;
    if (notification?.cause !== ApiNotificationCause.DropReacted) {
      throw new Error("Expected drop reacted notification");
    }
    expect(notification.related_identity).toEqual(
      expect.objectContaining({
        handle: "alice",
        pfp: "alice-new.png",
        subscribed_actions: expect.arrayContaining([expect.any(String)]),
      })
    );
  });

  it("normalizes related wave on wave-created notifications", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 0,
      notifications: [
        {
          id: 8,
          cause: ApiNotificationCause.WaveCreated,
          created_at: 3000,
          read_at: null,
          related_identity: identity("creator"),
          related_wave: wave,
          related_drops: [],
          additional_context: {
            wave_id: "wave-1",
          },
        },
      ],
    });

    const response = await fetchNotificationsV2({ limit: "30" });
    const [notification] = response.notifications;

    expect(notification).toMatchObject({
      cause: ApiNotificationCause.WaveCreated,
      related_wave: {
        id: "wave-1",
        is_direct_message: true,
      },
      additional_context: {
        wave_id: "wave-1",
      },
    });
  });

  it("does not default all-drops vote context to reset rating", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 0,
      notifications: [
        {
          id: 11,
          cause: ApiNotificationCause.AllDrops,
          created_at: 5000,
          read_at: null,
          related_identity: identity("poster"),
          related_wave: wave,
          related_drops: [drop],
          additional_context: {},
        },
      ],
    });

    const response = await fetchNotificationsV2({ limit: "30" });
    const [notification] = response.notifications;

    expect(notification?.cause).toBe(ApiNotificationCause.AllDrops);
    expect(notification?.additional_context).toEqual({});
  });

  it("preserves identity rating rater totals in additional context", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 0,
      notifications: [
        {
          id: 12,
          cause: ApiNotificationCause.IdentityRep,
          created_at: 6000,
          read_at: null,
          related_identity: identity("rater"),
          related_drops: [],
          additional_context: {
            amount: 3,
            rater_rating: 5004,
            total: 5004,
            category: "phoeb",
          },
        },
        {
          id: 13,
          cause: ApiNotificationCause.IdentityNic,
          created_at: 7000,
          read_at: null,
          related_identity: identity("rater"),
          related_drops: [],
          additional_context: {
            amount: -2,
            rater_rating: 98,
            total: 120,
          },
        },
      ],
    });

    const response = await fetchNotificationsV2({ limit: "30" });

    expect(response.notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          cause: ApiNotificationCause.IdentityRep,
          additional_context: {
            amount: 3,
            rater_rating: 5004,
            total: 5004,
            category: "phoeb",
          },
        }),
        expect.objectContaining({
          cause: ApiNotificationCause.IdentityNic,
          additional_context: {
            amount: -2,
            rater_rating: 98,
            total: 120,
          },
        }),
      ])
    );
  });

  it("preserves drop voted rating change and total context", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 0,
      notifications: [
        {
          id: 14,
          cause: ApiNotificationCause.DropVoted,
          created_at: 8000,
          read_at: null,
          related_identity: identity("voter"),
          related_wave: wave,
          related_drops: [drop],
          additional_context: {
            vote: 500,
            vote_change: -500,
            total_vote: 12345,
          },
        },
      ],
    });

    const response = await fetchNotificationsV2({ limit: "30" });

    expect(response.notifications[0]).toEqual(
      expect.objectContaining({
        cause: ApiNotificationCause.DropVoted,
        additional_context: {
          vote: 500,
          vote_change: -500,
          total_vote: 12345,
        },
      })
    );
  });

  it("drops unknown notification causes safely", async () => {
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    try {
      (commonApiFetch as jest.Mock).mockResolvedValue({
        unread_count: 0,
        notifications: [
          {
            id: 9,
            cause: "NEW_CAUSE" as ApiNotificationCause,
            created_at: 4000,
            read_at: null,
            related_identity: identity("unknown"),
            related_drops: [],
            additional_context: {},
          },
        ],
      });

      const response = await fetchNotificationsV2({ limit: "30" });

      expect(response.notifications).toEqual([]);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Unsupported notification cause "NEW_CAUSE"')
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it("maps subscription coverage without requiring a related identity", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 1,
      notifications: [
        {
          id: 15,
          cause: ApiNotificationCause.SubscriptionCoverage,
          created_at: 9000,
          read_at: null,
          related_identity: null,
          related_drops: [],
          additional_context: {
            profile_handle: "sesamenoodles",
            status: ApiSubscriptionCoverageStatus.RunningLow,
            consolidation_key: "profile-key",
            mint_capacity: 4,
            allocated_mints: 4,
            fully_funded_drops: 2,
            funded_through: {
              token_id: 560,
              mint_at: new Date("2026-10-12T15:40:00Z"),
            },
            next_unfunded: {
              token_id: 561,
              mint_at: new Date("2026-10-14T15:40:00Z"),
              requested_mints: 3,
              funded_mints: 1,
              missing_mints: 2,
            },
            minimum_top_up_eth: "0.08058",
            top_up_deadline: null,
          },
        },
      ],
    });

    const response = await fetchNotificationsV2({ limit: "30" });

    expect(response.notifications).toEqual([
      expect.objectContaining({
        cause: ApiNotificationCause.SubscriptionCoverage,
        additional_context: expect.objectContaining({
          profile_handle: "sesamenoodles",
          status: ApiSubscriptionCoverageStatus.RunningLow,
          fully_funded_drops: 2,
          minimum_top_up_eth: "0.08058",
        }),
      }),
    ]);
  });

  it("drops malformed subscription coverage notifications", async () => {
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    try {
      (commonApiFetch as jest.Mock).mockResolvedValue({
        unread_count: 1,
        notifications: [
          {
            id: 16,
            cause: ApiNotificationCause.SubscriptionCoverage,
            created_at: 9000,
            read_at: null,
            related_identity: null,
            related_drops: [],
            additional_context: {
              profile_handle: "sesamenoodles",
              status: ApiSubscriptionCoverageStatus.Covered,
            },
          },
        ],
      });

      const response = await fetchNotificationsV2({ limit: "30" });

      expect(response.notifications).toEqual([]);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          "Invalid SUBSCRIPTION_COVERAGE notification context"
        )
      );
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
  it.each([null, undefined])(
    "ignores returned-credit rows with missing context (%s)",
    async (additional_context) => {
      (commonApiFetch as jest.Mock).mockResolvedValue({
        unread_count: 1,
        notifications: [
          {
            id: 100,
            cause: ApiNotificationCause.VotingCreditsReturned,
            created_at: 1000,
            read_at: null,
            related_identity: null,
            related_drops: [],
            additional_context,
          },
        ],
      });
      expect(
        (await fetchNotificationsV2({ limit: "30" })).notifications
      ).toEqual([]);
    }
  );

  it.each([wave, undefined])(
    "preserves optional wave context for returned credits without a drop or actor (%p)",
    async (relatedWave) => {
      const context = {
        event_id: "release",
        reason: "AUTHOR_DELETED",
        wave_id: "wave",
        competition_id: "competition",
        competition_title: "Main Stage",
        entry_id: "entry",
        drop_id: "deleted",
        submission_title: "Freedom To Transcend",
        credit_type: "TDH",
        amount: 500,
        released_at: 900,
      };
      (commonApiFetch as jest.Mock).mockResolvedValue({
        unread_count: 1,
        notifications: [
          {
            id: 100,
            cause: ApiNotificationCause.VotingCreditsReturned,
            created_at: 1000,
            read_at: null,
            related_identity: null,
            related_drops: [],
            additional_context: context,
            ...(relatedWave ? { related_wave: relatedWave } : {}),
          },
        ],
      });
      const response = await fetchNotificationsV2({ limit: "30" });
      expect(response.notifications).toEqual([
        {
          id: 100,
          cause: ApiNotificationCause.VotingCreditsReturned,
          created_at: 1000,
          read_at: null,
          additional_context: context,
          ...(relatedWave ? { related_wave: relatedWave } : {}),
        },
      ]);
    }
  );

  it.each([
    ["AUTHOR_EDITED", 1],
    ["UNKNOWN_REASON", 0],
  ])(
    "keeps returned credits for an author's edit and ignores unknown reasons (%s)",
    async (reason, kept) => {
      (commonApiFetch as jest.Mock).mockResolvedValue({
        unread_count: 1,
        notifications: [
          {
            id: 100,
            cause: ApiNotificationCause.VotingCreditsReturned,
            created_at: 1000,
            read_at: null,
            related_identity: null,
            related_drops: [],
            additional_context: {
              event_id: "release",
              reason,
              wave_id: "wave",
              competition_id: "competition",
              competition_title: "Main Stage",
              entry_id: "entry",
              drop_id: "drop",
              submission_title: "Title",
              credit_type: "TDH",
              amount: 500,
              released_at: 900,
            },
          },
        ],
      });
      expect(
        (await fetchNotificationsV2({ limit: "30" })).notifications
      ).toHaveLength(kept);
    }
  );

  it.each([0, -5, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    "ignores malformed returned credit amounts (%s)",
    async (amount) => {
      (commonApiFetch as jest.Mock).mockResolvedValue({
        unread_count: 1,
        notifications: [
          {
            id: 100,
            cause: ApiNotificationCause.VotingCreditsReturned,
            created_at: 1000,
            read_at: null,
            related_identity: null,
            related_drops: [],
            additional_context: {
              event_id: "release",
              reason: "WIN",
              wave_id: "wave",
              competition_id: "competition",
              competition_title: "Main Stage",
              entry_id: "entry",
              drop_id: "drop",
              submission_title: "Title",
              credit_type: "TDH",
              amount,
              released_at: 900,
            },
          },
        ],
      });
      expect(
        (await fetchNotificationsV2({ limit: "30" })).notifications
      ).toEqual([]);
    }
  );

  it("maps competition lifecycle notifications without a related identity or shared drops", async () => {
    const context = {
      event_id: "event",
      event_type: "WINNER_SELECTED",
      wave_id: "wave",
      competition_id: "competition",
      competition_title: "Native Rank",
      entry_id: "entry",
    };
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 1,
      notifications: [
        {
          id: 100,
          cause: ApiNotificationCause.CompetitionLifecycle,
          created_at: 1000,
          read_at: null,
          related_identity: null,
          related_drops: [],
          additional_context: context,
        },
      ],
    });
    const response = await fetchNotificationsV2({ limit: "30" });
    expect(response.notifications).toEqual([
      {
        id: 100,
        cause: ApiNotificationCause.CompetitionLifecycle,
        created_at: 1000,
        read_at: null,
        additional_context: context,
      },
    ]);
  });

  it.each([
    "wave_id",
    "competition_id",
    "competition_title",
    "event_id",
    "event_type",
  ])("rejects lifecycle events missing %s", async (missingField) => {
    const context: Record<string, string> = {
      wave_id: "wave",
      competition_id: "competition",
      competition_title: "Rank",
      event_id: "event",
      event_type: "WINNER_SELECTED",
    };
    delete context[missingField];
    (commonApiFetch as jest.Mock).mockResolvedValue({
      unread_count: 1,
      notifications: [
        {
          id: 100,
          cause: ApiNotificationCause.CompetitionLifecycle,
          created_at: 1000,
          read_at: null,
          related_identity: null,
          related_drops: [],
          additional_context: context,
        },
      ],
    });
    const response = await fetchNotificationsV2({ limit: "30" });
    expect(response.notifications).toEqual([]);
    expect(response.nextPageParam).toBe(100);
  });
});
