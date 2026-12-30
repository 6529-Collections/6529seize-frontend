"use client";

import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/waves-right-panel";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import Button from "@/components/utils/button/Button";
import UserProfileTooltipWrapper from "@/components/utils/tooltip/UserProfileTooltipWrapper";
import type { ApiDropPollOption } from "@/generated/models/ApiDropPollOption";
import type { ApiIdentityOverview } from "@/generated/models/ApiIdentityOverview";
import { useDropPollOptionVoters } from "@/hooks/useDropPollOptionVoters";
import Image from "next/image";
import Link from "next/link";
import {
  getIdentityHrefValue,
  getIdentityLabel,
  shouldLimitIdentityLabel,
} from "./WaveDropPoll.helpers";

function PollVoterAvatar({
  identity,
}: {
  readonly identity: ApiIdentityOverview;
}) {
  const locale = useBrowserLocale();
  const label = getIdentityLabel(identity);
  const avatarClassName =
    "tw-size-4 tw-flex-shrink-0 tw-rounded-full tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-800 tw-object-cover";

  if (!identity.pfp) {
    return <div className={avatarClassName} aria-hidden="true" />;
  }

  return (
    <Image
      unoptimized
      src={getScaledImageUri(identity.pfp, ImageScale.W_AUTO_H_50)}
      alt={t(locale, "common.avatarPossessive", { name: label })}
      width={16}
      height={16}
      className={avatarClassName}
    />
  );
}

function PollVoterRow({ voter }: { readonly voter: ApiIdentityOverview }) {
  const label = getIdentityLabel(voter);
  const hrefValue = getIdentityHrefValue(voter);
  const shouldLimit = shouldLimitIdentityLabel(label);

  return (
    <div className="-tw-mx-1.5 tw-flex tw-min-w-0 tw-items-center tw-gap-1.5 tw-rounded tw-px-1.5 tw-py-0.5 tw-transition-colors desktop-hover:hover:tw-bg-iron-800">
      <PollVoterAvatar identity={voter} />
      <UserProfileTooltipWrapper user={hrefValue}>
        <Link
          href={`/${encodeURIComponent(hrefValue)}`}
          onClick={(event) => event.stopPropagation()}
          className="tw-group tw-min-w-0 tw-no-underline tw-transition-all tw-duration-300 desktop-hover:hover:tw-opacity-80"
        >
          <span
            className={`tw-block tw-min-w-0 ${
              shouldLimit ? "tw-max-w-[10rem] tw-truncate" : "tw-truncate"
            }`}
          >
            <span className="tw-text-[11.5px] tw-text-iron-400 tw-transition-all tw-duration-300 desktop-hover:group-hover:tw-text-iron-200">
              {label}
            </span>
          </span>
        </Link>
      </UserProfileTooltipWrapper>
    </div>
  );
}

export function PollOptionVoters({
  dropId,
  option,
  enabled,
}: {
  readonly dropId: string;
  readonly option: ApiDropPollOption;
  readonly enabled: boolean;
}) {
  const locale = useBrowserLocale();
  const {
    voters,
    fetchNextPage,
    hasNextPage,
    isLoading,
    isFetchingNextPage,
    isError,
  } = useDropPollOptionVoters({
    dropId,
    optionNo: option.option_no,
    enabled: enabled && option.votes > 0,
  });

  if (option.votes === 0) {
    return (
      <div className="tw-text-xs tw-font-medium tw-text-iron-500">
        {t(locale, "waves.sidebar.rightPanel.voters.emptyTitle")}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="tw-text-xs tw-font-medium tw-text-iron-500">
        {t(locale, "waves.voteDetails.voters.loading")}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="tw-text-xs tw-font-medium tw-text-rose-300">
        {t(locale, "waves.streamControls.discussion.votersLoadError")}
      </div>
    );
  }

  return (
    <div>
      <div className="tw-flex tw-flex-col tw-gap-2">
        {voters.map((voter) => (
          <PollVoterRow key={voter.id} voter={voter} />
        ))}
      </div>
      {hasNextPage && (
        <div className="tw-mt-2">
          <Button
            type="button"
            loading={isFetchingNextPage}
            onClick={(event) => {
              event.stopPropagation();
              fetchNextPage().catch(() => undefined);
            }}
            variant="tertiary"
            size="xs"
          >
            {isFetchingNextPage
              ? t(locale, "waveStreamControls.loadingMessage")
              : t(locale, "common.loadMore")}
          </Button>
        </div>
      )}
    </div>
  );
}
