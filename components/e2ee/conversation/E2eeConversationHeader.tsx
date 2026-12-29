"use client";

import {
  ArrowLeftIcon,
  InformationCircleIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { useContext, useId } from "react";
import clsx from "clsx";
import {
  DesktopMessagesContext,
  MESSAGE_HEADER_ACTION,
} from "@/components/messages/DesktopMessagesContext";
import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import { getEncryptedMessagesRoute } from "@/helpers/navigation.helpers";
import { runPhoneChevronBackTransition } from "@/helpers/waves/wave-navigation-transition";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";
import type { E2eeConversation } from "@/lib/e2ee/types";
import {
  getConversationTitle,
  getDmPeer,
  isUnpairedDm,
  tCount,
} from "../e2eeFormat";
import { E2eeAvatar, E2eeAvatarStack } from "../ui/E2eeAvatar";
import { E2eeBadge } from "../ui/E2eeBadge";
import {
  E2EE_PHONE_HEADER_ACTION_CLASS,
  E2eePhoneHeader,
} from "../ui/E2eePhoneHeader";
import { E2eeProfileLink } from "../ui/E2eeProfileLink";

const ICON_BUTTON =
  "tw-flex tw-size-9 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-bg-white/[0.05] tw-text-iron-200 tw-transition-colors hover:tw-border-white/10 hover:tw-bg-white/[0.08] hover:tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 aria-expanded:tw-bg-white/10";

interface E2eeConversationHeaderProps {
  readonly conversation: E2eeConversation;
  readonly phone: boolean;
  readonly selfProfileId: string | null;
  readonly searchOpen: boolean;
  readonly searchPanelId: string;
  readonly onToggleSearch: () => void;
  readonly onOpenInfo: () => void;
  /** The conversation list this chat returns to. */
  readonly backHref?: string | undefined;
  readonly onBack: () => void;
}

export function E2eeConversationHeader({
  conversation,
  phone,
  selfProfileId,
  searchOpen,
  searchPanelId,
  onToggleSearch,
  onOpenInfo,
  backHref = getEncryptedMessagesRoute(),
  onBack,
}: E2eeConversationHeaderProps) {
  const locale = useBrowserLocale();
  const descriptionId = useId();
  const title = getConversationTitle(locale, conversation, selfProfileId);
  const peer = getDmPeer(conversation, selfProfileId);
  const unpaired = isUnpairedDm(conversation, selfProfileId);
  const others = conversation.members
    .filter((member) => member.profileId !== selfProfileId)
    .map((member) => ({
      key: member.profileId,
      pfp: member.pfp,
      name: member.handle ?? title,
    }));

  const backLabel = t(locale, "e2ee.conversation.backToMessages");
  const showPeerAvatar =
    peer !== null || (conversation.kind === "dm" && !unpaired);
  const avatar = showPeerAvatar ? (
    <E2eeAvatar
      pfp={peer?.pfp ?? null}
      name={peer?.handle ?? title}
      size="md"
    />
  ) : (
    <E2eeAvatarStack people={others} max={3} size="sm" />
  );
  const members =
    conversation.kind === "group" || unpaired ? (
      <span className="tw-text-xs tw-text-iron-400">
        {tCount(
          locale,
          {
            one: "e2ee.conversation.members.one",
            other: "e2ee.conversation.members.other",
          },
          conversation.members.length
        )}
      </span>
    ) : null;
  const desktop = useContext(DesktopMessagesContext);
  const iconButton = desktop ? MESSAGE_HEADER_ACTION : ICON_BUTTON;
  const actions = (
    <>
      <button
        type="button"
        onClick={onToggleSearch}
        aria-expanded={searchOpen}
        aria-controls={searchOpen ? searchPanelId : undefined}
        aria-label={t(locale, "e2ee.conversation.search.open")}
        title={t(locale, "e2ee.conversation.search.open")}
        className={phone ? E2EE_PHONE_HEADER_ACTION_CLASS : iconButton}
      >
        <MagnifyingGlassIcon
          aria-hidden="true"
          className={phone || desktop ? "tw-size-5" : "tw-size-4"}
        />
      </button>
      <button
        type="button"
        onClick={onOpenInfo}
        aria-haspopup="dialog"
        aria-label={t(locale, "e2ee.conversation.info")}
        title={t(locale, "e2ee.conversation.info")}
        className={phone ? E2EE_PHONE_HEADER_ACTION_CLASS : iconButton}
      >
        <InformationCircleIcon aria-hidden="true" className="tw-size-5" />
      </button>
    </>
  );

  if (phone) {
    return (
      <E2eePhoneHeader
        backHref={backHref}
        backLabel={backLabel}
        onBack={onBack}
        actions={actions}
      >
        <h1 className="tw-m-0 tw-text-base tw-font-semibold tw-leading-tight tw-text-iron-50">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={title}
            aria-describedby={descriptionId}
            onClick={onOpenInfo}
            className="tw-flex tw-min-h-10 tw-w-full tw-min-w-0 tw-items-center tw-gap-2 tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-base tw-font-semibold tw-leading-tight tw-text-inherit focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
          >
            {avatar}
            <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col">
              <span className="tw-truncate">{title}</span>
              <span
                id={descriptionId}
                className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-2"
              >
                <E2eeBadge
                  variant="encrypted-label"
                  label={t(locale, "e2ee.badge.encryptedShort")}
                />
                {members}
              </span>
            </span>
          </button>
        </h1>
      </E2eePhoneHeader>
    );
  }

  return (
    <div
      className={clsx(
        "tw-flex tw-flex-shrink-0 tw-items-center tw-gap-3 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-3 sm:tw-px-4",
        desktop ? "tw-h-[74px] tw-bg-black" : "tw-bg-iron-950 tw-py-2.5"
      )}
    >
      {!desktop && (
        <Link
          replace
          scroll={false}
          href={backHref}
          onNavigate={(event) => {
            event.preventDefault();
            if (window.matchMedia(PHONE_WAVES_LAYOUT_QUERY).matches) {
              runPhoneChevronBackTransition(backHref, onBack);
            } else {
              onBack();
            }
          }}
          aria-label={backLabel}
          className="tw-flex tw-size-9 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-text-iron-300 tw-no-underline hover:tw-bg-iron-900 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
        >
          <ArrowLeftIcon aria-hidden="true" className="tw-size-5" />
        </Link>
      )}
      {showPeerAvatar ? (
        <E2eeProfileLink
          member={peer}
          avatar
          className="tw-inline-flex tw-flex-shrink-0"
        >
          {avatar}
        </E2eeProfileLink>
      ) : (
        avatar
      )}
      <div className="tw-min-w-0 tw-flex-1">
        <h1
          className={clsx(
            "tw-m-0 tw-truncate tw-text-base tw-font-semibold tw-text-iron-50",
            desktop ? "tw-leading-6" : "lg:tw-text-lg"
          )}
        >
          <E2eeProfileLink member={peer}>{title}</E2eeProfileLink>
        </h1>
        <div className="tw-mt-0.5 tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1">
          <E2eeBadge
            variant={desktop ? "encrypted-label" : "encrypted"}
            label={t(locale, "e2ee.badge.encrypted")}
            shortLabel={t(locale, "e2ee.badge.encryptedShort")}
          />
          {members}
        </div>
      </div>
      {actions}
    </div>
  );
}
