import { fetchWaveReactionBatch } from "@/services/api/wave-drop-batch-retry";
import { fetchDropReplyWindowV2 } from "@/services/api/drop-reply-window-api";
import { fetchGlobalDropsSearchV2 } from "@/services/api/global-drops-search-api";
import { ApiDropMainType } from "@/generated/models/ApiDropMainType";
import { ApiDropSearchStrategy } from "@/generated/models/ApiDropSearchStrategy";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { ApiDropModerationStatus } from "@/generated/models/ApiDropModerationStatus";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropV2 } from "@/generated/models/ApiDropV2";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { ApiSubmissionDropStatus } from "@/generated/models/ApiSubmissionDropStatus";
import type { ApiWaveMin } from "@/generated/models/ApiWaveMin";
import { publishProfileBlockChange } from "@/services/content-moderation/profile-block-changes";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import {
  fetchBoostedDropsV2,
  fetchDropPollOptionVotersV2,
  fetchDropReactionDetailsV2,
  fetchDropMetadataByIdV2,
  fetchDropRepliesV2,
  fetchDropsV2ByIds,
  fetchDropV2ById,
  fetchGlobalBoostedDropsV2,
  fetchWaveDropsFeedV2,
  fetchWaveCompetitionDropsV2,
  fetchWaveSearchAuthors,
  mapLeaderboardDropV2,
  voteDropPollV2,
} from "@/services/api/wave-drops-v2-api";

jest.mock("@/services/api/common-api", () => ({
  getStructuredApiErrorStatus: jest.requireActual<
    typeof import("@/services/api/common-api")
  >("@/services/api/common-api").getStructuredApiErrorStatus,
  commonApiFetch: jest.fn(),
  commonApiFetchWithRetry: jest.fn(),
  commonApiPost: jest.fn(),
}));

const commonApiFetchMock = commonApiFetch as jest.MockedFunction<
  typeof commonApiFetch
>;
const commonApiPostMock = commonApiPost as jest.MockedFunction<
  typeof commonApiPost
>;

describe("fetchWaveSearchAuthors", () => {
  it("sends a bounded author-prefix request for the wave", async () => {
    const authors = [{ id: "author-1", handle: "alice", pfp: null }];
    commonApiFetchMock.mockResolvedValueOnce(authors);

    await expect(
      fetchWaveSearchAuthors({
        waveId: "wave/1",
        handle: "  ali ",
        limit: 8,
      })
    ).resolves.toBe(authors);
    expect(commonApiFetchMock).toHaveBeenCalledWith({
      endpoint: "v2/waves/wave%2F1/search-authors",
      params: { handle: "ali", limit: "8" },
      signal: undefined,
    });
  });

  it("clamps author result limits to the server contract", async () => {
    commonApiFetchMock.mockResolvedValueOnce([]);

    await fetchWaveSearchAuthors({
      waveId: "wave-1",
      handle: "",
      limit: 200,
    });

    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ params: { handle: "", limit: "20" } })
    );
  });
});

