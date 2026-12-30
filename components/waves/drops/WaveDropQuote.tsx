"use client";

import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import DropPartMarkdownWithPropLogger from "@/components/drops/view/part/DropPartMarkdownWithPropLogger";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";
import { useLinkPreviewContext } from "@/components/waves/LinkPreviewContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiDropPart } from "@/generated/models/ApiDropPart";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import { areSameProfileIdentity } from "@/helpers/ProfileHelpers";
import Image from "next/image";
import Link from "next/link";
import React, { useMemo } from "react";
import DropNotFound from "./DropNotFound";
import WaveDropTime from "./time/WaveDropTime";
import { WithDropAuthorSignedMarker } from "./signature/DropAuthorSignedMarker";
import {
  useWaveDropQuoteDisplay,
  WaveDropQuoteDisplayProvider,
} from "./WaveDropQuoteDisplayContext";
import { ApiDropType } from "@/generated/models/ApiDropType";
import ProposalCardContent from "./proposal/ProposalCardContent";
import { useWaveProposalCardPresentation } from "@/hooks/waves/useWaveProposalCardPresentation";
import ContentModerationDropGate from "@/components/content-moderation/ContentModerationDropGate";
import WaveDropLongContent from "./WaveDropLongContent";
import { AnonymousAuthorName } from "./AnonymousDropAuthor";

interface WaveDropQuoteProps {
  readonly drop: ApiDrop | null;
  readonly partId: number;
  readonly onQuoteClick: (drop: ApiDrop) => void;
  readonly isNotFound?: boolean;
  readonly embedPath?: readonly string[] | undefined;
  readonly quotePath?: readonly string[] | undefined;
  readonly embedDepth?: number | undefined;
  readonly maxEmbedDepth?: number | undefined;
  readonly hideLinkPreviews?: boolean | undefined;
  readonly onLinkCardActionsActiveChange?:
    | ((href: string, active: boolean) => void)
    | undefined;
}

interface WaveDropQuoteProfilePictureProps {
  readonly drop: ApiDrop | null;
}

function getQuotedWaveHref(drop: ApiDrop | null): string {
  if (drop === null) return "";
  const waveDetails = drop.wave as unknown as {
    chat?:
      | {
          scope?:
            | {
                group?: { is_direct_message?: boolean | undefined } | undefined;
              }
            | undefined;
        }
      | undefined;
  };
  return getWaveRoute({
    waveId: drop.wave.id,
    isDirectMessage: waveDetails.chat?.scope?.group?.is_direct_message ?? false,
    isApp: false,
  });
}

function getEffectiveQuotePath(
  drop: ApiDrop | null,
  quotePath: readonly string[] | undefined
): string[] {
  const path = quotePath ? [...quotePath] : [];
  if (drop?.wave.id === undefined) return path;
  const currentQuoteKey = `${drop.wave.id}:${drop.serial_no}`;
  if (!path.includes(currentQuoteKey)) path.push(currentQuoteKey);
  return path;
}

function handleQuoteClick(
  event: React.MouseEvent<HTMLDivElement>,
  isInteractive: boolean,
  goToQuoteDrop: () => void
) {
  event.stopPropagation();
  if (isInteractive) goToQuoteDrop();
}

function handleQuoteKeyDown(
  event: React.KeyboardEvent<HTMLDivElement>,
  goToQuoteDrop: () => void
) {
  if (event.target !== event.currentTarget) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  event.stopPropagation();
  goToQuoteDrop();
}

function getQuoteContainerAccessibility(
  isInteractive: boolean,
  goToQuoteDrop: () => void
): {
  readonly onKeyDown?:
    | ((event: React.KeyboardEvent<HTMLDivElement>) => void)
    | undefined;
  readonly role?: "button" | undefined;
  readonly tabIndex?: 0 | undefined;
} {
  if (!isInteractive) return {};
  return {
    onKeyDown: (event) => handleQuoteKeyDown(event, goToQuoteDrop),
    role: "button",
    tabIndex: 0,
  };
}

const WaveDropQuoteProfilePicture: React.FC<
  WaveDropQuoteProfilePictureProps
