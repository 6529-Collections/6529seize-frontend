"use client";

import ReactionDetailsDialog from "@/components/reactions/ReactionDetailsDialog";
import { useEmoji } from "@/contexts/EmojiContext";
import type { ApiDropReaction } from "@/generated/models/ApiDropReaction";
import Image from "next/image";
import { getReactionCount } from "./reaction-utils";

interface WaveDropReactionsDetailDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly reactions: ApiDropReaction[];
  readonly initialReaction?: string | undefined;
  readonly isLoading?: boolean | undefined;
}

export default function WaveDropReactionsDetailDialog({
  reactions,
  ...dialogProps
}: WaveDropReactionsDetailDialogProps) {
  const { emojiMap, findNativeEmoji } = useEmoji();

  const renderEmoji = (reaction: string) => {
    const emojiId = reaction.replaceAll(":", "");
    const custom = emojiMap
      .flatMap((cat) => cat.emojis)
      .find((e) => e.id === emojiId);

    const customSrc = custom?.skins[0]?.src;
    if (customSrc) {
      return (
        <div className="tw-relative tw-size-5">
          <Image
            src={customSrc}
            alt={emojiId}
            fill
            sizes="20px"
            unoptimized
            className="tw-object-contain"
          />
        </div>
      );
    }

    const native = findNativeEmoji(emojiId);
    if (native) {
      return (
        <span className="tw-flex tw-items-center tw-justify-center tw-text-lg">
          {native.skins[0]?.native}
        </span>
      );
    }

    return <span className="tw-sr-only">{emojiId}</span>;
  };

  return (
    <ReactionDetailsDialog
      {...dialogProps}
      renderEmoji={renderEmoji}
      reactions={reactions.map((reaction) => ({
        ...reaction,
        count: getReactionCount(reaction),
      }))}
    />
  );
}