describe("fetchDropReactionDetailsV2", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("rethrows non-abort failures so detail views can retry", async () => {
    const error = new Error("reaction request failed");
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    commonApiFetchMock.mockRejectedValueOnce(error);

    await expect(fetchDropReactionDetailsV2("drop-1")).rejects.toBe(error);

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Failed to fetch Wave drop reaction details.",
      error
    );
  });

  it("rethrows abort failures without recording them", async () => {
    const abortError = Object.assign(new Error("aborted"), {
      name: "AbortError",
    });
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    commonApiFetchMock.mockRejectedValueOnce(abortError);

    await expect(fetchDropReactionDetailsV2("drop-1")).rejects.toBe(abortError);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("rethrows ERR_CANCELED failures without recording them", async () => {
    const canceledError = Object.assign(new Error("canceled"), {
      code: "ERR_CANCELED",
    });
    const consoleErrorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    commonApiFetchMock.mockRejectedValueOnce(canceledError);

    await expect(fetchDropReactionDetailsV2("drop-1")).rejects.toBe(
      canceledError
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});

const identity = {
  id: "author-id",
  chain_id: null,
  handle: "author",
  primary_address: "0xauthor",
  pfp: "author.png",
  level: 1,
  classification: ApiProfileClassification.Pseudonym,
  badges: {},
};

const wave = {
  id: "wave-1",
  name: "Wave 1",
  pfp: "wave.png",
  last_drop_time: 100,
  created_at: 50,
  subscribers_count: 1,
  has_competition: false,
  is_dm_wave: false,
  description_drop: {
    id: "description-drop",
    title: "Wave 1",
    description: "Description",
  },
  total_drops_count: 1,
  is_private: false,
  context_profile_context: {
    subscribed: true,
    pinned: false,
    can_chat: true,
    unread_drops: 0,
    muted: false,
  },
};

const createDrop = (partsCount: number) => ({
  id: "drop-1",
  chain_id: null,
  serial_no: 1,
  created_at: 1000,
  updated_at: null,
  is_signed: false,
  hide_link_preview: false,
  title: "Title",
  content: "Part 1",
  media: [],
  attachments: [],
  parts_count: partsCount,
  author: identity,
  drop_type: ApiDropMainType.Chat,
  referenced_nfts: [],
  mentioned_users: [],
  mentioned_groups: [],
  mentioned_waves: [],
  nft_links: [],
  reactions: [],
  boosts: 0,
  context_profile_context: {
    reaction: null,
    boosted: false,
    bookmarked: false,
  },
});

const priorityMetadata = [
  {
    data_key: "additional_media",
    data_value: JSON.stringify({
      preview_image: "ipfs://preview-image",
    }),
  },
];

const poll = {
  id: "poll-1",
  options: [
    {
      option_no: 1,
      option_string: "First",
      votes: 2,
    },
    {
      option_no: 2,
      option_string: "Second",
      votes: 3,
    },
  ],
  voted: [2],
  multichoice: false,
  anonymous: false,
  closing_time: Date.now() + 60_000,
  is_open: true,
};

const createEnrichableDrop = (overrides: Partial<ApiDropV2> = {}) => ({
  ...createDrop(1),
  drop_type: ApiDropMainType.Submission,
  priority_metadata: priorityMetadata,
  submission_context: {
    status: ApiSubmissionDropStatus.Active,
    has_metadata: true,
    voting: {
      is_open: true,
      total_votes_given: 14,
      current_calculated_vote: 10,
      predicted_final_vote: 12,
      voters_count: 7,
      place: 2,
    },
  },
  ...overrides,
});

const waveMin = {
  id: "wave-1",
  name: "Wave 1",
  picture: null,
  voting_credit_type: "TDH",
} as unknown as ApiWaveMin;

const expectNoListEnrichmentCalls = () => {
  expect(commonApiFetchMock).not.toHaveBeenCalledWith(
    expect.objectContaining({
      endpoint: expect.stringContaining("/metadata"),
    })
  );
  expect(commonApiFetchMock).not.toHaveBeenCalledWith(
    expect.objectContaining({
      endpoint: expect.stringContaining("/votes"),
    })
  );
};

describe("fetchWaveDropsFeedV2", () => {
  it("refetches a Wave page that returns from before a profile block change", async () => {
    commonApiFetchMock.mockReset();
    const source = createDrop(1);
    commonApiFetchMock
      .mockImplementationOnce(() => {
        publishProfileBlockChange();
        return Promise.resolve({
          wave,
          drops: [{ ...source, content: "Pre-block data" }],
        });
      })
      .mockResolvedValueOnce({
        wave,
        drops: [{ ...source, content: "Current data" }],
      });

    const result = await fetchWaveDropsFeedV2({
      waveId: wave.id,
      limit: 30,
      serialNoLimit: source.serial_no,
      searchStrategy: ApiDropSearchStrategy.Both,
    });

    const firstRequest = commonApiFetchMock.mock.calls[0]?.[0];
    expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
    expect(commonApiFetchMock).toHaveBeenLastCalledWith(firstRequest);
    expect(result.drops[0]?.parts[0]?.content).toBe("Current data");
  });

  it("preserves known entry references and treats malformed references as unknown", async () => {
    const entry = { competition_id: "competition-1", entry_id: "entry-1" };
    const drop = createDrop(1);
    commonApiFetchMock.mockResolvedValueOnce({
      wave: { ...wave, has_competition: true },
      drops: [
        { ...drop, competition_entry: entry },
        { ...drop, competition_entry: null },
        drop,
        { ...drop, competition_entry: { entry_id: "incomplete" } },
      ],
    });

    const result = await fetchWaveDropsFeedV2({ waveId: wave.id, limit: 4 });
    expect(result.drops[0]).toMatchObject({ competition_entry: entry });
    expect(result.drops[1]).toMatchObject({ competition_entry: null });
    expect(result.drops[2]).not.toHaveProperty("competition_entry");
    expect(result.drops[3]).not.toHaveProperty("competition_entry");
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([true, false])(
    "preserves optional collaborator credits in feed and leaderboard drops (present: %s)",
    async (hasCredits) => {
      const collaborators = [
        {
          id: "credit-id",
          handle: "collaborator",
          display: "Collaborator",
          pfp: null,
        },
      ];
      const source: ApiDropV2 = {
        ...createDrop(1),
        updated_at: 1000,
        author: {
          ...identity,
          badges: {
            artist_of_main_stage_submissions: 0,
            artist_of_memes: 0,
          },
        },
        context_profile_context: {
          boosted: false,
          bookmarked: false,
          subscribed: false,
        },
        ...(hasCredits ? { collaborators } : {}),
      };
      commonApiFetchMock.mockResolvedValueOnce({ wave, drops: [source] });

      const result = await fetchWaveDropsFeedV2({
        waveId: "wave-1",
        limit: 20,
      });
      const leaderboardDrop = mapLeaderboardDropV2({
        drop: source,
        wave: waveMin,
      });

      expect(result.drops[0]?.collaborators).toEqual(
        hasCredits ? collaborators : []
      );
      expect(leaderboardDrop.collaborators).toEqual(
        hasCredits ? collaborators : []
      );
    }
  );

  it("uses ApiDropV2 as part one without fetching the part endpoint", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [{ ...createDrop(1), submission_artist: "" }],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.drops[0]).toHaveProperty("submission_artist", "");
    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expect(commonApiFetchMock).not.toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: expect.stringContaining("/parts/1"),
      })
    );
    expect(result.drops[0]?.parts).toEqual([
      expect.objectContaining({
        part_id: 1,
        content: "Part 1",
      }),
    ]);
  });

  it("loads full competition drops only from the lazy author endpoint", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      data: [
        {
          ...createDrop(1),
          drop_type: ApiDropMainType.Participatory,
          submission_context: {
            voting: {
              is_open: false,
            },
          },
        },
      ],
      page: 1,
      next: false,
    });

    const result = await fetchWaveCompetitionDropsV2({
      wave: { id: "wave-1", name: "Cool Comp" } as ApiWaveMin,
      authorId: "author-1",
      dropType: ApiDropType.Participatory,
      page: 1,
      pageSize: 50,
    });

    expect(commonApiFetchMock).toHaveBeenCalledWith({
      endpoint: "v2/waves/wave-1/competition-drops",
      params: {
        author_id: "author-1",
        drop_type: ApiDropType.Participatory,
        page: "1",
        page_size: "50",
      },
      signal: undefined,
    });
    expect(result).toEqual(
      expect.objectContaining({
        data: [expect.objectContaining({ id: "drop-1", voting_open: false })],
        page: 1,
        next: false,
      })
    );
  });

  it("preserves V2 author badges and wave participation without fabricating legacy artwork ids", async () => {
    const badges = {
      artist_of_main_stage_submissions: 1,
      artist_of_memes: 1,
      profile_wave_id: "profile-wave-1",
      profile_wave_name: "Profile Wave",
      profile_wave_pfp: "https://example.com/wave.png",
    };
    const waveParticipation = {
      is_participant: true,
      is_winner: true,
    };

    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [
        {
          ...createDrop(1),
          author: {
            ...identity,
            badges,
            wave_participation: waveParticipation,
          },
        },
      ],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.drops[0]?.author).toEqual(
      expect.objectContaining({
        active_main_stage_submission_ids: [],
        artist_of_prevote_cards: [],
        badges,
        is_wave_creator: true,
        profile_wave_id: "profile-wave-1",
        winner_main_stage_drop_ids: [],
        wave_participation: waveParticipation,
      })
    );
  });

  it("maps V2 priority metadata into hydrated legacy drops", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [
        {
          ...createDrop(1),
          priority_metadata: priorityMetadata,
        },
      ],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expect(result.drops[0]?.metadata).toEqual(priorityMetadata);
  });

  it("preserves V2 poll data on hydrated legacy drops", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [
        {
          ...createDrop(1),
          poll,
        },
      ],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.drops[0]?.poll).toEqual(poll);
  });

  it("carries chain ids onto hydrated drops and their reply targets", async () => {
    const chainId = `0x${"a".repeat(64)}`;
    const parentChainId = `0x${"b".repeat(64)}`;
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [
        {
          ...createDrop(1),
          chain_id: chainId,
          reply_to_drop: {
            id: "parent-1",
            chain_id: parentChainId,
            serial_no: 42,
            content: "parent text",
            author: { handle: "parent-author" },
          },
        },
      ],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.drops[0]?.chain_id).toBe(chainId);
    expect(result.drops[0]?.reply_to?.drop?.chain_id).toBe(parentChainId);
  });

  it("gives drops from a server without chain ids a null chain id", async () => {
    const { chain_id: _omitted, ...dropWithoutChainId } = createDrop(1);
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [
        {
          ...dropWithoutChainId,
          reply_to_drop: {
            id: "parent-1",
            serial_no: 42,
            content: "parent text",
            author: { handle: "parent-author" },
          },
        },
      ],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.drops[0]?.chain_id).toBeNull();
    expect(result.drops[0]?.reply_to?.drop?.chain_id).toBeNull();
  });

  it("preserves a reply author without a profile picture", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [
        {
          ...createDrop(1),
          reply_to_drop: {
            id: "parent-1",
            serial_no: 42,
            content: "parent text",
            author: { handle: "parent-author" },
            moderation: {
              status: ApiDropModerationStatus.Visible,
              can_view: true,
            },
          },
        },
      ],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.drops[0]?.reply_to?.drop).toMatchObject({
      id: "parent-1",
      serial_no: 42,
      author: { handle: "parent-author", pfp: null },
      parts: [{ part_id: 1, content: "parent text" }],
      moderation: { status: ApiDropModerationStatus.Visible, can_view: true },
    });
  });

  it("carries collapsed-thread reply counts onto hydrated drops", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [{ ...createDrop(1), replies_count: 3 }, createDrop(2)],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.drops[0]).toMatchObject({ replies_count: 3 });
    expect(result.drops[1]).not.toHaveProperty("replies_count");
  });

  it("preserves no-negative vote waves on feed and drop results", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave: {
        ...wave,
        forbid_negative_votes: true,
      },
      drops: [createDrop(1)],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.wave.forbid_negative_votes).toBe(true);
    expect(result.drops[0]?.wave.forbid_negative_votes).toBe(true);
  });

  it("does not fetch full metadata or top raters for list drops", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [createEnrichableDrop()],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expectNoListEnrichmentCalls();
    expect(result.drops[0]?.metadata).toEqual(priorityMetadata);
    expect(result.drops[0]?.top_raters).toEqual([]);
    expect(result.drops[0]?.raters_count).toBe(7);
    expect(result.drops[0]).toEqual(
      expect.objectContaining({
        rating: 10,
        realtime_rating: 14,
        rating_prediction: 12,
      })
    );
  });

  it("preserves the over-threshold timestamp on hydrated legacy drops", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [
        createEnrichableDrop({
          submission_context: {
            ...createEnrichableDrop().submission_context,
            over_threshold_since_ms: 123_456,
          },
        } as Partial<ApiDropV2>),
      ],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(result.drops[0]).toEqual(
      expect.objectContaining({
        over_threshold_since_ms: 123_456,
      })
    );
  });

  it("leaves missing over-threshold timestamps unset on hydrated drops", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [createEnrichableDrop()],
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(
      (result.drops[0] as { readonly over_threshold_since_ms?: number })
        ?.over_threshold_since_ms
    ).toBeUndefined();
  });

  it("preserves missing winner-history availability during leaderboard hydration", () => {
    const original = createEnrichableDrop();
    const voting = {
      ...original.submission_context.voting,
      voters_count: 0,
      voters_count_available: false,
    };
    const mapped = mapLeaderboardDropV2({
      drop: {
        ...original,
        submission_context: { ...original.submission_context, voting },
      } as unknown as ApiDropV2,
      wave: waveMin,
    });
    expect(mapped).toMatchObject({
      raters_count: 0,
      voters_count_available: false,
      rating: 10,
    });
  });

  it("carries a leaderboard drop's chain id, and null when it is missing", () => {
    const chainId = `0x${"c".repeat(64)}`;
    const { chain_id: _omitted, ...dropWithoutChainId } = createDrop(1);

    const withChainId = mapLeaderboardDropV2({
      drop: { ...createDrop(1), chain_id: chainId } as unknown as ApiDropV2,
      wave: waveMin,
    });
    const withoutChainId = mapLeaderboardDropV2({
      drop: dropWithoutChainId as unknown as ApiDropV2,
      wave: waveMin,
    });

    expect(withChainId.chain_id).toBe(chainId);
    expect(withoutChainId.chain_id).toBeNull();
  });

  it("keeps a leaderboard drop's real part count while loading only its first part", () => {
    const drop = mapLeaderboardDropV2({
      drop: { ...createDrop(1), parts_count: 3 } as unknown as ApiDropV2,
      wave: waveMin,
    });
    expect(drop.parts).toHaveLength(1);
    expect(drop.parts_count).toBe(3);
  });

  it("maps V2 priority metadata into leaderboard legacy drops", () => {
    const priorityMetadata = [
      {
        data_key: "additional_media",
        data_value: JSON.stringify({
          preview_image: "ipfs://leaderboard-preview-image",
        }),
      },
    ];

    const drop = mapLeaderboardDropV2({
      drop: {
        ...createDrop(1),
        priority_metadata: priorityMetadata,
      } as unknown as ApiDropV2,
      wave: {
        id: "wave-1",
        name: "Wave 1",
        picture: null,
        voting_credit_type: "TDH",
      } as unknown as ApiWaveMin,
    });

    expect(drop.metadata).toEqual(priorityMetadata);
  });

  it("preserves V2 poll data on leaderboard legacy drops", () => {
    const drop = mapLeaderboardDropV2({
      drop: {
        ...createDrop(1),
        poll,
      } as unknown as ApiDropV2,
      wave: {
        id: "wave-1",
        name: "Wave 1",
        picture: null,
        voting_credit_type: "TDH",
      } as unknown as ApiWaveMin,
    });

    expect(drop.poll).toEqual(poll);
  });

  it("preserves global and viewer moderation state on mapped drops", () => {
    const moderation = {
      status: ApiDropModerationStatus.AiQuarantined,
      can_view: false,
    };
    const viewerContext = {
      author_blocked: true,
      drop_hidden: false,
    };

    const drop = mapLeaderboardDropV2({
      drop: {
        ...createDrop(1),
        moderation,
        viewer_context: viewerContext,
      } as unknown as ApiDropV2,
      wave: waveMin,
    });

    expect(drop.moderation).toEqual(moderation);
    expect(drop.viewer_context).toEqual(viewerContext);
  });

  it("preserves the over-threshold timestamp on leaderboard drops", () => {
    const drop = mapLeaderboardDropV2({
      drop: createEnrichableDrop({
        submission_context: {
          ...createEnrichableDrop().submission_context,
          over_threshold_since_ms: 123_456,
        },
      }) as unknown as ApiDropV2,
      wave: {
        id: "wave-1",
        name: "Wave 1",
        picture: null,
        voting_credit_type: "TDH",
      } as unknown as ApiWaveMin,
    });

    expect(drop).toEqual(
      expect.objectContaining({
        over_threshold_since_ms: 123_456,
      })
    );
  });

  it("preserves a Main Stage Meme card ID in the V2 submission context", () => {
    const drop = mapLeaderboardDropV2({
      drop: createEnrichableDrop({
        submission_context: {
          ...createEnrichableDrop().submission_context,
          status: ApiSubmissionDropStatus.Winner,
          meme_card_id: 521,
        },
      }) as unknown as ApiDropV2,
      wave: {
        id: "wave-1",
        name: "Wave 1",
        picture: null,
        voting_credit_type: "TDH",
      } as unknown as ApiWaveMin,
    });

    expect(drop.submission_context).toEqual(
      expect.objectContaining({ meme_card_id: 521 })
    );
  });

  it("maps V2 submission voting totals into leaderboard legacy vote fields", () => {
    const drop = mapLeaderboardDropV2({
      drop: createEnrichableDrop() as unknown as ApiDropV2,
      wave: {
        id: "wave-1",
        name: "Wave 1",
        picture: null,
        voting_credit_type: "TDH",
      } as unknown as ApiWaveMin,
    });

    expect(drop).toEqual(
      expect.objectContaining({
        rating: 10,
        realtime_rating: 14,
        rating_prediction: 12,
      })
    );
  });

  it("fetches only additional parts for multi-part drops", async () => {
    commonApiFetchMock
      .mockResolvedValueOnce({
        wave,
        drops: [createDrop(2)],
      })
      .mockResolvedValueOnce({
        part_no: 2,
        content: "Part 2",
        media: [],
        attachments: [],
        quoted_drop: null,
      });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
    expect(commonApiFetchMock).not.toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: expect.stringContaining("/parts/1"),
      })
    );
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/drops/drop-1/parts/2",
      })
    );
    expect(result.drops[0]?.parts.map((part) => part.content)).toEqual([
      "Part 1",
      "Part 2",
    ]);
  });

  it("forwards the same server headers to the feed and every nested hydration request", async () => {
    const safeServerHeaders = { "x-safe-server-context": "present" };
    const fullMetadata = [{ data_key: "artist", data_value: "Alice" }];
    commonApiFetchMock.mockImplementation(async ({ endpoint }) => {
      if (endpoint === "v2/waves/wave-1/drops") {
        return {
          wave,
          drops: [createEnrichableDrop({ parts_count: 2 })],
        } as never;
      }
      if (endpoint === "v2/drops/drop-1/parts/2") {
        return {
          part_no: 2,
          content: "Part 2",
          media: [],
          attachments: [],
          quoted_drop: null,
        } as never;
      }
      if (endpoint === "v2/drops/drop-1/metadata") {
        return fullMetadata as never;
      }
      if (endpoint === "v2/drops/drop-1/votes") {
        return {
          data: [{ voter: identity, vote: 5 }],
          count: 1,
          page: 1,
          next: false,
        } as never;
      }
      throw new Error(`Unexpected test endpoint: ${endpoint}`);
    });

    const result = await fetchWaveDropsFeedV2({
      waveId: "wave-1",
      limit: 20,
      headers: safeServerHeaders,
      includeFullMetadata: true,
      includeTopRaters: true,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(4);
    expect(
      commonApiFetchMock.mock.calls.map(([request]) => request.endpoint)
    ).toEqual(
      expect.arrayContaining([
        "v2/waves/wave-1/drops",
        "v2/drops/drop-1/parts/2",
        "v2/drops/drop-1/metadata",
        "v2/drops/drop-1/votes",
      ])
    );
    for (const [request] of commonApiFetchMock.mock.calls) {
      expect(request.headers).toEqual(safeServerHeaders);
    }
    expect(result.drops[0]).toEqual(
      expect.objectContaining({
        metadata: [...priorityMetadata, ...fullMetadata],
        top_raters: [expect.objectContaining({ rating: 5 })],
      })
    );
    expect(JSON.stringify(result)).not.toContain("x-safe-server-context");
    expect(JSON.stringify(result)).not.toContain("present");
  });

  it("rethrows abort errors from additional part fetches", async () => {
    const abortError = new DOMException("Aborted", "AbortError");
    commonApiFetchMock
      .mockResolvedValueOnce({
        wave,
        drops: [createDrop(2)],
      })
      .mockRejectedValueOnce(abortError);

    await expect(
      fetchWaveDropsFeedV2({
        waveId: "wave-1",
        limit: 20,
      })
    ).rejects.toBe(abortError);
  });
});

