import { withStaysOnSite } from "@/lib/waves-move/scope";
import { ApiVotingCreditReleaseReason } from "@/generated/models/ApiVotingCreditReleaseReason";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropV2 } from "@/generated/models/ApiDropV2";
import { ApiIdentitySubscriptionTargetAction } from "@/generated/models/ApiIdentitySubscriptionTargetAction";
import type { ApiNotificationAdditionalContextV2 } from "@/generated/models/ApiNotificationAdditionalContextV2";
import { ApiNotificationCause } from "@/generated/models/ApiNotificationCause";
import type { ApiNotificationDropReactedReactor } from "@/generated/models/ApiNotificationDropReactedReactor";
import type { ApiNotificationV2 } from "@/generated/models/ApiNotificationV2";
import type { ApiNotificationsResponseV2 } from "@/generated/models/ApiNotificationsResponseV2";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { ApiSubscriptionCoverageStatus } from "@/generated/models/ApiSubscriptionCoverageStatus";
import type { ApiWaveMin } from "@/generated/models/ApiWaveMin";
import type { ApiWaveOverview } from "@/generated/models/ApiWaveOverview";
import { commonApiFetch } from "@/services/api/common-api";
import {
  mapApiWaveOverviewToApiWaveMin,
  mapIdentityOverviewToProfileMin,
} from "@/services/api/drop-v2-mappers";
import { mapLeaderboardDropV2 } from "@/services/api/wave-drops-v2-api";
import {
  DROP_POLL_VOTED_NOTIFICATION_CAUSE,
  type INotificationVotingCreditsReturned,
  type INotificationDropPollVoted,
  type INotificationDropReacted,
  type INotificationEncryptedMessage,
  type INotificationSubscriptionCoverage,
  type NotificationCause,
  type NotificationPollVoteOption,
  type TypedNotification,
  type TypedNotificationsResponse,
} from "@/types/feed.types";

type NotificationWaveMin = ApiWaveMin & {
  readonly is_direct_message?: boolean;
};

const knownNotificationCauses = new Set<string>([
  ...Object.values(ApiNotificationCause),
  DROP_POLL_VOTED_NOTIFICATION_CAUSE,
]);

type FetchNotificationsV2Params = {
  readonly limit: string;
  readonly cause?: NotificationCause[] | null | undefined;
  readonly causeExclude?: NotificationCause[] | null | undefined;
  readonly pageParam?: number | null | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly headers?: Record<string, string> | undefined;
};

const toStringValue = (value: string | number | undefined): string =>
  value === undefined ? "" : String(value);

const getPollOptionsValue = (
  context: ApiNotificationAdditionalContextV2
): unknown => (context as { readonly poll_options?: unknown }).poll_options;

const isNotificationPollVoteOption = (
  value: unknown
): value is NotificationPollVoteOption => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const option = value as {
    readonly option_no?: unknown;
    readonly option_string?: unknown;
  };

  return (
    typeof option.option_no === "number" &&
    typeof option.option_string === "string"
  );
};

const mapWaveOverviewToNotificationWaveMin = (
  wave: ApiWaveOverview
): NotificationWaveMin =>
  // Keeps the API's word on whether the wave stays on 6529.io, when sent.
  withStaysOnSite(
    {
      ...mapApiWaveOverviewToApiWaveMin(wave),
      is_direct_message: wave.is_dm_wave,
    },
    wave
  );

const mapWaveOverviewToNotificationRelatedWave = (
  wave: ApiWaveOverview
): ApiWaveOverview & NotificationWaveMin => ({
  ...wave,
  ...mapWaveOverviewToNotificationWaveMin(wave),
});

const mapDropV2ToApiDrop = ({
  drop,
  wave,
}: {
  readonly drop: ApiDropV2;
  readonly wave: NotificationWaveMin;
}): ApiDrop => ({
  ...mapLeaderboardDropV2({ drop, wave }),
  wave,
});

const mapRelatedDrops = (notification: ApiNotificationV2): ApiDrop[] => {
  if (!notification.related_wave) {
    return [];
  }

  const wave = mapWaveOverviewToNotificationWaveMin(notification.related_wave);

  return notification.related_drops.map((drop) =>
    mapDropV2ToApiDrop({ drop, wave })
  );
};

