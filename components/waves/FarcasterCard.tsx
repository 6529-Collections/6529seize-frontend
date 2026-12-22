"use client";

import { formatNumber, formatRelativeTime } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-link-previews";
import Image from "next/image";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";

import ButtonLink from "@/components/utils/button/ButtonLink";
import { fetchFarcasterPreview } from "@/services/api/farcaster";
import type {
  FarcasterPreviewResponse,
  FarcasterCastPreview,
  FarcasterChannelPreview,
  FarcasterFramePreview,
  FarcasterProfilePreview,
  FarcasterUnavailablePreview,
  FarcasterUnsupportedPreview,
  FarcasterCastEmbed,
} from "@/types/farcaster.types";

import { LinkPreviewCardLayout } from "./OpenGraphPreview";

interface FarcasterCardProps {
  readonly href: string;
}

type SupportedPreview = Exclude<
  FarcasterPreviewResponse,
  FarcasterUnavailablePreview | FarcasterUnsupportedPreview
>;

type FarcasterCardState =
  | { readonly status: "loading" }
  | { readonly status: "fallback" }
  | {
      readonly status: "unavailable";
      readonly data: FarcasterUnavailablePreview;
    }
  | { readonly status: "ready"; readonly data: SupportedPreview };

const FARCASTER_SINGLE_IMAGE_FRAME_CLASSES =
  "tw-relative tw-aspect-video tw-min-h-40 tw-overflow-hidden tw-rounded-lg tw-bg-iron-800/60";
const FARCASTER_GRID_IMAGE_FRAME_CLASSES =
  "tw-relative tw-aspect-square tw-min-h-24 tw-overflow-hidden tw-rounded-lg tw-bg-iron-800/60";

const formatCount = (
  value: number | undefined,
  locale: SupportedLocale
): string | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  if (value < 1000) {
    return formatNumber(locale, value, { useGrouping: false });
  }

  return formatNumber(locale, value, {
    notation: "compact",
    maximumFractionDigits: 1,
  });
};

const formatCastTime = (
  timestamp: string | undefined,
  locale: SupportedLocale
): string | null => {
  if (!timestamp) {
    return null;
  }

  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const diffInSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 60 * 60 * 24 * 365],
    ["month", 60 * 60 * 24 * 30],
    ["week", 60 * 60 * 24 * 7],
    ["day", 60 * 60 * 24],
    ["hour", 60 * 60],
    ["minute", 60],
    ["second", 1],
  ];

  for (const [unit, secondsInUnit] of units) {
    const value = Math.round(diffInSeconds / secondsInUnit);
    if (Math.abs(value) >= 1 || unit === "second") {
      return formatRelativeTime(locale, value, unit);
    }
  }

  return null;
};

const getPrimaryHref = (
  preview: { readonly canonicalUrl?: string | undefined },
  fallback: string
): string => {
  if (preview.canonicalUrl && preview.canonicalUrl.trim().length > 0) {
    return preview.canonicalUrl;
  }

  return fallback;
};

const ExternalLink = ({
  href,
  children,
}: {
  readonly href: string;
  readonly children: ReactNode;
}) => (
  <ButtonLink
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    variant="tertiary"
    size="sm"
  >
    {children}
  </ButtonLink>
);

const renderImageGrid = (
  embeds: readonly FarcasterCastEmbed[] | undefined,
  imageAlt: string
): ReactNode => {
  if (!embeds) {
    return null;
  }

  const images = embeds.flatMap((embed) => {
    const url = embed.previewImageUrl ?? embed.url;
    if (embed.type !== "image" || !url) {
      return [];
    }
    return [{ url, alt: embed.alt?.trim() ? embed.alt : imageAlt }];
  });

  if (images.length === 0) {
    return null;
  }

  const isSingleImage = images.length === 1;
  let gridClass = "tw-grid tw-grid-cols-2 tw-gap-2";
  if (isSingleImage) {
    gridClass = "tw-grid tw-grid-cols-1";
  } else if (images.length === 3) {
    gridClass = "tw-grid tw-grid-cols-3 tw-gap-2";
  }
  const imageFrameClass = isSingleImage
    ? FARCASTER_SINGLE_IMAGE_FRAME_CLASSES
    : FARCASTER_GRID_IMAGE_FRAME_CLASSES;

  return (
    <div className={gridClass}>
      {images.slice(0, 4).map(({ url, alt }, index) => (
        <div key={`${url}-${index}`} className={imageFrameClass}>
          <Image
            src={url}
            fill
            unoptimized
            alt={alt}
            loading="lazy"
            decoding="async"
            className="tw-h-full tw-w-full tw-object-cover"
          />
        </div>
      ))}
    </div>
  );
};