describe("fetchDropRepliesV2", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not fetch full metadata or top raters for reply lists", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      data: [createEnrichableDrop()],
      count: 1,
      page: 1,
      next: false,
    });

    const result = await fetchDropRepliesV2({
      parentDropId: "parent-drop",
      page: 1,
      pageSize: 20,
      wave: waveMin,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/drops",
      })
    );
    expectNoListEnrichmentCalls();
    expect(result.drops[0]?.metadata).toEqual(priorityMetadata);
    expect(result.drops[0]?.top_raters).toEqual([]);
  });
});

describe("fetchDropReplyWindowV2", () => {
  const signal = new AbortController().signal;
  const makeReply = (serialNo: number) => ({
    ...createDrop(1),
    id: `reply-${serialNo}`,
    serial_no: serialNo,
  });

  it("keeps an older linked reply and exposes cursors in both directions", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [50, 41, 40, 25, 13, 2].map(makeReply),
    });

    const result = await fetchDropReplyWindowV2({
      parentDropId: "parent-drop",
      serialNo: 40,
      strategy: ApiDropSearchStrategy.Both,
      limit: 2,
      signal,
    });

    expect(result.drops.map((reply) => reply.serial_no)).toEqual([40, 25]);
    expect(result.older).toBe(25);
    expect(result.newer).toBe(40);
    expect(commonApiFetchMock).toHaveBeenLastCalledWith({
      endpoint: "v2/drops/parent-drop/replies",
      params: {
        limit: "3",
        serial_no_limit: "40",
        search_strategy: "FIND_BOTH",
      },
      signal,
    });
  });

  it("keeps the closest newer replies when there are more to load", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drops: [60, 51, 50].map(makeReply),
    });

    const result = await fetchDropReplyWindowV2({
      parentDropId: "parent-drop",
      serialNo: 40,
      strategy: ApiDropSearchStrategy.Newer,
      limit: 2,
      signal,
    });

    expect(result.drops.map((reply) => reply.serial_no)).toEqual([51, 50]);
    expect(result.newer).toBe(51);
    expect(result.older).toBe(50);
  });
  it.each([ApiDropSearchStrategy.Older, ApiDropSearchStrategy.Newer])(
    "stops pagination in the requested direction when %s repeats its boundary",
    async (strategy) => {
      commonApiFetchMock.mockResolvedValueOnce({
        wave,
        drops: [40, 40, 40].map(makeReply),
      });

      const result = await fetchDropReplyWindowV2({
        parentDropId: "parent-drop",
        serialNo: 40,
        strategy,
        limit: 2,
        signal,
      });

      expect(result.drops).toEqual([]);
      expect(result.newer).toBeNull();
      expect(result.older).toBe(
        strategy === ApiDropSearchStrategy.Newer ? 41 : null
      );
    }
  );
});

