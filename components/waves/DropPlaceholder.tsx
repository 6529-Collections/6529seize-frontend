import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import Button from "@/components/utils/button/Button";
import {
  ChatRestriction,
  SubmissionRestriction,
} from "@/hooks/useDropPriviledges";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t, tRich } from "@/i18n/messages";
import Link from "next/link";
import type { ReactNode } from "react";
import PostingAccessLoadingPlaceholder from "./PostingAccessLoadingPlaceholder";

const MUTED_TEXT_CLASS = "tw-text-iron-400";
type DropPlaceholderType =
  | "chat"
  | "submission"
  | "both"
  | "profile-check"
  | "suspended";

function throwUnhandledRestriction(
  type: "chat" | "submission",
  restriction: string
): never {
  throw new Error(`Unhandled ${type} restriction: ${restriction}`);
}

interface DropPlaceholderProps {
  readonly type: DropPlaceholderType;
  readonly chatRestriction?: ChatRestriction | undefined;
  readonly submissionRestriction?: SubmissionRestriction | undefined;
  readonly profileSetupHref?: string | undefined;
  /** The user can't start drops here but can reply to existing ones. */
  readonly canReply?: boolean | undefined;
}

function WaveSignInPrompt() {
  const locale = useBrowserLocale();
  const { seizeConnect, seizeConnectOpen } = useSeizeConnectContext();

  return (
    <div className="tw-rounded-xl tw-border tw-border-iron-800/50 tw-bg-iron-900/50 tw-px-4 tw-py-4 tw-backdrop-blur tw-@container">
      <div className="tw-flex tw-flex-col tw-items-center tw-justify-center tw-gap-3 tw-text-center @lg:tw-flex-row @lg:tw-gap-5 @lg:tw-text-left">
        <Button
          variant="action"
          size="lg"
          onClick={seizeConnect}
          disabled={seizeConnectOpen}
          aria-busy={seizeConnectOpen}
          className="tw-max-w-full tw-whitespace-normal"
        >
          {t(locale, "waves.signIn.post")}
        </Button>
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
          {t(locale, "waves.signIn.newHere")}
          <span className="tw-block">
            {t(locale, "auth.signModal.noTransaction")}
          </span>
        </p>
      </div>
    </div>
  );
}

type ProfileSetupMessageKey =
  | "waves.chat.profileSetup.chat"
  | "waves.chat.profileSetup.submission"
  | "waves.chat.profileSetup.wave";

function getProfileSetupMessage(
  profileSetupHref: string | undefined,
  key: ProfileSetupMessageKey,
  locale: SupportedLocale
): ReactNode {
  const linkLabel = t(locale, "waves.chat.profileSetup.link");
  if (profileSetupHref === undefined) {
    return t(locale, key, { link: linkLabel });
  }

  return tRich(locale, key, {
    link: (
      <Link
        key="link"
        href={profileSetupHref}
        className="tw-text-primary-400 tw-no-underline tw-transition tw-duration-200 hover:tw-text-primary-300 hover:tw-no-underline focus:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-primary-400"
      >
        {linkLabel}
      </Link>
    ),
  }).map((part) =>
    typeof part === "string" ? (
      // A message's text parts are distinct, so the text is a stable key.
      <span key={`text:${part}`} className="tw-text-iron-400">
        {part}
      </span>
    ) : (
      part
    )
  );
}

function getChatMessage(
  restriction: ChatRestriction,
  profileSetupHref: string | undefined,
  locale: SupportedLocale
): ReactNode {
  switch (restriction) {
    case ChatRestriction.NOT_LOGGED_IN:
      return null;
    case ChatRestriction.NEEDS_PROFILE:
      return getProfileSetupMessage(
        profileSetupHref,
        "waves.chat.profileSetup.chat",
        locale
      );
    case ChatRestriction.PROXY_USER:
      return t(locale, "waves.chat.proxySessionPlaceholder");
    case ChatRestriction.SLOW_MODE:
      return t(locale, "waves.chat.restriction.slowMode");
    case ChatRestriction.NO_PERMISSION:
      return t(locale, "waves.chat.restriction.noChatPermission");
    case ChatRestriction.DISABLED:
      return t(locale, "waves.chat.restriction.chatDisabled");
    default:
      return throwUnhandledRestriction("chat", String(restriction));
  }
}

function getSubmissionMessage(
  restriction: SubmissionRestriction,
  profileSetupHref: string | undefined,
  locale: SupportedLocale
): ReactNode {
  switch (restriction) {
    case SubmissionRestriction.NOT_LOGGED_IN:
      return null;
    case SubmissionRestriction.NEEDS_PROFILE:
      return getProfileSetupMessage(
        profileSetupHref,
        "waves.chat.profileSetup.submission",
        locale
      );
    case SubmissionRestriction.PROXY_USER:
      return t(locale, "waves.chat.proxySessionPlaceholder");
    case SubmissionRestriction.NO_PERMISSION:
      return t(locale, "waves.chat.restriction.noSubmitPermission");
    case SubmissionRestriction.NOT_STARTED:
      return t(locale, "waves.chat.restriction.submissionsNotStarted");
    case SubmissionRestriction.ENDED:
      return t(locale, "waves.chat.restriction.submissionsEnded");
    case SubmissionRestriction.MAX_DROPS_REACHED:
      return t(locale, "waves.chat.restriction.maxDropsReached");
    case SubmissionRestriction.PAUSED_FOR_MOVE:
      return t(locale, "wavesMove.paused");
    default:
      return throwUnhandledRestriction("submission", String(restriction));
  }
}