function avatarAlt(locale: SupportedLocale, name: string | undefined): string {
  return name
    ? t(locale, "common.avatarPossessive", { name })
    : t(locale, "waves.linkPreview.farcaster.avatar");
}

const CastHeader = ({
  preview,
  locale,
}: {
  readonly preview: FarcasterCastPreview["cast"];
  readonly locale: SupportedLocale;
}) => {
  const timestamp = formatCastTime(preview.timestamp, locale);

  return (
    <div className="tw-flex tw-items-start tw-gap-3">
      {preview.author.avatarUrl && (
        <Image
          src={preview.author.avatarUrl}
          width={48}
          height={48}
          unoptimized
          alt={avatarAlt(locale, preview.author.displayName)}
          loading="lazy"
          decoding="async"
          className="tw-h-12 tw-w-12 tw-flex-shrink-0 tw-rounded-full tw-object-cover"
        />
      )}
      <div className="tw-min-w-0 tw-flex-1">
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1">
          <span className="tw-text-base tw-font-semibold tw-text-iron-100">
            {preview.author.displayName ??
              preview.author.username ??
              t(locale, "waves.linkPreview.farcaster.user")}
          </span>
          {preview.author.username && (
            <span className="tw-text-sm tw-text-iron-400">
              @{preview.author.username}
            </span>
          )}
          {timestamp && (
            <span className="tw-text-xs tw-text-iron-500">{timestamp}</span>
          )}
        </div>
        {preview.channel?.name && (
          <div className="tw-mt-2 tw-inline-flex tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-px-3 tw-py-1 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-300">
            {preview.channel.iconUrl && (
              <Image
                src={preview.channel.iconUrl}
                width={16}
                height={16}
                unoptimized
                alt={t(locale, "waves.linkPreview.farcaster.channelIconNamed", {
                  name: preview.channel.name,
                })}
                loading="lazy"
                decoding="async"
                className="tw-h-4 tw-w-4 tw-rounded-full tw-object-cover"
              />
            )}
            <span>/{preview.channel.name}</span>
          </div>
        )}
      </div>
    </div>
  );
};

const renderReactions = (
  reactions: FarcasterCastPreview["cast"]["reactions"] | null | undefined,
  locale: SupportedLocale
): ReactNode => {
  if (!reactions) {
    return null;
  }

  const stats: Array<{ label: string; value: string | null }> = [
    {
      label: t(locale, "waves.linkPreview.farcaster.likes"),
      value: formatCount(reactions.likes, locale),
    },
    {
      label: t(locale, "waves.linkPreview.farcaster.recasts"),
      value: formatCount(reactions.recasts, locale),
    },
    {
      label: t(locale, "waves.linkPreview.farcaster.replies"),
      value: formatCount(reactions.replies, locale),
    },
  ];

  const visible = stats.filter((stat) => stat.value !== null);
  if (visible.length === 0) {
    return null;
  }

  return (
    <div className="tw-flex tw-flex-wrap tw-gap-4">
      {visible.map((stat) => (
        <div key={stat.label} className="tw-text-sm tw-text-iron-300">
          <span className="tw-font-semibold tw-text-iron-100">
            {stat.value}
          </span>
          <span className="tw-ml-1">{stat.label}</span>
        </div>
      ))}
    </div>
  );
};

const CastBody = ({
  preview,
  locale,
}: {
  readonly preview: FarcasterCastPreview;
  readonly locale: SupportedLocale;
}) => {
  const authorName =
    preview.cast.author.displayName ??
    preview.cast.author.username ??
    "Farcaster";

  return (
    <div className="tw-space-y-4">
      <CastHeader preview={preview.cast} locale={locale} />
      {preview.cast.text && (
        <p className="tw-m-0 tw-whitespace-pre-wrap tw-break-words tw-text-sm tw-leading-6 tw-text-iron-200">
          {preview.cast.text}
        </p>
      )}
      {renderImageGrid(
        preview.cast.embeds,
        t(locale, "waves.linkPreview.farcaster.castImage", {
          author: authorName,
        })
      )}
      {renderReactions(preview.cast.reactions, locale)}
    </div>
  );
};

const ProfileBody = ({
  preview,
  locale,
}: {
  readonly locale: SupportedLocale;
  readonly preview: FarcasterProfilePreview;
}) => {
  return (
    <div className="tw-flex tw-gap-3">
      {preview.profile.avatarUrl && (
        <Image
          src={preview.profile.avatarUrl}
          width={64}
          height={64}
          unoptimized
          alt={avatarAlt(locale, preview.profile.displayName)}
          loading="lazy"
          decoding="async"
          className="tw-h-16 tw-w-16 tw-flex-shrink-0 tw-rounded-full tw-object-cover"
        />
      )}
      <div className="tw-min-w-0 tw-space-y-2">
        <div className="tw-space-y-1">
          <p className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-100">
            {preview.profile.displayName ??
              preview.profile.username ??
              t(locale, "waves.linkPreview.farcaster.user")}
          </p>
          {preview.profile.username && (
            <p className="tw-m-0 tw-text-sm tw-text-iron-400">
              @{preview.profile.username}
            </p>
          )}
        </div>
        {preview.profile.bio && (
          <p className="tw-m-0 tw-whitespace-pre-wrap tw-break-words tw-text-sm tw-text-iron-200">
            {preview.profile.bio}
          </p>
        )}
      </div>
    </div>
  );
};