describe("fetchBoostedDropsV2", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not fetch full metadata or top raters for boosted drop lists", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      data: [createEnrichableDrop()],
      count: 1,
      page: 1,
      next: false,
    });

    const result = await fetchBoostedDropsV2({
      waveId: "wave-1",
      wave: waveMin,
      limit: 10,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/boosted-drops",
      })
    );
    expectNoListEnrichmentCalls();
    expect(result[0]?.metadata).toEqual(priorityMetadata);
    expect(result[0]?.top_raters).toEqual([]);
  });
});

describe("fetchGlobalBoostedDropsV2", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("fetches global boosted drops through v2 with the minimum boosts filter", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      data: [createEnrichableDrop({ wave })],
      count: 1,
      page: 1,
      next: false,
    });

    const result = await fetchGlobalBoostedDropsV2({
      limit: 50,
      countOnlyBoostsAfter: 123,
      minBoosts: 3,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/boosted-drops",
        params: expect.objectContaining({
          sort: "boosts",
          sort_direction: "DESC",
          page_size: "50",
          count_only_boosts_after: "123",
          min_boosts: "3",
        }),
      })
    );
    expectNoListEnrichmentCalls();
    expect(result[0]?.wave).toEqual(
      expect.objectContaining({
        id: "wave-1",
        name: "Wave 1",
      })
    );
  });
});