> = ({ drop }) => {
  const locale = useBrowserLocale();
  if (!drop) {
    return (
      <div className="tw-h-full tw-w-full tw-max-w-full tw-animate-pulse tw-overflow-hidden tw-rounded-md tw-bg-iron-900" />
    );
  }

  const resolvedPfp =
    drop.author.pfp && !drop.author.is_anonymous
      ? getScaledImageUri(drop.author.pfp, ImageScale.W_200_H_200)
      : null;

  if (resolvedPfp) {
    return (
      <div className="tw-relative tw-h-full tw-w-full">
        <Image
          src={resolvedPfp}
          alt={t(locale, "common.profilePicture", {
            name: drop.author.handle ?? drop.author.primary_address,
          })}
          fill
          sizes="24px"
          className="tw-rounded-md tw-bg-transparent tw-object-cover"
        />
      </div>
    );
  }

  return (
    <div className="tw-h-full tw-w-full tw-max-w-full tw-overflow-hidden tw-rounded-md tw-bg-iron-900" />
  );
};

function WaveDropQuoteBody({
  drop,
  quoteAuthorLabel,
  quoteContent,
  waveHref,
}: {
  readonly drop: ApiDrop | null;
  readonly quoteAuthorLabel: string | null;
  readonly quoteContent: React.ReactNode;
  readonly waveHref: string;
}) {
  return (
    <div className="tw-group tw-relative tw-flex tw-w-full tw-flex-col">
      <div className="tw-flex tw-gap-x-2">
        <div className="tw-relative tw-h-6 tw-w-6 tw-flex-shrink-0 tw-rounded-md tw-bg-iron-900">
          <div className="tw-h-full tw-w-full tw-rounded-md">
            <WaveDropQuoteProfilePicture drop={drop} />
          </div>
        </div>
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col">
          <div className="tw-flex tw-min-h-6 tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1">
            <div className="tw-flex tw-min-w-0 tw-max-w-full tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1">
              {quoteAuthorLabel && (
                <p
                  data-wave-typography="preserve"
                  className="tw-m-0 tw-min-w-0 tw-max-w-full tw-text-md tw-font-semibold tw-leading-5 [overflow-wrap:anywhere]"
                >
                  {drop?.author.is_anonymous ? (
                    <AnonymousAuthorName />
                  ) : (
                    <Link
                      href={`/${quoteAuthorLabel}`}
                      className="tw-rounded-sm tw-text-iron-200 tw-no-underline tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-500 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                    >
                      {quoteAuthorLabel}
                    </Link>
                  )}
                </p>
              )}

              {!!drop && !drop.author.is_anonymous && (
                <UserCICAndLevel
                  level={drop.author.level}
                  size={UserCICAndLevelSize.SMALL}
                />
              )}
            </div>

            {!!drop && (
              <div className="tw-flex tw-items-center tw-gap-x-2">
                <div className="tw-size-[3px] tw-flex-shrink-0 tw-rounded-full tw-bg-iron-700"></div>
                <WithDropAuthorSignedMarker drop={drop}>
                  <WaveDropTime timestamp={drop.created_at} />
                </WithDropAuthorSignedMarker>
              </div>
            )}
          </div>
          <div className="tw-mt-1">
            {drop && waveHref && (
              <Link
                href={waveHref}
                className="tw-block tw-min-h-6 tw-rounded-sm tw-text-xs tw-leading-6 tw-text-iron-400 tw-no-underline tw-transition tw-duration-300 tw-ease-out [overflow-wrap:anywhere] hover:tw-text-iron-300 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
              >
                {drop.wave.name}
              </Link>
            )}
          </div>
          <div className="tw-mt-0.5">{quoteContent}</div>
        </div>
      </div>
    </div>
  );
}

const WaveDropQuote: React.FC<WaveDropQuoteProps> = (props) => {
  const drop = props.drop;
  if (drop === null) {
    return <WaveDropQuoteContent {...props} />;
  }

  return (
    <ContentModerationDropGate
      drop={drop}
      compact
      onGlobalTombstoneClick={() => props.onQuoteClick(drop)}
    >
      <WaveDropQuoteContent {...props} />
    </ContentModerationDropGate>
  );
};