const emptyProfile = ({
  id,
  handle,
  pfp,
  subscribedActions = [],
}: {
  readonly id: string;
  readonly handle: string | null;
  readonly pfp: string | null;
  readonly subscribedActions?: ApiProfileMin["subscribed_actions"];
}): ApiProfileMin => ({
  id,
  chain_id: null,
  handle,
  pfp,
  banner1_color: null,
  banner2_color: null,
  cic: 0,
  rep: 0,
  tdh: 0,
  tdh_rate: 0,
  xtdh: 0,
  xtdh_rate: 0,
  level: 0,
  classification: ApiProfileClassification.Pseudonym,
  sub_classification: null,
  primary_address: "",
  subscribed_actions: subscribedActions,
  archived: false,
  active_main_stage_submission_ids: [],
  winner_main_stage_drop_ids: [],
  artist_of_prevote_cards: [],
  profile_wave_id: null,
  is_wave_creator: false,
});

const getReactorSubscribedActions = (
  subscribed: boolean | undefined,
  fallback: ApiProfileMin["subscribed_actions"] = []
): ApiProfileMin["subscribed_actions"] => {
  if (subscribed === undefined) {
    return fallback;
  }

  return subscribed ? [ApiIdentitySubscriptionTargetAction.WaveCreated] : [];
};

const mapReactorToProfileMin = (
  reactor: ApiNotificationDropReactedReactor,
  fallbackIndex: number,
  fallbackProfile: ApiProfileMin
): ApiProfileMin => {
  const trimmedHandle = reactor.handle?.trim();
  const handle =
    trimmedHandle === undefined || trimmedHandle === "" ? null : trimmedHandle;

  if (
    fallbackProfile.handle?.toLowerCase() === handle?.toLowerCase() &&
    handle !== null
  ) {
    return {
      ...fallbackProfile,
      pfp: reactor.pfp ?? fallbackProfile.pfp,
      subscribed_actions: getReactorSubscribedActions(
        reactor.subscribed,
        fallbackProfile.subscribed_actions
      ),
    };
  }

  return emptyProfile({
    id: handle ?? `reactor-${fallbackIndex}`,
    handle,
    pfp: reactor.pfp ?? null,
    subscribedActions: getReactorSubscribedActions(reactor.subscribed),
  });
};

const mapBaseNotification = (
  notification: ApiNotificationV2,
  relatedIdentity: NonNullable<ApiNotificationV2["related_identity"]>
) => ({
  id: notification.id,
  cause: notification.cause,
  created_at: notification.created_at,
  read_at: notification.read_at,
  related_identity: mapIdentityOverviewToProfileMin(relatedIdentity),
});

const SUBSCRIPTION_COVERAGE_NOTIFICATION_STATUSES =
  new Set<ApiSubscriptionCoverageStatus>([
    ApiSubscriptionCoverageStatus.EarlyWarning,
    ApiSubscriptionCoverageStatus.RunningLow,
    ApiSubscriptionCoverageStatus.ActionRequired,
  ]);

const mapSubscriptionCoverageNotification = (
  notification: ApiNotificationV2
): INotificationSubscriptionCoverage[] => {
  const context = notification.additional_context;
  if (
    !context.profile_handle ||
    !context.consolidation_key ||
    context.status === undefined ||
    !SUBSCRIPTION_COVERAGE_NOTIFICATION_STATUSES.has(context.status) ||
    typeof context.mint_capacity !== "number" ||
    typeof context.allocated_mints !== "number" ||
    typeof context.fully_funded_drops !== "number"
  ) {
    console.error(
      `Invalid SUBSCRIPTION_COVERAGE notification context for notification ${notification.id}`
    );
    return [];
  }

  return [
    {
      id: notification.id,
      cause: ApiNotificationCause.SubscriptionCoverage,
      created_at: notification.created_at,
      read_at: notification.read_at,
      additional_context: {
        profile_handle: context.profile_handle,
        status: context.status,
        consolidation_key: context.consolidation_key,
        mint_capacity: context.mint_capacity,
        allocated_mints: context.allocated_mints,
        fully_funded_drops: context.fully_funded_drops,
        funded_through: context.funded_through ?? null,
        next_unfunded: context.next_unfunded ?? null,
        minimum_top_up_eth: context.minimum_top_up_eth ?? null,
        top_up_deadline: context.top_up_deadline ?? null,
      },
    },
  ];
};

const mapDropReactedNotification = (
  notification: ApiNotificationV2,
  relatedDrops: ApiDrop[],
  relatedIdentity: NonNullable<ApiNotificationV2["related_identity"]>
): INotificationDropReacted[] => {
  const reaction = notification.additional_context.reaction ?? "";
  const reactors = notification.additional_context.reactors ?? [];
  const base = {
    ...mapBaseNotification(notification, relatedIdentity),
    cause: ApiNotificationCause.DropReacted,
    related_drops: relatedDrops,
    additional_context: {
      reaction,
    },
  } satisfies INotificationDropReacted;

  if (!reactors.length) {
    return [base];
  }

  return reactors.map((reactor, index) => ({
    ...base,
    related_identity: mapReactorToProfileMin(
      reactor,
      index,
      base.related_identity
    ),
  }));
};