describe("fetchDropV2ById", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps metadata failures visible to strict detail consumers but preserves the default fallback", async () => {
    const error = new Error("Metadata unavailable");
    commonApiFetchMock.mockRejectedValueOnce(error);
    await expect(
      fetchDropMetadataByIdV2({
        dropId: "drop-1",
        priorityMetadata,
        throwOnError: true,
      })
    ).rejects.toBe(error);
    commonApiFetchMock.mockRejectedValueOnce(error);
    await expect(
      fetchDropMetadataByIdV2({ dropId: "drop-1", priorityMetadata })
    ).resolves.toEqual(priorityMetadata);
  });

  it("fetches drop metadata by id without fetching the drop detail", async () => {
    const fullMetadata = [{ data_key: "artist", data_value: "Alice" }];
    commonApiFetchMock.mockResolvedValueOnce(fullMetadata);

    const result = await fetchDropMetadataByIdV2({
      dropId: "drop-1",
      priorityMetadata,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/drops/drop-1/metadata",
      })
    );
    expect(commonApiFetchMock).not.toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/drops/drop-1",
      })
    );
    expect(result).toEqual([...priorityMetadata, ...fullMetadata]);
  });

  it("keeps by-id drop hydration lean by default", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      wave,
      drop: createEnrichableDrop(),
    });

    const result = await fetchDropV2ById("drop-1");

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/drops/drop-1",
      })
    );
    expectNoListEnrichmentCalls();
    expect(result.metadata).toEqual(priorityMetadata);
    expect(result.top_raters).toEqual([]);
  });

  it("allows explicit full metadata hydration while top raters are skipped", async () => {
    const fullMetadata = [{ data_key: "artist", data_value: "Alice" }];
    commonApiFetchMock
      .mockResolvedValueOnce({
        wave,
        drop: createEnrichableDrop(),
      })
      .mockResolvedValueOnce(fullMetadata);

    const result = await fetchDropV2ById("drop-1", undefined, {
      includeFullMetadata: true,
      includeTopRaters: false,
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/drops/drop-1",
      })
    );
    expect(commonApiFetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/drops/drop-1/metadata",
      })
    );
    expect(commonApiFetchMock).not.toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: expect.stringContaining("/votes"),
      })
    );
    expect(result.metadata).toEqual([...priorityMetadata, ...fullMetadata]);
    expect(result.top_raters).toEqual([]);
  });
});

