"use client";

import type { SupportedLocale } from "@/i18n/locales";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/wave-drop-controls";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import clsx from "clsx";
import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { ReactionParticipant } from "./ReactionChip";

interface ReactionDetailsEntry {
  readonly reaction: string;
  readonly count: number;
  readonly profiles: readonly ReactionParticipant[];
}

interface ReactionDetailsDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly reactions: readonly ReactionDetailsEntry[];
  readonly initialReaction?: string | undefined;
  readonly renderEmoji: (reaction: string) => ReactNode;
  readonly isLoading?: boolean | undefined;
}

export default function ReactionDetailsDialog({
  isOpen,
  onClose,
  ...contentProps
}: ReactionDetailsDialogProps) {
  const locale = useBrowserLocale();
  return (
    <MobileWrapperDialog
      title={t(locale, "waves.dropControls.dropReactions.reactionsTitle")}
      isOpen={isOpen}
      onClose={onClose}
    >
      <ReactionDetailsContent
        key={contentProps.initialReaction}
        {...contentProps}
      />
    </MobileWrapperDialog>
  );
}

function ReactionDetailsContent({
  reactions,
  initialReaction,
  renderEmoji,
  isLoading = false,
}: Omit<ReactionDetailsDialogProps, "isOpen" | "onClose">) {
  const locale = useBrowserLocale();
  const [selection, setSelection] = useState(initialReaction);
  const selected =
    reactions.find(({ reaction }) => reaction === selection) ?? reactions[0];

  return (
    <div lang={locale} className="tw-flex tw-h-[50vh] tw-max-h-[400px]">
      <ReactionsSidebar
        reactions={reactions}
        selectedReaction={selected?.reaction ?? ""}
        onSelectReaction={setSelection}
        renderEmoji={renderEmoji}
      />
      <ProfilesList
        locale={locale}
        profiles={selected?.profiles ?? []}
        isLoading={isLoading}
      />
    </div>
  );
}

function ReactionsSidebar({
  reactions,
  selectedReaction,
  onSelectReaction,
  renderEmoji,
}: {
  readonly reactions: readonly ReactionDetailsEntry[];
  readonly selectedReaction: string;
  readonly onSelectReaction: (reaction: string) => void;
  readonly renderEmoji: (reaction: string) => ReactNode;
}) {
  return (
    <div className="tw-w-32 tw-flex-shrink-0 tw-overflow-y-auto tw-border-b-0 tw-border-l-0 tw-border-r tw-border-t-0 tw-border-solid tw-border-iron-700 tw-px-2 tw-py-2">
      <div className="tw-flex tw-flex-col tw-gap-y-1">
        {reactions.map((reaction) => (
          <ReactionButton
            key={reaction.reaction}
            count={reaction.count}
            emoji={renderEmoji(reaction.reaction)}
            isSelected={reaction.reaction === selectedReaction}
            onClick={() => onSelectReaction(reaction.reaction)}
          />
        ))}
      </div>
    </div>
  );
}

function ReactionButton({
  count,
  emoji,
  isSelected,
  onClick,
}: {
  readonly count: number;
  readonly emoji: ReactNode;
  readonly isSelected: boolean;
  readonly onClick: () => void;
}) {
  const locale = useBrowserLocale();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isSelected}
      className={clsx(
        "tw-flex tw-cursor-pointer tw-items-center tw-justify-between tw-gap-x-2 tw-rounded-lg tw-border-0 tw-px-2 tw-py-1.5 tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none",
        isSelected
          ? "tw-bg-primary-500/20 tw-text-iron-50 tw-underline tw-underline-offset-2"
          : "tw-bg-transparent tw-text-iron-300 hover:tw-bg-iron-800"
      )}
    >
      <div className="tw-flex tw-size-6 tw-items-center tw-justify-center">
        {emoji}
      </div>
      <span className="tw-[overflow-wrap:anywhere] tw-min-w-0 tw-text-sm tw-font-medium">
        {formatInteger(locale, count)}
      </span>
    </button>
  );
}

function ProfilesList({
  locale,
  profiles,
  isLoading,
}: {
  readonly locale: SupportedLocale;
  readonly profiles: readonly ReactionParticipant[];
  readonly isLoading: boolean;
}) {
  if (isLoading && profiles.length === 0) {
    return (
      <output className="tw-[overflow-wrap:anywhere] tw-min-w-0 tw-flex-1 tw-overflow-y-auto tw-px-4 tw-py-3 tw-text-sm tw-text-iron-400">
        {t(locale, "waves.dropControls.dropReactions.loadingReactionsStatus")}
      </output>
    );
  }

  return (
    <div className="tw-flex-1 tw-overflow-y-auto tw-px-4 tw-py-2">
      <div className="tw-flex tw-flex-col tw-gap-y-2">
        {profiles.map((profile) => (
          <ProfileItem key={profile.id} profile={profile} />
        ))}
      </div>
    </div>
  );
}

function ProfileItem({ profile }: { readonly profile: ReactionParticipant }) {
  const displayName = profile.name ?? profile.handle ?? profile.id;
  const profileLink = profile.handle ? `/${profile.handle}` : null;

  const content = (
    <div className="tw-flex tw-items-center tw-gap-x-3 tw-py-1">
      <div className="tw-size-8 tw-flex-shrink-0 tw-overflow-hidden tw-rounded-full tw-bg-iron-800">
        {profile.pfp ? (
          <Image
            src={getScaledImageUri(profile.pfp, ImageScale.W_AUTO_H_50)}
            alt={displayName}
            width={32}
            height={32}
            unoptimized
            className="tw-h-full tw-w-full tw-object-cover"
          />
        ) : (
          <div className="tw-h-full tw-w-full tw-bg-iron-700" />
        )}
      </div>
      <div className="tw-flex tw-min-w-0 tw-flex-col">
        <span className="tw-truncate tw-text-sm tw-font-medium tw-text-iron-50">
          {displayName}
        </span>
        {profile.handle && (
          <span className="tw-truncate tw-text-xs tw-text-iron-400">
            {profile.handle}
          </span>
        )}
      </div>
    </div>
  );

  if (profileLink) {
    return (
      <Link
        href={profileLink}
        prefetch={false}
        className="tw--mx-2 tw-rounded-lg tw-px-2 tw-no-underline tw-transition-colors hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none"
      >
        {content}
      </Link>
    );
  }

  return <div className="tw--mx-2 tw-px-2">{content}</div>;
}