const mapPollVoteOptions = (
  context: ApiNotificationAdditionalContextV2
): NotificationPollVoteOption[] => {
  const options = getPollOptionsValue(context);

  if (!Array.isArray(options)) {
    return [];
  }

  return options.filter(isNotificationPollVoteOption);
};

const handleUnknownNotificationCause = (
  notification: ApiNotificationV2
): TypedNotification[] => {
  const cause = String(notification.cause);
  const knownCauses = [...knownNotificationCauses].join(", ");
  console.error(
    `Unsupported notification cause "${cause}". Known ApiNotificationCause values: ${knownCauses}`
  );
  return [];
};

const mapVotingCreditsReturnedNotification = (
  notification: ApiNotificationV2
): INotificationVotingCreditsReturned[] => {
  const rawContext: unknown = notification.additional_context;
  if (
    rawContext === null ||
    typeof rawContext !== "object" ||
    Array.isArray(rawContext)
  )
    return [];
  const context = rawContext as ApiNotificationAdditionalContextV2;
  if (
    !context.event_id ||
    !context.wave_id ||
    !context.competition_id ||
    !context.competition_title ||
    !context.entry_id ||
    !context.drop_id ||
    !context.submission_title ||
    !context.credit_type ||
    !isCreditReleaseReason(context.reason) ||
    typeof context.amount !== "number" ||
    !Number.isSafeInteger(context.amount) ||
    context.amount <= 0 ||
    typeof context.released_at !== "number" ||
    !Number.isSafeInteger(context.released_at)
  )
    return [];
  return [
    {
      id: notification.id,
      cause: ApiNotificationCause.VotingCreditsReturned,
      created_at: notification.created_at,
      read_at: notification.read_at,
      ...(notification.related_wave
        ? { related_wave: notification.related_wave }
        : {}),
      additional_context: {
        event_id: context.event_id,
        reason: context.reason,
        wave_id: context.wave_id,
        competition_id: context.competition_id,
        competition_title: context.competition_title,
        entry_id: context.entry_id,
        drop_id: context.drop_id,
        submission_title: context.submission_title,
        credit_type: context.credit_type,
        amount: context.amount,
        released_at: context.released_at,
      },
    },
  ];
};

const mapCompetitionLifecycleNotification = (
  notification: ApiNotificationV2
): TypedNotification[] => {
  const context = notification.additional_context;
  if (
    !context.wave_id ||
    !context.competition_id ||
    !context.event_id ||
    !context.event_type ||
    !context.competition_title
  )
    return [];
  return [
    {
      id: notification.id,
      created_at: notification.created_at,
      read_at: notification.read_at,
      cause: ApiNotificationCause.CompetitionLifecycle,
      additional_context: {
        wave_id: context.wave_id,
        competition_id: context.competition_id,
        competition_title: context.competition_title,
        event_id: context.event_id,
        event_type: context.event_type,
        ...(context.entry_id ? { entry_id: context.entry_id } : {}),
      },
    },
  ];
};

const mapDropVoteContext = (context: ApiNotificationAdditionalContextV2) => ({
  vote: context.vote ?? 0,
  ...(typeof context.vote_change === "number"
    ? { vote_change: context.vote_change }
    : {}),
  ...(typeof context.total_vote === "number"
    ? { total_vote: context.total_vote }
    : {}),
});

const mapMemeCollaborationNotification = (
  notification: ApiNotificationV2
): TypedNotification[] => {
  const context = notification.additional_context;
  if (
    !context.wave_id ||
    !context.drop_id ||
    !context.invitation_id ||
    !context.event_type
  )
    return [];
  return [
    {
      id: notification.id,
      created_at: notification.created_at,
      read_at: notification.read_at,
      cause: ApiNotificationCause.MemeCollaboration,
      related_identity: notification.related_identity
        ? mapIdentityOverviewToProfileMin(notification.related_identity)
        : null,
      additional_context: {
        event_type: context.event_type,
        wave_id: context.wave_id,
        drop_id: context.drop_id,
        invitation_id: context.invitation_id,
        ...(typeof context.actor_id === "string"
          ? { actor_id: context.actor_id }
          : {}),
        ...(typeof context.artwork_name === "string"
          ? { artwork_name: context.artwork_name }
          : {}),
      },
    },
  ];
};