describe("drop poll helpers", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("votes through the V2 poll endpoint with a JSON options array", async () => {
    commonApiPostMock.mockResolvedValueOnce({
      ...createDrop(1),
      poll: {
        ...poll,
        voted: [1],
      },
    });

    const result = await voteDropPollV2({
      drop: {
        id: "drop-1",
        wave: waveMin,
      } as unknown as ApiDrop,
      options: [1],
    });

    expect(commonApiPostMock).toHaveBeenCalledWith({
      endpoint: "v2/drops/drop-1/poll/vote",
      body: {
        options: [1],
      },
    });
    expect(result.poll?.voted).toEqual([1]);
  });

  it("fetches V2 poll option voters with pagination params", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      data: [],
      count: 0,
      page: 2,
      next: false,
    });

    await fetchDropPollOptionVotersV2({
      dropId: "drop 1",
      optionNo: 2,
      page: 2,
      pageSize: 20,
    });

    expect(commonApiFetchMock).toHaveBeenCalledWith({
      endpoint: "v2/drops/drop%201/poll/2/voters",
      params: {
        page: "2",
        page_size: "20",
      },
      signal: undefined,
    });
  });
});

describe("fetchDropsV2ByIds", () => {
  beforeEach(() => {
    commonApiFetchMock.mockReset();
  });

  it("fetches multiple drops through the v2 drops ids filter", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      data: [
        { ...createDrop(1), id: "drop-1", wave },
        { ...createDrop(1), id: "drop-2", wave },
      ],
      page: 1,
      next: false,
    });

    const result = await fetchDropsV2ByIds({
      dropIds: ["drop-1", "drop-2"],
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expect(commonApiFetchMock).toHaveBeenCalledWith({
      endpoint: "v2/drops",
      params: {
        ids: "drop-1,drop-2",
        page_size: "2",
      },
      signal: undefined,
    });
    expect(result.map((drop) => drop.id)).toEqual(["drop-1", "drop-2"]);
    expect(result[0]?.wave).toEqual(
      expect.objectContaining({
        id: "wave-1",
        name: "Wave 1",
      })
    );
  });

  it("retries a transient batch failure once with the same cancellation signal", async () => {
    const { signal } = new AbortController();
    const drop = createDrop(1);
    commonApiFetchMock
      .mockRejectedValueOnce(
        Object.assign(new Error("Unavailable"), { status: 503 })
      )
      .mockResolvedValueOnce({ data: [{ ...drop, wave }] });

    const result = await fetchWaveReactionBatch([drop.id], signal);

    expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
    expect(commonApiFetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ signal, errorMode: "structured" })
    );
    expect(result[0]?.reactions).toEqual([]);
  });

  it("does not retry a cancelled batch", async () => {
    const controller = new AbortController();
    const error = Object.assign(new Error("Unavailable"), { status: 503 });
    commonApiFetchMock.mockImplementationOnce(() => {
      controller.abort();
      return Promise.reject(error);
    });

    await expect(
      fetchWaveReactionBatch(["drop-1"], controller.signal)
    ).rejects.toBe(error);
    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps ids-filter hydration lean by default", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      data: [createEnrichableDrop({ wave })],
      page: 1,
      next: false,
    });

    const result = await fetchDropsV2ByIds({
      dropIds: ["drop-1"],
    });

    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    expectNoListEnrichmentCalls();
    expect(result[0]?.metadata).toEqual(priorityMetadata);
    expect(result[0]?.top_raters).toEqual([]);
  });

  it("omits malformed ids-filter drops without embedded wave data", async () => {
    commonApiFetchMock.mockResolvedValueOnce({
      data: [createDrop(1)],
      page: 1,
      next: false,
    });

    const result = await fetchDropsV2ByIds({
      dropIds: ["drop-1"],
    });

    expect(result).toEqual([]);
  });
});