function getPlaceholderColor({
  type,
  chatRestriction,
  submissionRestriction,
}: Pick<
  DropPlaceholderProps,
  "type" | "chatRestriction" | "submissionRestriction"
>): string {
  if (type === "suspended") return "tw-text-amber-300";
  const needsProfile =
    (type === "chat" && chatRestriction === ChatRestriction.NEEDS_PROFILE) ||
    (type === "submission" &&
      submissionRestriction === SubmissionRestriction.NEEDS_PROFILE) ||
    (type === "both" &&
      chatRestriction === ChatRestriction.NEEDS_PROFILE &&
      submissionRestriction === SubmissionRestriction.NEEDS_PROFILE);
  if (needsProfile) return "tw-text-primary-400";

  if (type !== "submission" || submissionRestriction === undefined) {
    return MUTED_TEXT_CLASS;
  }
  switch (submissionRestriction) {
    case SubmissionRestriction.NOT_STARTED:
      return "tw-text-[#FEDF89]";
    case SubmissionRestriction.ENDED:
    case SubmissionRestriction.MAX_DROPS_REACHED:
      return "tw-text-red";
    case SubmissionRestriction.NOT_LOGGED_IN:
    case SubmissionRestriction.NEEDS_PROFILE:
    case SubmissionRestriction.PROXY_USER:
    case SubmissionRestriction.NO_PERMISSION:
    case SubmissionRestriction.PAUSED_FOR_MOVE:
      return MUTED_TEXT_CLASS;
  }
}

export default function DropPlaceholder({
  type,
  chatRestriction,
  submissionRestriction,
  profileSetupHref,
  canReply = false,
}: DropPlaceholderProps) {
  const locale = useBrowserLocale();

  if (type === "profile-check") {
    return (
      <PostingAccessLoadingPlaceholder
        statusLabel={t(locale, "contentModeration.posting.checkingAccess")}
      />
    );
  }

  const needsSignIn =
    (type === "chat" && chatRestriction === ChatRestriction.NOT_LOGGED_IN) ||
    (type === "submission" &&
      submissionRestriction === SubmissionRestriction.NOT_LOGGED_IN) ||
    (type === "both" &&
      chatRestriction === ChatRestriction.NOT_LOGGED_IN &&
      submissionRestriction === SubmissionRestriction.NOT_LOGGED_IN);

  if (needsSignIn) {
    return <WaveSignInPrompt />;
  }

  const getMessage = () => {
    if (type === "suspended") {
      return (
        <span className="tw-flex tw-max-w-full tw-flex-wrap tw-items-center tw-justify-center tw-gap-x-2 tw-gap-y-0.5">
          <span className="tw-whitespace-nowrap tw-text-amber-300">
            {t(locale, "contentModeration.posting.suspended")}
          </span>
          <span className="tw-min-w-0 tw-font-normal tw-text-iron-400">
            <span>· </span>
            {t(locale, "contentModeration.posting.suspendedSupport")}
          </span>
        </span>
      );
    }

    if (
      canReply &&
      (type === "chat" || type === "both") &&
      chatRestriction === ChatRestriction.NO_PERMISSION
    ) {
      return t(locale, "waves.chat.repliesOnlyPlaceholder");
    }

    if (type === "chat" && chatRestriction !== undefined) {
      return getChatMessage(chatRestriction, profileSetupHref, locale);
    }

    if (type === "submission" && submissionRestriction !== undefined) {
      return getSubmissionMessage(
        submissionRestriction,
        profileSetupHref,
        locale
      );
    }

    if (type === "both") {
      if (
        chatRestriction === ChatRestriction.NEEDS_PROFILE &&
        submissionRestriction === SubmissionRestriction.NEEDS_PROFILE
      ) {
        return getProfileSetupMessage(
          profileSetupHref,
          "waves.chat.profileSetup.wave",
          locale
        );
      }

      if (
        chatRestriction === ChatRestriction.PROXY_USER &&
        submissionRestriction === SubmissionRestriction.PROXY_USER
      ) {
        return t(locale, "waves.chat.proxySessionPlaceholder");
      }

      return t(locale, "waves.chat.restriction.cannotParticipate");
    }

    return t(locale, "waves.chat.restriction.unavailable");
  };

  return (
    <div className="tw-flex tw-min-h-[48px] tw-items-center tw-justify-center tw-rounded-xl tw-border tw-border-iron-800/50 tw-bg-iron-900/50 tw-px-4 tw-py-3 tw-backdrop-blur">
      <div className="tw-flex tw-w-full tw-min-w-0 tw-items-center tw-justify-center tw-text-center">
        <output
          className={`tw-m-0 tw-max-w-full tw-text-sm tw-font-medium ${getPlaceholderColor({ type, chatRestriction, submissionRestriction })}`}
        >
          {getMessage()}
        </output>
      </div>
    </div>
  );
}
