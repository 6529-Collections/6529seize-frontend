import type { ApiArtistArtworkNotificationContext } from "@/generated/models/ApiArtistArtworkNotificationContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiNotificationCause } from "@/generated/models/ApiNotificationCause";
import type { ApiNotificationsResponse } from "@/generated/models/ApiNotificationsResponse";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import type { ApiSubscriptionCoverageNotificationRisk } from "@/generated/models/ApiSubscriptionCoverageNotificationRisk";
import type { ApiSubscriptionCoveragePoint } from "@/generated/models/ApiSubscriptionCoveragePoint";
import type { ApiSubscriptionCoverageStatus } from "@/generated/models/ApiSubscriptionCoverageStatus";
import type { ApiWaveOverview } from "@/generated/models/ApiWaveOverview";

export const DROP_POLL_VOTED_NOTIFICATION_CAUSE = "DROP_POLL_VOTED" as const;

export type NotificationCause =
  | ApiNotificationCause
  | typeof DROP_POLL_VOTED_NOTIFICATION_CAUSE;

export type NotificationPollVoteOption = {
  readonly option_no: number;
  readonly option_string: string;
};

type NotificationWaveOverview = ApiWaveOverview & {
  readonly is_direct_message?: boolean;
};

/**
 * Base notification fields shared by all notification types.
 */
type NotificationBase = {
  readonly id: number;
  readonly created_at: number;
  readonly read_at: number | null;
  readonly related_identity: ApiProfileMin;
};

type WithDrops = {
  readonly related_drops: Array<ApiDrop>;
};

export type INotificationIdentitySubscribed = NotificationBase & {
  readonly cause: ApiNotificationCause.IdentitySubscribed;
};

export type INotificationIdentityRep = NotificationBase & {
  readonly cause: ApiNotificationCause.IdentityRep;
  readonly additional_context: {
    readonly amount: number;
    readonly rater_rating?: number | undefined;
    readonly total: number;
    readonly category: string;
  };
};

export type INotificationIdentityNic = NotificationBase & {
  readonly cause: ApiNotificationCause.IdentityNic;
  readonly additional_context: {
    readonly amount: number;
    readonly rater_rating?: number | undefined;
    readonly total: number;
  };
};

export type INotificationIdentityMentioned = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.IdentityMentioned;
  };

export type INotificationDropVoted = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.DropVoted;
    readonly additional_context: {
      readonly vote: number;
      readonly vote_change?: number | undefined;
      readonly total_vote?: number | undefined;
    };
  };

export type INotificationDropPollVoted = NotificationBase &
  WithDrops & {
    readonly cause: typeof DROP_POLL_VOTED_NOTIFICATION_CAUSE;
    readonly additional_context: {
      readonly poll_options: readonly NotificationPollVoteOption[];
    };
  };

export type INotificationDropReacted = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.DropReacted;
    readonly additional_context: {
      readonly reaction: string;
    };
  };

export type INotificationDropBoosted = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.DropBoosted;
    readonly additional_context: Record<string, unknown>;
  };

export type INotificationDropQuoted = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.DropQuoted;
    readonly additional_context: {
      readonly quote_drop_id: string;
      readonly quote_drop_part: string;
      readonly quoted_drop_id: string;
      readonly quoted_drop_part: string;
    };
  };

export type INotificationDropReplied = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.DropReplied;
    readonly additional_context: {
      readonly reply_drop_id: string;
      readonly replied_drop_id: string;
      readonly replied_drop_part: string;
    };
  };

export type INotificationWaveCreated = NotificationBase & {
  readonly cause: ApiNotificationCause.WaveCreated;
  readonly related_wave?: NotificationWaveOverview;
  readonly additional_context: {
    readonly wave_id: string;
  };
};

export type INotificationAllDrops = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.AllDrops;
    readonly additional_context: {
      readonly vote?: number | undefined;
    };
  };

export type INotificationPriorityAlert = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.PriorityAlert;
    readonly additional_context: Record<string, unknown>;
  };

export type INotificationSubscriptionCoverage = {
  readonly id: number;
  readonly created_at: number;
  readonly read_at: number | null;
  readonly cause: ApiNotificationCause.SubscriptionCoverage;
  readonly additional_context: {
    readonly profile_handle: string;
    readonly status: ApiSubscriptionCoverageStatus;
    readonly consolidation_key: string;
    readonly mint_capacity: number;
    readonly allocated_mints: number;
    readonly fully_funded_drops: number;
    readonly funded_through: ApiSubscriptionCoveragePoint | null;
    readonly next_unfunded: ApiSubscriptionCoverageNotificationRisk | null;
    readonly minimum_top_up_eth: string | null;
    readonly top_up_deadline: Date | null;
  };
};