it("preserves an empty original artist on managed leaderboard submissions", () => {
  const mapped = mapLeaderboardDropV2({
    drop: {
      ...createEnrichableDrop(),
      submission_artist: "",
    } as unknown as ApiDropV2,
    wave: waveMin,
  });
  expect(mapped).toHaveProperty("submission_artist", "");
});

describe("fetchGlobalDropsSearchV2", () => {
  it("forwards continuation cursors and preserves wave and DM navigation context", async () => {
    commonApiFetchMock.mockReset();
    commonApiFetchMock.mockResolvedValue({
      data: [{ ...createDrop(1), wave: { ...wave, is_dm_wave: true } }],
      page: 2,
      next: true,
      cursor: "next-cursor",
    });
    const result = await fetchGlobalDropsSearchV2({
      term: "hello",
      authorId: "author-id",
      page: 2,
      size: 50,
      cursor: "previous-cursor",
    });
    expect(commonApiFetchMock).toHaveBeenCalledWith({
      endpoint: "v2/drops/search",
      params: {
        term: "hello",
        author_id: "author-id",
        page: "2",
        size: "50",
        cursor: "previous-cursor",
      },
      signal: undefined,
    });
    expect(result.cursor).toBe("next-cursor");
    expect(result.data[0]?.wave).toEqual(
      expect.objectContaining({ id: "wave-1", is_dm_wave: true })
    );
  });
});