const mapEncryptedMessageNotification = (
  notification: ApiNotificationV2
): INotificationEncryptedMessage => {
  const { encrypted_group, encrypted_message_seq } =
    notification.additional_context;
  return {
    id: notification.id,
    cause: ApiNotificationCause.E2EeMessage,
    created_at: notification.created_at,
    read_at: notification.read_at,
    related_identity: notification.related_identity
      ? mapIdentityOverviewToProfileMin(notification.related_identity)
      : null,
    additional_context: {
      ...(encrypted_group === undefined ? {} : { encrypted_group }),
      ...(encrypted_message_seq === undefined ? {} : { encrypted_message_seq }),
    },
  };
};

const mapArtistArtworkNotification = (
  base: ReturnType<typeof mapBaseNotification>,
  relatedDrops: ApiDrop[],
  context: ApiNotificationAdditionalContextV2
): TypedNotification[] => {
  if (
    !relatedDrops[0] ||
    !context.artist_id ||
    !context.wave_id ||
    !context.drop_id ||
    !context.competition_id ||
    !context.entry_id ||
    !context.competition_title ||
    typeof context.submitted_at !== "number"
  )
    return [];
  return [
    {
      ...base,
      cause: ApiNotificationCause.ArtistArtworkSubmitted,
      related_drops: relatedDrops,
      additional_context: {
        artist_id: context.artist_id,
        wave_id: context.wave_id,
        drop_id: context.drop_id,
        competition_id: context.competition_id,
        entry_id: context.entry_id,
        competition_title: context.competition_title,
        artwork_title: context.artwork_title ?? null,
        submitted_at: context.submitted_at,
      },
    },
  ];
};

const mapNotificationV2 = (
  notification: ApiNotificationV2
): TypedNotification[] => {
  if (notification.cause === ApiNotificationCause.E2EeMessage) {
    return [mapEncryptedMessageNotification(notification)];
  }
  if (notification.cause === ApiNotificationCause.VotingCreditsReturned) {
    return mapVotingCreditsReturnedNotification(notification);
  }
  if (notification.cause === ApiNotificationCause.MemeCollaboration) {
    return mapMemeCollaborationNotification(notification);
  }
  if (notification.cause === ApiNotificationCause.SubscriptionCoverage) {
    return mapSubscriptionCoverageNotification(notification);
  }
  if (notification.cause === ApiNotificationCause.CompetitionLifecycle) {
    return mapCompetitionLifecycleNotification(notification);
  }
  if (!notification.related_identity) {
    console.error(
      `Notification ${notification.id} is missing its related identity`
    );
    return [];
  }

  const base = mapBaseNotification(notification, notification.related_identity);
  const relatedDrops = mapRelatedDrops(notification);
  const context: ApiNotificationAdditionalContextV2 =
    notification.additional_context;
  const cause = notification.cause as NotificationCause;

  switch (cause) {
    case ApiNotificationCause.ArtistArtworkSubmitted:
      return mapArtistArtworkNotification(base, relatedDrops, context);
    case ApiNotificationCause.IdentitySubscribed:
      return [
        {
          ...base,
          cause: ApiNotificationCause.IdentitySubscribed,
        },
      ];
    case ApiNotificationCause.IdentityRep:
      return [
        {
          ...base,
          cause: ApiNotificationCause.IdentityRep,
          additional_context: {
            amount: context.amount ?? 0,
            ...(typeof context.rater_rating === "number"
              ? { rater_rating: context.rater_rating }
              : {}),
            total: context.total ?? 0,
            category: context.category ?? "",
          },
        },
      ];
    case ApiNotificationCause.IdentityNic:
      return [
        {
          ...base,
          cause: ApiNotificationCause.IdentityNic,
          additional_context: {
            amount: context.amount ?? 0,
            ...(typeof context.rater_rating === "number"
              ? { rater_rating: context.rater_rating }
              : {}),
            total: context.total ?? 0,
          },
        },
      ];
    case ApiNotificationCause.IdentityMentioned:
      return [
        {
          ...base,
          cause: ApiNotificationCause.IdentityMentioned,
          related_drops: relatedDrops,
        },
      ];
    case ApiNotificationCause.DropVoted:
      return [
        {
          ...base,
          cause: ApiNotificationCause.DropVoted,
          related_drops: relatedDrops,
          additional_context: mapDropVoteContext(context),
        },
      ];
    case DROP_POLL_VOTED_NOTIFICATION_CAUSE:
      return [
        {
          ...base,
          cause: DROP_POLL_VOTED_NOTIFICATION_CAUSE,
          related_drops: relatedDrops,
          additional_context: {
            poll_options: mapPollVoteOptions(context),
          },
        } satisfies INotificationDropPollVoted,
      ];
    case ApiNotificationCause.DropReacted:
      return mapDropReactedNotification(
        notification,
        relatedDrops,
        notification.related_identity
      );
    case ApiNotificationCause.DropBoosted:
      return [
        {
          ...base,
          cause: ApiNotificationCause.DropBoosted,
          related_drops: relatedDrops,
          additional_context: { ...context },
        },
      ];
    case ApiNotificationCause.DropQuoted:
      return [
        {
          ...base,
          cause: ApiNotificationCause.DropQuoted,
          related_drops: relatedDrops,
          additional_context: {
            quote_drop_id: context.quote_drop_id ?? "",
            quote_drop_part: toStringValue(context.quote_drop_part),
            quoted_drop_id: context.quoted_drop_id ?? "",
            quoted_drop_part: toStringValue(context.quoted_drop_part),
          },
        },
      ];
    case ApiNotificationCause.DropReplied:
      return [
        {
          ...base,
          cause: ApiNotificationCause.DropReplied,
          related_drops: relatedDrops,
          additional_context: {
            reply_drop_id: context.reply_drop_id ?? "",
            replied_drop_id: context.replied_drop_id ?? "",
            replied_drop_part: toStringValue(context.replied_drop_part),
          },
        },
      ];
    case ApiNotificationCause.WaveCreated:
      return [
        {
          ...base,
          cause: ApiNotificationCause.WaveCreated,
          ...(notification.related_wave
            ? {
                related_wave: mapWaveOverviewToNotificationRelatedWave(
                  notification.related_wave
                ),
              }
            : {}),
          additional_context: {
            wave_id:
              notification.related_wave?.id ??
              notification.additional_context.wave_id ??
              "",
          },
        },
      ];
    case ApiNotificationCause.AllDrops:
      return [
        {
          ...base,
          cause: ApiNotificationCause.AllDrops,
          related_drops: relatedDrops,
          additional_context: {
            ...(typeof context.vote === "number" ? { vote: context.vote } : {}),
          },
        },
      ];
    case ApiNotificationCause.PriorityAlert:
      return [
        {
          ...base,
          cause: ApiNotificationCause.PriorityAlert,
          related_drops: relatedDrops,
          additional_context: { ...context },
        },
      ];
    default:
      return handleUnknownNotificationCause(notification);
  }
};