export type INotificationVotingCreditsReturned = Omit<
  NotificationBase,
  "related_identity"
> & {
  readonly cause: ApiNotificationCause.VotingCreditsReturned;
  readonly related_wave?: NotificationWaveOverview;
  readonly additional_context: {
    readonly event_id: string;
    readonly reason: "WIN" | "AUTHOR_DELETED" | "AUTHOR_EDITED";
    readonly wave_id: string;
    readonly competition_id: string;
    readonly competition_title: string;
    readonly entry_id: string;
    readonly drop_id: string;
    readonly submission_title: string;
    readonly credit_type: string;
    readonly amount: number;
    readonly released_at: number;
  };
};

export type INotificationCompetitionLifecycle = Omit<
  NotificationBase,
  "related_identity"
> & {
  readonly cause: ApiNotificationCause.CompetitionLifecycle;
  readonly additional_context: {
    readonly wave_id: string;
    readonly competition_id: string;
    readonly competition_title: string;
    readonly event_id: string;
    readonly event_type: string;
    readonly entry_id?: string;
  };
};

export type INotificationMemeCollaboration = Omit<
  NotificationBase,
  "related_identity"
> & {
  readonly cause: ApiNotificationCause.MemeCollaboration;
  readonly related_identity?: ApiProfileMin | null;
  readonly additional_context: {
    readonly actor_id?: string;
    readonly artwork_name?: string;
    readonly event_type: string;
    readonly wave_id: string;
    readonly drop_id: string;
    readonly invitation_id: string;
  };
};

export type INotificationEncryptedMessage = Omit<
  NotificationBase,
  "related_identity"
> & {
  readonly cause: ApiNotificationCause.E2EeMessage;
  readonly related_identity?: ApiProfileMin | null;
  readonly additional_context: {
    readonly encrypted_group?: string;
    readonly encrypted_message_seq?: number;
  };
};

export type INotificationArtistArtwork = NotificationBase &
  WithDrops & {
    readonly cause: ApiNotificationCause.ArtistArtworkSubmitted;
    readonly additional_context: ApiArtistArtworkNotificationContext;
  };

export type TypedNotification =
  | INotificationArtistArtwork
  | INotificationEncryptedMessage
  | INotificationVotingCreditsReturned
  | INotificationMemeCollaboration
  | INotificationCompetitionLifecycle
  | INotificationIdentitySubscribed
  | INotificationIdentityMentioned
  | INotificationIdentityRep
  | INotificationIdentityNic
  | INotificationDropVoted
  | INotificationDropPollVoted
  | INotificationDropReacted
  | INotificationDropBoosted
  | INotificationDropQuoted
  | INotificationDropReplied
  | INotificationWaveCreated
  | INotificationAllDrops
  | INotificationPriorityAlert
  | INotificationSubscriptionCoverage;

export type GroupedReactionsItem = {
  readonly type: "grouped_reactions";
  readonly notifications: readonly INotificationDropReacted[];
  readonly drop: ApiDrop;
  readonly createdAt: number;
  readonly id: number;
};

export type NotificationDisplayItem = TypedNotification | GroupedReactionsItem;

export function isGroupedReactionsItem(
  item: NotificationDisplayItem
): item is GroupedReactionsItem {
  return (
    typeof item === "object" &&
    item !== null &&
    "type" in item &&
    item.type === "grouped_reactions"
  );
}

/**
 * Fallback type for unknown/unsupported notification causes.
 * Used to render generic notifications that don't match known causes.
 */
export type INotificationGeneric = {
  readonly id: number;
  readonly cause: string;
  readonly created_at: number;
  readonly read_at: number | null;
  readonly related_identity?: ApiProfileMin;
  readonly related_drops?: Array<ApiDrop>;
  readonly additional_context?: Record<string, unknown>;
};

export interface TypedNotificationsResponse extends Omit<
  ApiNotificationsResponse,
  "notifications"
> {
  readonly notifications: TypedNotification[];
  readonly nextPageParam?: number | null;
}
