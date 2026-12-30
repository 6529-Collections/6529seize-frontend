"use client";

import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropPoll } from "@/generated/models/ApiDropPoll";
import { ApiDropModerationStatus } from "@/generated/models/ApiDropModerationStatus";
import type { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiReplyToDropResponse } from "@/generated/models/ApiReplyToDropResponse";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getIndividuallyCollapsedThread } from "@/helpers/waves/collapsed-replies.helpers";
import { getOptimisticDropId } from "@/helpers/waves/drop.helpers";
import type { ApiWaveMinWithChatLinkSettings } from "@/helpers/waves/wave.helpers";
import { getBannerColorValue } from "@/helpers/profile-banner.helpers";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import { ActiveDropAction } from "@/types/dropInteractionTypes";
import { getWaveReplyEligibility } from "@/helpers/waves/wave-chat-replies.helpers";
import { pickValidatorSince } from "@/helpers/validator-badge.helpers";

const getOptimisticPoll = (
  dropRequest: ApiCreateDropRequest
): ApiDropPoll | undefined => {
  if (!dropRequest.poll) {
    return undefined;
  }

  const rawOptions = (dropRequest.poll as { readonly options?: unknown })
    .options;
  const options = Array.isArray(rawOptions)
    ? rawOptions.filter(
        (option): option is string => typeof option === "string"
      )
    : [];

  return {
    id: `${getOptimisticDropId()}-poll`,
    options: options.map((option, index) => ({
      option_no: index + 1,
      option_string: option,
      votes: 0,
    })),
    voted: [],
    multichoice: dropRequest.poll.multichoice,
    anonymous: dropRequest.poll.anonymous ?? false,
    only_droppers_can_respond:
      dropRequest.poll.only_droppers_can_respond ?? false,
    closing_time: dropRequest.poll.closing_time,
    is_open: dropRequest.poll.closing_time > Date.now(),
  };
};

export const getOptimisticDrop = (
  dropRequest: ApiCreateDropRequest,
  connectedProfile: ApiIdentity | null,
  wave: ApiWave,
  activeDrop: ActiveDropState | null,
  dropType: ApiDropType
): ApiDrop | null => {
  if (!connectedProfile?.id || !connectedProfile.handle) {
    return null;
  }

  const getReplyTo = (): ApiReplyToDropResponse | undefined => {
    if (activeDrop?.action === ActiveDropAction.REPLY) {
      return {
        drop_id: activeDrop.drop.id,
        drop_part_id: activeDrop.partId,
        is_deleted: false,
        drop: activeDrop.drop,
      };
    }
    return undefined;
  };

  const replyTo = getReplyTo();
  const replyToObj = replyTo ? { reply_to: replyTo } : {};
  const collapsedReplyThread =
    activeDrop?.action === ActiveDropAction.REPLY
      ? getIndividuallyCollapsedThread(activeDrop.drop)
      : undefined;
  const poll = getOptimisticPoll(dropRequest);

  return {
    id: getOptimisticDropId(),
    chain_id: null,
    // The server copy echoes it, which settles this pending send exactly.
    ...(dropRequest.client_drop_id
      ? { client_drop_id: dropRequest.client_drop_id }
      : {}),
    serial_no: Date.now(),
    ...replyToObj,
    ...(collapsedReplyThread
      ? { collapsed_reply_thread: collapsedReplyThread }
      : {}),
    wave: {
      id: wave.id,
      chain_id: wave.chain_id ?? null,
      name: wave.name,
      pinned: wave.pinned,
      picture: wave.picture ?? "",
      description_drop_id: wave.description_drop.id,
      last_drop_time: wave.last_drop_time,
      authenticated_user_eligible_to_participate:
        wave.participation.authenticated_user_eligible,
      authenticated_user_eligible_to_vote:
        wave.voting.authenticated_user_eligible,
      authenticated_user_eligible_to_chat:
        wave.chat.authenticated_user_eligible,
      authenticated_user_eligible_to_reply: getWaveReplyEligibility(wave.chat),
      authenticated_user_can_delete_replies:
        wave.chat.replies?.authenticated_user_can_delete ?? false,
      voting_credit_type: wave.voting.credit_type,
      voting_credit_scope: wave.voting.credit_scope,
      voting_period_start: wave.voting.period?.min ?? null,
      voting_period_end: wave.voting.period?.max ?? null,
      visibility_group_id: null,
      participation_group_id: null,
      chat_group_id: null,
      voting_group_id: null,
      admin_group_id: null,
      admin_drop_deletion_enabled: false,
      authenticated_user_admin: false,
      forbid_negative_votes: wave.voting.forbid_negative_votes,
      submission_type: wave.participation.submission_strategy?.type ?? null,
      identity_wave: wave.identity_wave,
      voting_credit_nfts: wave.voting.credit_nfts,
      links_disabled: wave.chat.links_disabled,
      wave_author_handle: wave.author.handle ?? null,
    } as ApiWaveMinWithChatLinkSettings,
    author: {
      id: connectedProfile.id,
      chain_id: connectedProfile.chain_id ?? null,
      handle: connectedProfile.handle,
      active_main_stage_submission_ids:
        connectedProfile.active_main_stage_submission_ids,
      winner_main_stage_drop_ids: connectedProfile.winner_main_stage_drop_ids,
      pfp: connectedProfile.pfp,
      banner1_color: getBannerColorValue(connectedProfile.banner1),
      banner2_color: getBannerColorValue(connectedProfile.banner2),
      cic: connectedProfile.cic,
      rep: connectedProfile.rep,
      tdh: connectedProfile.tdh,
      tdh_rate: connectedProfile.tdh_rate,
      xtdh: connectedProfile.xtdh,
      xtdh_rate: connectedProfile.xtdh_rate,
      level: connectedProfile.level,
      subscribed_actions: [],
      archived: false,
      primary_address: connectedProfile.primary_wallet,
      profile_wave_id: connectedProfile.profile_wave_id,
      is_wave_creator: connectedProfile.is_wave_creator,
      artist_of_prevote_cards: connectedProfile.artist_of_prevote_cards,
      ...pickValidatorSince(connectedProfile),
      classification: connectedProfile.classification,
      sub_classification: connectedProfile.sub_classification,
    },
    created_at: Date.now(),
    updated_at: null,
    title: dropRequest.title ?? null,
    parts: dropRequest.parts.map((part, i) => ({
      part_id: i + 1,
      content: part.content ?? null,
      media: part.media,
      attachments: [],
      quoted_drop: part.quoted_drop
        ? {
            ...part.quoted_drop,
            is_deleted: false,
          }
        : null,
      replies_count: 0,
      quotes_count: 0,
    })),
    parts_count: dropRequest.parts.length,
    referenced_nfts: dropRequest.referenced_nfts ?? [],
    mentioned_users: dropRequest.mentioned_users,
    mentioned_waves: dropRequest.mentioned_waves ?? [],
    metadata: dropRequest.metadata,
    rating: 0,
    top_raters: [],
    raters_count: 0,
    context_profile_context: null,
    subscribed_actions: [],
    drop_type: dropType,
    rank: null,
    realtime_rating: 0,
    is_signed: false,
    rating_prediction: 0,
    reactions: [],
    boosts: 0,
    is_additional_action_promised:
      dropRequest.is_additional_action_promised ?? false,
    hide_link_preview: false,
    mentioned_groups: dropRequest.mentioned_groups ?? [],
    moderation: {
      status: ApiDropModerationStatus.Visible,
      can_view: true,
    },
    viewer_context: {
      author_blocked: false,
      drop_hidden: false,
    },
    ...(poll ? { poll } : {}),
  };
};