const WaveDropQuoteContent: React.FC<WaveDropQuoteProps> = ({
  drop,
  partId,
  onQuoteClick,
  isNotFound = false,
  embedPath,
  quotePath,
  embedDepth,
  maxEmbedDepth,
  hideLinkPreviews = false,
  onLinkCardActionsActiveChange,
}) => {
  const { onCardActionsActiveChange } = useLinkPreviewContext();
  const { flattenWhenAuthorSameAs } = useWaveDropQuoteDisplay();
  const proposalCardPresentation = useWaveProposalCardPresentation(
    drop?.wave.id
  );
  const quotedPart = useMemo<ApiDropPart | null>(() => {
    if (!drop) return null;
    return drop.parts.find((part) => part.part_id === partId) ?? null;
  }, [drop, partId]);

  const goToQuoteDrop = () => {
    if (drop?.wave.id && drop.id) {
      onQuoteClick(drop);
    }
  };

  const waveHref = useMemo(() => getQuotedWaveHref(drop), [drop]);
  const effectiveQuotePath = useMemo(
    () => getEffectiveQuotePath(drop, quotePath),
    [drop, quotePath]
  );

  const resolvedOnLinkCardActionsActiveChange =
    onLinkCardActionsActiveChange ?? onCardActionsActiveChange;
  const isInteractive = drop !== null && !isNotFound;
  const shouldFlattenQuote = areSameProfileIdentity({
    left: drop?.author,
    right: flattenWhenAuthorSameAs,
  });
  const quoteAuthorLabel = drop
    ? (drop.author.handle ?? drop.author.primary_address)
    : null;
  const handleQuoteContainerClick = (
    event: React.MouseEvent<HTMLDivElement>
  ) => {
    handleQuoteClick(event, isInteractive, goToQuoteDrop);
  };
  const quoteContainerAccessibility = getQuoteContainerAccessibility(
    isInteractive,
    goToQuoteDrop
  );
  const quoteContainerClassName = `tw-mt-1 ${
    isInteractive ? "tw-cursor-pointer" : ""
  } tw-rounded-xl tw-bg-iron-950 tw-px-3 tw-py-3 tw-ring-1 tw-ring-inset tw-ring-iron-800`;

  if (isNotFound) {
    return (
      <div
        className={quoteContainerClassName}
        onClick={handleQuoteContainerClick}
      >
        <DropNotFound />
      </div>
    );
  }

  const quotedPartContent = quotedPart?.content ?? "";
  // Parent and quoted Markdown share one expansion provider. Keep their key
  // namespaces separate even when a drop quotes one of its own parts.
  const quoteExpansionKey = `quote:${drop?.id ?? "pending"}:${partId}`;
  const quoteContent =
    drop !== null &&
    drop.drop_type !== ApiDropType.Chat &&
    proposalCardPresentation === "proposalCard" ? (
      <ProposalCardContent drop={drop} density="compact" />
    ) : (
      <WaveDropLongContent
        content={quotedPartContent}
        expansionKey={quoteExpansionKey}
      >
        {(collapsed) => (
          <WaveDropQuoteDisplayProvider flattenWhenAuthorSameAs={null}>
            <DropPartMarkdownWithPropLogger
              collapsedPreview={collapsed}
              partContent={quotedPartContent}
              mentionedUsers={drop?.mentioned_users ?? []}
              mentionedGroups={drop?.mentioned_groups ?? []}
              mentionedWaves={drop?.mentioned_waves ?? []}
              referencedNfts={drop?.referenced_nfts ?? []}
              nftLinks={drop?.nft_links}
              textSize="sm"
              onQuoteClick={onQuoteClick}
              currentDropId={drop?.id}
              embedPath={embedPath}
              quotePath={effectiveQuotePath}
              embedDepth={embedDepth}
              maxEmbedDepth={maxEmbedDepth}
              hideLinkPreviews={hideLinkPreviews}
              onLinkCardActionsActiveChange={
                resolvedOnLinkCardActionsActiveChange
              }
            />
          </WaveDropQuoteDisplayProvider>
        )}
      </WaveDropLongContent>
    );

  if (shouldFlattenQuote) {
    return quoteContent;
  }

  return (
    <div
      className={quoteContainerClassName}
      onClick={handleQuoteContainerClick}
      onKeyDown={quoteContainerAccessibility.onKeyDown}
      role={quoteContainerAccessibility.role}
      tabIndex={quoteContainerAccessibility.tabIndex}
    >
      <WaveDropQuoteBody
        drop={drop}
        quoteAuthorLabel={quoteAuthorLabel}
        quoteContent={quoteContent}
        waveHref={waveHref}
      />
    </div>
  );
};

export default WaveDropQuote;
