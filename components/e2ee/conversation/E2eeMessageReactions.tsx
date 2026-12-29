"use client";

import ReactionChip from "@/components/reactions/ReactionChip";
import { buildTooltipId } from "@/helpers/tooltip.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { formatInteger, formatList } from "@/i18n/format";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";
import type { E2eeConversation, E2eeMessage } from "@/lib/e2ee/types";
import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { findMember, getMemberName } from "../e2eeFormat";
import { E2eeEmojiText } from "./E2eeEmojiText";

const ReactionDetailsDialog = dynamic(
  () => import("@/components/reactions/ReactionDetailsDialog"),
  { ssr: false }
);

const renderEmoji = (reaction: string) => <E2eeEmojiText text={reaction} />;

export default function E2eeMessageReactions({
  message,
  conversation,
  selfProfileId,
  canAct,
  onReact,
}: {
  readonly message: E2eeMessage;
  readonly conversation: E2eeConversation;
  readonly selfProfileId: string | null;
  readonly canAct: boolean;
  readonly onReact: (reaction: string, on: boolean) => void;
}) {
  const locale = useBrowserLocale();
  const isTouchDevice = useIsTouchDevice();
  const listId = useId();
  const [detailReaction, setDetailReaction] = useState<string | null>(null);
  const reactions = Object.entries(message.reactions)
    .filter(([, profileIds]) => profileIds.length > 0)
    .map(([reaction, profileIds]) => ({
      reaction,
      count: profileIds.length,
      selected: selfProfileId !== null && profileIds.includes(selfProfileId),
      profiles: profileIds.map((id) => ({
        id,
        handle: findMember(conversation.members, id)?.handle,
        name: getMemberName(locale, conversation.members, id, selfProfileId),
      })),
    }));

  if (reactions.length === 0) return null;

  return (
    <>
      <ul
        aria-label={t(locale, "e2ee.message.reactions")}
        className="tw-m-0 tw-mt-1 tw-flex tw-list-none tw-flex-wrap tw-gap-1 tw-p-0"
      >
        {reactions.map(({ reaction, count, selected, profiles }) => (
          <li key={reaction}>
            <ReactionChip
              tooltipId={buildTooltipId("e2ee-reactions", listId, reaction)}
              isTouchDevice={isTouchDevice}
              canReact={canAct}
              inspectWhenReadOnly
              selected={selected}
              count={count}
              profiles={profiles}
              label={t(locale, "e2ee.message.reactionSummary", {
                reaction,
                count: formatInteger(locale, count),
                names: formatList(
                  locale,
                  profiles.map(({ name }) => name)
                ),
              })}
              onToggle={() => onReact(reaction, !selected)}
              onOpenDetails={() => setDetailReaction(reaction)}
              className={`tw-inline-flex tw-h-7 tw-items-center tw-gap-1 tw-rounded-full tw-border tw-border-solid tw-px-2 tw-text-xs aria-disabled:tw-cursor-default focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 ${
                selected
                  ? "tw-text-primary-200 tw-border-primary-400/60 tw-bg-primary-500/15"
                  : "tw-border-iron-700 tw-bg-iron-900 tw-text-iron-200 hover:tw-border-iron-600"
              }`}
            >
              <span aria-hidden="true">{renderEmoji(reaction)}</span>
              <span aria-hidden="true">{formatInteger(locale, count)}</span>
            </ReactionChip>
          </li>
        ))}
      </ul>
      {detailReaction !== null && (
        <ReactionDetailsDialog
          isOpen
          initialReaction={detailReaction}
          onClose={() => setDetailReaction(null)}
          reactions={reactions}
          renderEmoji={renderEmoji}
        />
      )}
    </>
  );
}