const ChannelBody = ({
  preview,
  locale,
}: {
  readonly locale: SupportedLocale;
  readonly preview: FarcasterChannelPreview;
}) => {
  return (
    <div className="tw-space-y-3">
      <div className="tw-flex tw-items-center tw-gap-3">
        {preview.channel.iconUrl && (
          <Image
            src={preview.channel.iconUrl}
            alt={
              preview.channel.name
                ? t(locale, "waves.linkPreview.farcaster.icon", {
                    name: preview.channel.name,
                  })
                : t(locale, "waves.linkPreview.farcaster.channelIcon")
            }
            width={48}
            height={48}
            unoptimized
            loading="lazy"
            decoding="async"
            className="tw-h-12 tw-w-12 tw-rounded-full tw-object-cover"
          />
        )}
        <div className="tw-min-w-0">
          <p className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
            {preview.channel.name ??
              `/${preview.channel.id ?? t(locale, "waves.linkPreview.farcaster.channel")}`}
          </p>
          {preview.channel.id && (
            <p className="tw-m-0 tw-text-xs tw-uppercase tw-tracking-wide tw-text-iron-400">
              /{preview.channel.id}
            </p>
          )}
        </div>
      </div>
      {preview.channel.description && (
        <p className="tw-m-0 tw-whitespace-pre-wrap tw-break-words tw-text-sm tw-text-iron-200">
          {preview.channel.description}
        </p>
      )}
      {preview.channel.latestCast?.text && (
        <div className="tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/30 tw-p-3">
          <p className="tw-m-0 tw-text-xs tw-uppercase tw-tracking-wide tw-text-iron-400">
            {t(locale, "waves.linkPreview.farcaster.latestCast")}
          </p>
          <p className="tw-mt-2 tw-whitespace-pre-wrap tw-break-words tw-text-sm tw-text-iron-100">
            {preview.channel.latestCast.text}
          </p>
          {preview.channel.latestCast.author && (
            <p className="tw-m-0 tw-text-xs tw-text-iron-400">
              @{preview.channel.latestCast.author}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

const FrameBody = ({
  preview,
  locale,
}: {
  readonly locale: SupportedLocale;
  readonly preview: FarcasterFramePreview;
}) => {
  return (
    <div className="tw-space-y-4">
      {preview.frame.imageUrl && (
        <div className="tw-relative tw-aspect-video tw-min-h-40 tw-overflow-hidden tw-rounded-xl tw-bg-iron-900/40">
          {/* Farcaster frame images are raw social embeds; the frame reserves space before load. */}
          <Image
            src={preview.frame.imageUrl}
            alt={
              preview.frame.title ??
              t(locale, "waves.linkPreview.farcaster.framePreviewAlt")
            }
            fill
            unoptimized
            loading="lazy"
            decoding="async"
            className="tw-h-full tw-w-full tw-object-cover"
          />
        </div>
      )}
      <div className="tw-space-y-1">
        {preview.frame.title && (
          <p className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-100">
            {preview.frame.title}
          </p>
        )}
        <p className="tw-m-0 tw-text-sm tw-text-iron-400">
          {preview.frame.siteName ?? new URL(preview.frame.frameUrl).host}
        </p>
      </div>
      {preview.frame.buttons && preview.frame.buttons.length > 0 && (
        <div className="tw-flex tw-flex-wrap tw-gap-2">
          {preview.frame.buttons.map((label, index) => (
            <span
              key={`${label}-${index}`}
              className="tw-inline-flex tw-items-center tw-rounded-full tw-bg-iron-800/60 tw-px-3 tw-py-1 tw-text-xs tw-font-semibold tw-text-iron-200"
            >
              {label}
            </span>
          ))}
        </div>
      )}
      <div className="tw-flex tw-flex-wrap tw-gap-3">
        <ExternalLink href={preview.frame.castUrl ?? preview.frame.frameUrl}>
          {t(locale, "waves.linkPreview.farcaster.openInWarpcast")}
        </ExternalLink>
        <ExternalLink href={preview.frame.frameUrl}>
          {t(locale, "waves.linkPreview.farcaster.openFrameUrl")}
        </ExternalLink>
      </div>
    </div>
  );
};

const renderContent = (
  preview: SupportedPreview,
  href: string,
  locale: SupportedLocale
): ReactElement => {
  if (preview.type === "cast") {
    const primaryHref = getPrimaryHref(preview, href);
    return (
      <LinkPreviewCardLayout href={href}>
        <div className="tw-space-y-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-p-4">
          <CastBody preview={preview} locale={locale} />
          <div className="tw-flex tw-flex-wrap tw-gap-3">
            <ExternalLink href={primaryHref}>
              {t(locale, "waves.linkPreview.farcaster.open")}
            </ExternalLink>
          </div>
        </div>
      </LinkPreviewCardLayout>
    );
  }

  if (preview.type === "profile") {
    const primaryHref = getPrimaryHref(preview, href);
    return (
      <LinkPreviewCardLayout href={href}>
        <div className="tw-space-y-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-p-4">
          <ProfileBody preview={preview} locale={locale} />
          <ExternalLink href={primaryHref}>
            {t(locale, "waves.linkPreview.farcaster.openProfile")}
          </ExternalLink>
        </div>
      </LinkPreviewCardLayout>
    );
  }

  if (preview.type === "channel") {
    const primaryHref = getPrimaryHref(preview, href);
    return (
      <LinkPreviewCardLayout href={href}>
        <div className="tw-space-y-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-p-4">
          <ChannelBody preview={preview} locale={locale} />
          <ExternalLink href={primaryHref}>
            {t(locale, "waves.linkPreview.farcaster.openChannel")}
          </ExternalLink>
        </div>
      </LinkPreviewCardLayout>
    );
  }

  return (
    <LinkPreviewCardLayout href={href}>
      <div className="tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-p-4">
        <FrameBody preview={preview} locale={locale} />
      </div>
    </LinkPreviewCardLayout>
  );
};

const renderUnavailable = (
  preview: FarcasterUnavailablePreview,
  href: string,
  locale: SupportedLocale
): ReactElement => {
  const primaryHref = getPrimaryHref(preview, href);

  return (
    <LinkPreviewCardLayout href={href}>
      <div className="tw-flex tw-flex-col tw-items-start tw-gap-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-p-4">
        <div>
          <p className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
            {t(locale, "waves.linkPreview.farcaster.unavailable")}
          </p>
          {preview.reason && (
            <p className="tw-mt-1 tw-text-sm tw-text-iron-300">
              {preview.reason}
            </p>
          )}
        </div>
        <ExternalLink href={primaryHref}>
          {t(locale, "waves.linkPreview.farcaster.open")}
        </ExternalLink>
      </div>
    </LinkPreviewCardLayout>
  );
};

export default function FarcasterCard({ href }: FarcasterCardProps) {
  const locale = useBrowserLocale();
  const [state, setState] = useState<FarcasterCardState>({ status: "loading" });

  useEffect(() => {
    let isActive = true;

    setState({ status: "loading" });

    fetchFarcasterPreview(href)
      .then((response: FarcasterPreviewResponse | null | undefined) => {
        if (!isActive) {
          return;
        }

        if (!response || response.type === "unsupported") {
          setState({ status: "fallback" });
          return;
        }

        if (response.type === "unavailable") {
          setState({ status: "unavailable", data: response });
          return;
        }

        setState({ status: "ready", data: response });
      })
      .catch(() => {
        if (isActive) {
          setState({ status: "fallback" });
        }
      });

    return () => {
      isActive = false;
    };
  }, [href]);

  if (state.status === "fallback") {
    throw new Error("Unsupported Farcaster preview");
  }

  if (state.status === "loading") {
    return (
      <LinkPreviewCardLayout href={href}>
        <div className="tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/40 tw-p-4">
          <div className="tw-animate-pulse tw-space-y-3">
            <div className="tw-flex tw-items-center tw-gap-3">
              <div className="tw-h-12 tw-w-12 tw-rounded-full tw-bg-iron-800/60" />
              <div className="tw-flex-1 tw-space-y-2">
                <div className="tw-h-4 tw-w-1/3 tw-rounded tw-bg-iron-800/60" />
                <div className="tw-h-3 tw-w-1/4 tw-rounded tw-bg-iron-800/40" />
              </div>
            </div>
            <div className="tw-h-3 tw-w-full tw-rounded tw-bg-iron-800/40" />
            <div className="tw-h-3 tw-w-2/3 tw-rounded tw-bg-iron-800/30" />
            <div className="tw-h-40 tw-w-full tw-rounded-xl tw-bg-iron-800/30" />
          </div>
        </div>
      </LinkPreviewCardLayout>
    );
  }

  if (state.status === "unavailable") {
    return renderUnavailable(state.data, href, locale);
  }

  return renderContent(state.data, href, locale);
}