const mapNotificationsV2Response = (
  response: ApiNotificationsResponseV2
): TypedNotificationsResponse => ({
  unread_count: response.unread_count,
  notifications: response.notifications.flatMap(mapNotificationV2),
  nextPageParam: response.notifications.at(-1)?.id ?? null,
});

const buildNotificationsV2Params = ({
  limit,
  cause,
  causeExclude,
  pageParam,
}: Pick<
  FetchNotificationsV2Params,
  "limit" | "cause" | "causeExclude" | "pageParam"
>): Record<string, string> => {
  const params: Record<string, string> = { limit };
  params["include_competitions"] = "true";

  if (pageParam !== null && pageParam !== undefined) {
    params["id_less_than"] = String(pageParam);
  }

  if (cause !== null && cause !== undefined && cause.length > 0) {
    params["cause"] = cause.join(",");
  }
  if (
    causeExclude !== null &&
    causeExclude !== undefined &&
    causeExclude.length > 0
  ) {
    params["cause_exclude"] = causeExclude.join(",");
  }

  return params;
};

const CREDIT_RELEASE_REASONS = new Set<string>(
  Object.values(ApiVotingCreditReleaseReason)
);

const isCreditReleaseReason = (
  value: unknown
): value is `${ApiVotingCreditReleaseReason}` =>
  typeof value === "string" && CREDIT_RELEASE_REASONS.has(value);

export const fetchNotificationsV2 = async ({
  limit,
  cause,
  causeExclude,
  pageParam,
  signal,
  headers,
}: FetchNotificationsV2Params): Promise<TypedNotificationsResponse> => {
  const response = await commonApiFetch<ApiNotificationsResponseV2>({
    endpoint: "v2/notifications",
    params: buildNotificationsV2Params({
      limit,
      cause,
      causeExclude,
      pageParam,
    }),
    signal,
    headers,
    cache: "no-store",
    errorMode: "structured",
  });

  return mapNotificationsV2Response(response);
};
